import { isEqual } from 'es-toolkit';
import {
  AudioTrackHandle,
  LoopWindow,
  SpeedControllableAudioPlayer,
  speedOfRound,
  SpeedRamp,
} from '../audio-player';
import { renderDrumSounds } from './drum-sounds';
import { Limb } from '../../../exercises';
import { LimbPlan, PlayedStroke } from './types';

export const DRUM_SOUNDS_TRACK = 'drums';

const SCHEDULER_INTERVAL_MS = 50;
const LOOKAHEAD_SECONDS = 0.3;
const START_LEAD_SECONDS = 0.05;
// The picture, and so the score, is this far ahead of the sound at most.
const ROUND_END_SECONDS = 0.25;
const GRACE_SPACING_SECONDS = 0.035;
const STRENGTH = { ghost: 0.18, grace: 0.25, normal: 0.6, accent: 1 };

interface Moment {
  /** Song time, without the loop's jumps back taken out. */
  position: number;
  round: number;
}

/**
 * Plays an exercise, which has no recording to keep time for it. Drum sounds are
 * made on the spot and timed one by one, so any speed sounds natural, and the
 * speed can step up exactly as the loop comes round.
 */
export class ExercisePlayer implements SpeedControllableAudioPlayer {
  readonly context = new AudioContext({ latencyHint: 'playback' });
  readonly ready: Promise<unknown> = Promise.resolve();
  readonly audioTracks: AudioTrackHandle[];
  isInitialised = false;
  private master: GainNode;
  private drums: GainNode;
  private sounds: ReturnType<typeof renderDrumSounds>;
  /** What has been handed over, and when it starts. */
  private pending = new Map<AudioBufferSourceNode, number>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private startedAt = -1;
  private offset = 0;
  /** The speed of the first round since starting. The ramp builds on it. */
  private baseSpeed = 1;
  private ramp: SpeedRamp | undefined;
  private loop: LoopWindow | undefined;
  private limbPlan: LimbPlan | undefined;
  /** Times played with these limbs, before the rounds of this start. */
  private earlierPlays = 0;
  private toldPlays = 0;
  /** The next stroke to hand to the audio clock. */
  private next = { index: 0, round: 0 };

  constructor(
    private strokes: PlayedStroke[],
    public duration: number,
    private onEnded: () => void,
    /** Called with the times played with these limbs, and if one has joined. */
    private onPlays?: (plays: number, joined?: Limb) => void,
  ) {
    this.master = this.context.createGain();
    this.master.connect(this.context.destination);
    this.drums = this.context.createGain();
    this.drums.connect(this.master);
    this.sounds = renderDrumSounds(
      this.context,
      strokes.map(({ drum }) => drum),
    );
    this.audioTracks = [
      {
        name: DRUM_SOUNDS_TRACK,
        setVolume: (gain) =>
          this.drums.gain.setValueAtTime(gain, this.context.currentTime),
      },
    ];
  }

  get playbackSpeed(): number {
    return this.speedOfRound(this.now().round);
  }

  /** How many times the loop has come round since starting. */
  get round(): number {
    return this.now().round;
  }

  get currentTime(): number {
    if (this.startedAt < 0) {
      return 0;
    }

    const { position, round } = this.now();

    return this.activeLoop
      ? position - round * this.loopSeconds
      : Math.min(this.duration, position);
  }

  setPlaybackSpeed(speed: number): void {
    this.rebase(() => {
      this.baseSpeed = speed;
    });
  }

  /** Speeds up by a step every few rounds, or stays put without one. */
  setSpeedRamp(ramp: SpeedRamp | undefined): void {
    this.rebase(() => {
      this.ramp = ramp;
    });
  }

  setLoop(loop: LoopWindow | undefined): void {
    if (this.loop?.start === loop?.start && this.loop?.end === loop?.end) {
      return;
    }

    this.rebase(() => {
      this.loop = loop;
    });
  }

  /** Changes what is played without stopping, as it is being written. */
  setMusic(strokes: PlayedStroke[], duration: number): void {
    const change = () => {
      const missing = strokes
        .map(({ drum }) => drum)
        .filter((drum) => !this.sounds.has(drum));

      renderDrumSounds(this.context, missing).forEach((sound, drum) =>
        this.sounds.set(drum, sound),
      );
      this.strokes = strokes;

      if (this.loop?.end === this.duration) {
        this.loop = { ...this.loop, end: duration };
      }

      this.duration = duration;
    };

    if (this.startedAt >= 0 && this.currentTime >= duration) {
      this.silence();
      change();
      this.begin(0, this.heardAt());
    } else {
      this.rebase(change);
    }
  }

