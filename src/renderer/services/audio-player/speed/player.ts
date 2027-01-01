import { isEqual } from 'es-toolkit';
import { SpeedAudioTrack } from './track';
import { StretchStream } from './stretch-stream';
import { VoiceGroup } from './build-units';
import { SYNTHESIS_HOP } from './channel-stretcher';
import { BaseAudioPlayer } from '../base-player';
import { speedOfRound } from '../speed-ramp';
import {
  LoopWindow,
  SampleBlock,
  SpeedControllableAudioPlayer,
  SpeedRamp,
  TrackConfig,
} from '../types';

const FRAMES_PER_CHUNK = 64;
const LOOKAHEAD_SECONDS = 2;
const SCHEDULER_INTERVAL_MS = 100;
const START_LEAD_SECONDS = 0.1;
const DRUM_TRACK_NAME = 'drums';

interface ChunkTarget {
  track: SpeedAudioTrack;
  fileIndex: number;
  channels: number;
  voiceStart: number;
  sampleRate: number;
}

interface ProducedChunk {
  blocks: SampleBlock[];
  sampleCount: number;
}

export class SpeedAudioPlayer
  extends BaseAudioPlayer<SpeedAudioTrack>
  implements SpeedControllableAudioPlayer
{
  prepared: Promise<void> = Promise.resolve();
  onEnded: (() => void) | undefined;
  /** The speed of the first round since starting. The ramp builds on it. */
  private baseSpeed: number = 1;
  private streamSpeed: number = 1;
  private ramp: SpeedRamp | undefined;
  private stream: StretchStream = new StretchStream();
  private targets: ChunkTarget[] = [];
  private groups: VoiceGroup[] = [];
  private voicesBuilt: boolean = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private scheduledUntil: number = 0;
  private outputProducedSeconds: number = 0;
  private totalOutputSeconds: number = 0;
  private totalScheduledSamples: number = 0;
  private loopPass: number = 0;
  private pumping: boolean = false;
  private epoch: number = 0;

  constructor(
    trackConfigs: TrackConfig[],
    onEnded: () => void,
    getMinDurationSeconds: () => number = () => 0,
  ) {
    super(trackConfigs, getMinDurationSeconds);
    this.onEnded = onEnded;
    this.prepare();
  }

  protected createTrack(buffers: AudioBuffer[], name: string): SpeedAudioTrack {
    return new SpeedAudioTrack(buffers, name, this.context, this.masterGain);
  }

  /** `songTime` counts on past the end of the loop, as if it never went back. */
  contextTimeForSongTime(songTime: number): number {
    return this.startedAt < 0
      ? this.context.currentTime
      : this.startedAt + this.secondsUntil(songTime);
  }

  get playbackSpeed() {
    return this.speedOfRound(this.now().round);
  }

  /** How many times the loop has come round since starting. */
  get round() {
    return this.now().round;
  }

  private speedOfRound(round: number): number {
    return speedOfRound(this.baseSpeed, this.ramp, round);
  }

  private endOfRound(round: number): number {
    return this.hasActiveLoop() && this.offset < this.loop.end
      ? this.loop.end + round * (this.loop.end - this.loop.start)
      : Infinity;
  }

  /** How long it takes from the start to get to a time in the song. */
  private secondsUntil(songTime: number): number {
    let seconds = 0;
    let from = this.offset;
    let round = 0;

    for (
      let end = this.endOfRound(0);
      songTime > end;
      end = this.endOfRound(round)
    ) {
      seconds += (end - from) / this.speedOfRound(round);
      from = end;
      round += 1;
    }

    return seconds + (songTime - from) / this.speedOfRound(round);
  }

  /** What is being heard, where the time counts on past the end of the loop. */
  private now(): { songTime: number; round: number } {
    if (this.startedAt < 0) {
      return { songTime: this.offset, round: 0 };
    }

    const latency = this.context.state === 'running' ? this.outputLatency : 0;
    let left = Math.max(0, this.context.currentTime - this.startedAt - latency);
    let from = this.offset;
    let round = 0;

    for (;;) {
      const speed = this.speedOfRound(round);
      const end = this.endOfRound(round);
      const seconds = (end - from) / speed;

      if (left < seconds) {
        return { songTime: from + left * speed, round };
      }

      left -= seconds;
      from = end;
      round += 1;
    }
  }

  setPlaybackSpeed(speed: number) {
    if (speed === this.playbackSpeed) {
      return;
    }

    this.restartWith(() => {
      this.baseSpeed = speed;
      this.prepare();
    });
  }

  /** Speeds up by a step every few rounds, or stays put without one. */
  setSpeedRamp(ramp: SpeedRamp | undefined) {
    if (!isEqual(ramp, this.ramp)) {
      this.restartWith(() => {
        this.ramp = ramp;
      });
    }
  }

  /** Makes a change, and carries on from the same place if it was playing. */
  private restartWith(change: () => void) {
    const running = this.isInitialised && this.context.state === 'running';
    const resumeAt = running ? this.currentTime : undefined;
    const deferredStart =
      running && this.startedAt > this.context.currentTime
        ? this.startedAt
        : undefined;

    if (this.isInitialised) {
      this.stop();
    }

    change();

    if (resumeAt !== undefined) {
      void this.start(resumeAt, deferredStart);
    }
  }

  setLoop(loop: LoopWindow | undefined) {
    if (this.loop?.start === loop?.start && this.loop?.end === loop?.end) {
      return;
    }

    const running = this.isInitialised && this.context.state === 'running';

    if (!running) {
      this.loop = loop;

      return;
    }

    const resumeAt = this.currentTime;
    const deferredStart =
      this.startedAt > this.context.currentTime ? this.startedAt : undefined;
    const scheduledSongEnd =
      this.offset +
      (this.totalScheduledSamples / this.context.sampleRate) * this.baseSpeed;
    const needsRestart =
      this.loopPass > 0 ||
      (loop !== undefined &&
        loop.end > loop.start &&
        scheduledSongEnd > loop.end);

    if (needsRestart) {
      // What it had built up to, as the rounds are counted afresh.
      this.baseSpeed = this.playbackSpeed;
    }

    this.loop = loop;

    if (
      needsRestart &&
      (!loop || (resumeAt >= loop.start && resumeAt < loop.end))
    ) {
      void this.start(resumeAt, deferredStart);
    }
  }

  private setStreamSpeed(speed: number) {
    if (speed !== this.streamSpeed) {
      this.streamSpeed = speed;
      this.stream.setSpeed(speed);
    }
  }

  private prepare() {
    const speed = this.baseSpeed;

    this.prepared = this.ready
      .then((tracks) => {
        if (this.isDestroyed) {
          return;
        }

        if (!this.voicesBuilt) {
          const voices = this.buildVoices(tracks);

          this.stream.init(voices, speed, this.groups, this.context.sampleRate);
          // All that is played comes from the stream, which has its own copy.
          tracks.forEach((track) => track.releaseBuffers());
          this.streamSpeed = speed;
          this.voicesBuilt = true;
        } else {
          this.setStreamSpeed(speed);
        }
      })
      .catch(() => {});
  }

  private buildVoices(tracks: SpeedAudioTrack[]): Float32Array[] {
    const voices: Float32Array[] = [];

    this.targets = [];
    this.groups = [];

    tracks.forEach((track) => {
      track.buffers.forEach((buffer, fileIndex) => {
        const voiceStart = voices.length;

        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          voices.push(buffer.getChannelData(channel));
        }

        this.targets.push({
          track,
          fileIndex,
          channels: buffer.numberOfChannels,
          voiceStart,
          sampleRate: buffer.sampleRate,
        });

        this.groups.push({
          start: voiceStart,
          count: buffer.numberOfChannels,
          kind: track.name === DRUM_TRACK_NAME ? 'transient' : 'vocoder',
        });
      });
    });

    return voices;
  }

  async start(offset: number = 0, requestedStartAt?: number) {
    if (this.isInitialised) {
      this.stop();
    }

    this.offset = offset;
    this.epoch += 1;

    const epoch = this.epoch;

    await this.prepared;

    if (this.context.state === 'suspended') {
      await this.context.resume().catch(() => {});
    }

    if (epoch !== this.epoch) {
      return;
    }

    const speed = this.baseSpeed;
    const { sampleRate } = this.context;

    this.setStreamSpeed(speed);
    this.totalOutputSeconds = this.duration / speed;
    this.totalScheduledSamples = 0;
    this.loopPass = 0;

    const outputStartSeconds = offset / speed;

    this.stream.seek(Math.round(outputStartSeconds * sampleRate));
    this.outputProducedSeconds = outputStartSeconds;

    const firstChunk = await this.produceNextChunk(epoch);

    if (epoch !== this.epoch) {
      return;
    }

    const leadStartAt = this.context.currentTime + START_LEAD_SECONDS;
    const startAt = Math.max(requestedStartAt ?? leadStartAt, leadStartAt);

    this.startedAt = startAt;
    this.scheduledUntil = startAt;
    this.isInitialised = true;

    if (firstChunk) {
      this.commitChunk(firstChunk);
    }

    this.timer = setInterval(this.pump, SCHEDULER_INTERVAL_MS);
  }

  private async produceNextChunk(
    epoch: number,
  ): Promise<ProducedChunk | undefined> {
    if (!this.hasActiveLoop()) {
      const blocks = await this.stream.produce(FRAMES_PER_CHUNK);

      if (epoch !== this.epoch || blocks.length === 0) {
        return undefined;
      }

      return { blocks, sampleCount: blocks[0].length };
    }

    let remainingInPass = this.remainingSamplesInLoopPass(this.loop);

    if (remainingInPass <= 0) {
      this.beginNextPass(this.loop);
      remainingInPass = this.remainingSamplesInLoopPass(this.loop);
    }

    const maxChunkSamples = FRAMES_PER_CHUNK * SYNTHESIS_HOP;
    const sampleCount = Math.min(maxChunkSamples, remainingInPass);
    const frames = Math.max(1, Math.ceil(sampleCount / SYNTHESIS_HOP));
    const wrapsAtEnd = sampleCount === remainingInPass;
    const blocks = await this.stream.produce(frames);

    if (epoch !== this.epoch || blocks.length === 0) {
      return undefined;
    }

    if (wrapsAtEnd && this.hasActiveLoop()) {
      this.beginNextPass(this.loop);
    }

    return {
      blocks,
      sampleCount: Math.min(sampleCount, blocks[0].length),
    };
  }

  private beginNextPass({ start }: LoopWindow) {
    this.loopPass += 1;

    const speed = this.speedOfRound(this.loopPass);

    this.setStreamSpeed(speed);
    this.stream.seek(Math.round((start / speed) * this.context.sampleRate));
  }

  private remainingSamplesInLoopPass({ start, end }: LoopWindow): number {
    const unwrappedLoopEnd = end + this.loopPass * (end - start);
    const targetEndSamples = Math.round(
      this.secondsUntil(unwrappedLoopEnd) * this.context.sampleRate,
    );

    return targetEndSamples - this.totalScheduledSamples;
  }

  private commitChunk({ blocks, sampleCount }: ProducedChunk) {
    if (sampleCount <= 0) {
      return;
    }

    this.scheduleBlocks(blocks, this.scheduledUntil, sampleCount);

    const chunkDuration = sampleCount / this.context.sampleRate;

    this.scheduledUntil += chunkDuration;
    this.totalScheduledSamples += sampleCount;
    this.outputProducedSeconds += chunkDuration;
  }

  private scheduleBlocks(
    blocks: SampleBlock[],
    at: number,
    sampleCount: number,
  ) {
    this.targets.forEach((target) => {
      const length = Math.min(sampleCount, blocks[target.voiceStart].length);
      const buffer = this.context.createBuffer(
        target.channels,
        length,
        target.sampleRate,
      );

      for (let channel = 0; channel < target.channels; channel += 1) {
        buffer.copyToChannel(
          blocks[target.voiceStart + channel].subarray(0, length),
          channel,
        );
      }

      target.track.scheduleChunk(target.fileIndex, buffer, at);
    });
  }

  private pump = async () => {
    if (this.pumping || !this.isInitialised) {
      return;
    }

    this.pumping = true;

    const epoch = this.epoch;

    try {
      while (
        epoch === this.epoch &&
        this.isInitialised &&
        this.scheduledUntil < this.context.currentTime + LOOKAHEAD_SECONDS &&
        (this.hasActiveLoop() ||
          this.outputProducedSeconds < this.totalOutputSeconds)
      ) {
        const chunk = await this.produceNextChunk(epoch);

        if (epoch !== this.epoch || !this.isInitialised || !chunk) {
          break;
        }

        this.commitChunk(chunk);
      }
    } finally {
      this.pumping = false;
    }

    if (
      epoch === this.epoch &&
      this.isInitialised &&
      !this.hasActiveLoop() &&
      this.outputProducedSeconds >= this.totalOutputSeconds &&
      this.context.currentTime >= this.scheduledUntil
    ) {
      this.stop();
      this.onEnded?.();
    }
  };

  stop() {
    // What it had built up to is where it carries on from.
    this.baseSpeed = this.playbackSpeed;

    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }

    this.audioTracks.forEach((track) => track.stop());
    this.isInitialised = false;
    this.startedAt = -1;
    this.epoch += 1;
  }

  get currentTime() {
    if (this.startedAt < 0) {
      return 0;
    }

    const { songTime } = this.now();

    return this.hasActiveLoop()
      ? this.wrapLoopTime(songTime)
      : Math.min(this.duration, songTime);
  }

  destroy() {
    this.stop();
    super.destroy();
    this.onEnded = undefined;
    this.stream.destroy();
  }
}