  /** Plays only some limbs, and adds the next just as the loop comes round. */
  setLimbPlan(plan: LimbPlan | undefined): void {
    if (isEqual(plan?.limbs, this.limbPlan?.limbs)) {
      // What is on its way is right already, so the music isn't touched.
      this.limbPlan = plan;
      // A round that is as good as over isn't one of those to come.
      this.earlierPlays = -this.now().round - (this.isRoundEnding ? 1 : 0);
    } else {
      this.rebase(() => {
        this.limbPlan = plan;
        this.earlierPlays = 0;
      });
    }

    this.tellPlays();
  }

  setMasterVolume(volume: number): void {
    this.master.gain.setValueAtTime(volume, this.context.currentTime);
  }

  start(offset = 0, startAt?: number): void {
    this.stop();
    this.begin(
      offset,
      Math.max(startAt ?? 0, this.context.currentTime + START_LEAD_SECONDS),
    );
  }

  stop(): void {
    // What it had built up to is where it carries on from.
    this.keepRounds();
    clearInterval(this.timer);
    this.timer = undefined;
    this.silence(true);
    this.isInitialised = false;
    this.startedAt = -1;
  }

  pause(): void {
    void this.context.suspend();
  }

  /** `songTime` counts on past the end of the loop, as if it never went back. */
  contextTimeForSongTime(songTime: number): number {
    if (this.startedAt < 0) {
      return this.context.currentTime;
    }

    let at = this.startedAt;
    let from = this.offset;
    let round = 0;

    for (
      let end = this.endOfRound(0);
      songTime >= end;
      end = this.endOfRound(round)
    ) {
      at += (end - from) / this.speedOfRound(round);
      from = end;
      round += 1;
    }

    return at + (songTime - from) / this.speedOfRound(round);
  }

  destroy(): void {
    this.stop();
    this.master.disconnect();
    void this.context.close();
  }

  private begin(offset: number, startAt: number): void {
    this.offset = offset;
    this.startedAt = startAt;
    this.isInitialised = true;
    this.next = { index: this.firstStrokeFrom(offset), round: 0 };
    this.schedule();
    clearInterval(this.timer);
    this.timer = setInterval(this.schedule, SCHEDULER_INTERVAL_MS);
  }

  /** Makes a change without moving from where the music is now. */
  private rebase(change: () => void): void {
    if (this.startedAt < 0) {
      change();

      return;
    }

    const position = this.currentTime;
    const startAt = Math.max(this.startedAt, this.heardAt());

    this.keepRounds();
    change();
    this.silence();
    this.begin(position, startAt);
  }

  private get isRoundEnding(): boolean {
    return (
      this.startedAt >= 0 &&
      this.activeLoop !== undefined &&
      this.activeLoop.end - this.currentTime <
        ROUND_END_SECONDS * this.playbackSpeed
    );
  }

  /** As the rounds are about to be counted from the start again. */
  private keepRounds(): void {
    const { round } = this.now();

    this.baseSpeed = this.speedOfRound(round);
    this.earlierPlays += round;
  }

  private tellPlays(joined?: Limb): void {
    const plays = this.earlierPlays + this.now().round;

    if (joined || plays !== this.toldPlays) {
      this.toldPlays = plays;
      this.onPlays?.(plays, joined);
    }
  }

  private hasNextJoined(round: number): boolean {
    return (
      this.limbPlan?.next !== undefined &&
      this.earlierPlays + round >= this.limbPlan.plays
    );
  }

  private isHeard({ limb }: PlayedStroke, round: number): boolean {
    return (
      !this.limbPlan ||
      !limb ||
      this.limbPlan.limbs.includes(limb) ||
      (limb === this.limbPlan.next && this.hasNextJoined(round))
    );
  }

  private followLimbPlan(): void {
    const joined = this.limbPlan?.next;

    if (!this.limbPlan || !joined || !this.hasNextJoined(this.now().round)) {
      this.tellPlays();

      return;
    }

    const limbs = [...this.limbPlan.limbs, joined];

    this.limbPlan = { limbs, plays: 0 };
    this.earlierPlays = -this.now().round;
    this.tellPlays(joined);
  }

  private get activeLoop(): LoopWindow | undefined {
    return this.loop &&
      this.loop.end > this.loop.start &&
      this.offset < this.loop.end
      ? this.loop
      : undefined;
  }

  private get loopSeconds(): number {
    return this.activeLoop ? this.activeLoop.end - this.activeLoop.start : 0;
  }

  private endOfRound(round: number): number {
    return this.activeLoop
      ? this.activeLoop.end + round * this.loopSeconds
      : Infinity;
  }

  private speedOfRound(round: number): number {
    return speedOfRound(this.baseSpeed, this.ramp, round);
  }

  /** The audio clock when what is being heard now was sent out. */
  private heardAt(): number {
    const latency =
      this.context.state === 'running'
        ? this.context.outputLatency || this.context.baseLatency || 0
        : 0;

    return this.context.currentTime - latency;
  }

  private now(): Moment {
    if (this.startedAt < 0) {
      return { position: this.offset, round: 0 };
    }

    let left = Math.max(0, this.heardAt() - this.startedAt);
    let from = this.offset;
    let round = 0;

    for (;;) {
      const end = this.endOfRound(round);
      const speed = this.speedOfRound(round);
      const seconds = (end - from) / speed;

      if (left < seconds) {
        return { position: from + left * speed, round };
      }

      left -= seconds;
      from = end;
      round += 1;
    }
  }

  private firstStrokeFrom(position: number): number {
    const index = this.strokes.findIndex(({ time }) => time >= position - 1e-6);

    return index < 0 ? this.strokes.length : index;
  }

  /** The next stroke and when it is due, going back round the loop if need be. */
  private nextStroke(): (PlayedStroke & { at: number }) | undefined {
    const loop = this.activeLoop;
    const isPlayed = (index: number) =>
      index < this.strokes.length &&
      (!loop || this.strokes[index].time < loop.end - 1e-6);

    if (loop && !isPlayed(this.next.index)) {
      const index = this.firstStrokeFrom(loop.start);

      if (isPlayed(index)) {
        this.next = { index, round: this.next.round + 1 };
      }
    }

    if (!isPlayed(this.next.index)) {
      return undefined;
    }

    const stroke = this.strokes[this.next.index];

    return {
      ...stroke,
      at: this.contextTimeForSongTime(
        stroke.time + this.next.round * this.loopSeconds,
      ),
    };
  }

  private schedule = (): void => {
    if (this.startedAt < 0) {
      return;
    }

    this.followLimbPlan();

    const horizon = this.context.currentTime + LOOKAHEAD_SECONDS;

    for (
      let stroke = this.nextStroke();
      stroke && stroke.at <= horizon;
      stroke = this.nextStroke()
    ) {
      if (this.isHeard(stroke, this.next.round)) {
        this.play(stroke, stroke.at);
      }

      this.next.index += 1;
    }

    if (!this.activeLoop && this.currentTime >= this.duration) {
      this.stop();
      this.onEnded();
    }
  };

  private play(stroke: PlayedStroke, at: number): void {
    for (let before = stroke.graceNotes; before > 0; before -= 1) {
      this.playSound(
        stroke,
        at - before * GRACE_SPACING_SECONDS,
        STRENGTH.grace,
      );
    }

    this.playSound(
      stroke,
      at,
      stroke.isAccent
        ? STRENGTH.accent
        : stroke.isGhost
        ? STRENGTH.ghost
        : STRENGTH.normal,
    );
  }

  private playSound({ drum }: PlayedStroke, at: number, strength: number) {
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();

    source.buffer = this.sounds.get(drum) ?? null;
    gain.gain.value = strength;
    source.connect(gain);
    gain.connect(this.drums);
    source.addEventListener('ended', () => {
      this.pending.delete(source);
      gain.disconnect();
    });

    const startAt = Math.max(at, this.context.currentTime);

    source.start(startAt);
    this.pending.set(source, startAt);
  }

  /** Takes back what hasn't started, and cuts off what has if asked to. */
  private silence(isCuttingOff = false): void {
    this.pending.forEach((startAt, source) => {
      if (isCuttingOff || startAt > this.context.currentTime) {
        source.stop();
        this.pending.delete(source);
      }
    });
  }
}
