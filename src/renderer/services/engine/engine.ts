import { Measure, ParsedChart } from '../../../chart-parser/types';
import { InputMapping, ScoreData } from '../../../types';
import { secondsToTicks, ticksToSeconds } from '../../../chart-parser/timing';
import { TimeStore } from '../time-store';
import { AudioPlayer, SpeedRamp } from '../audio-player/types';
import { playerFactoryForMode } from '../audio-player/factories';
import { Transport } from './transport';
import { Judge } from './judge';
import { GameRenderer } from './game-renderer';
import { DISPLAY_LEAD_SECONDS } from './staff-scroller';
import { HitStrength } from '../hit-strength';
import { LiveScore } from '../live-score';
import { TimingFeedback } from '../timing-feedback';
import { HIT_TOLERANCE_SECONDS } from './constants';
import { elementOf, loopedOffset, scoredPrefixes } from './helpers';
import { lowerBound } from '../../helpers';
import {
  EngineContext,
  EngineOptions,
  GameRendererRefs,
  EngineSettings,
  LoopRegion,
  LoopScore,
  NotePos,
  PlaybackSnapshot,
} from './types';

export class Engine {
  readonly timing = new TimingFeedback();
  readonly strength = new HitStrength();
  readonly score = new LiveScore();
  private hasSteadyHitWindow: boolean;
  private staffOffsetSeconds = 0;
  private loopRegion: LoopRegion | undefined;
  private transport: Transport;
  private player: AudioPlayer | undefined;
  private judge = new Judge();
  private renderer = new GameRenderer(
    (tick, key) => this.judge.isHit(tick, key),
    (key) => this.judge.isScored(key),
  );
  private onEndedCb: (score: ScoreData) => void;
  private chart: ParsedChart | undefined;
  private measures: Measure[] = [];
  private delaySeconds = 0;
  private mapping: InputMapping = {};
  private timeUnsub: () => void;
  private transportUnsub: () => void;
  private inputUnsub: () => void;
  private hitUnsub: () => void;
  private passUnsub: () => void;
  private strikeUnsub: () => void;
  private roundUnsub: () => void;
  private loopListeners = new Set<(score: LoopScore) => void>();
  /** As of the last frame, when a loop that just ended was still going. */
  private frameSpeed = 1;

  constructor(options: EngineOptions) {
    this.onEndedCb = options.onEnded;

    this.hasSteadyHitWindow = options.hasSteadyHitWindow ?? false;

    const createPlayer =
      options.createPlayer ?? playerFactoryForMode(options.player);

    this.transport = new Transport({
      trackData: options.trackData,
      createPlayer: (trackConfigs, onEnded, getMinDurationSeconds) => {
        this.player = createPlayer(
          trackConfigs,
          onEnded,
          getMinDurationSeconds,
        );

        return this.player;
      },
      onEnded: () => this.handleEnded(),
      onError: options.onError,
      onSeek: (tick) => {
        this.judge.rewindTo(tick);
        this.timing.rewindTo(tick);
        this.strength.rewind();
        this.score.refresh();
      },
      onClockHeld: () => {
        // A scrolling staff moves by itself.
        if (this.renderer.hasMovingCursor) {
          this.renderFrame();
        }
      },
    });
    this.timeUnsub = this.transport.timeStore.subscribe(this.handleFrame);
    this.transportUnsub = this.transport.subscribe(this.handleTransportChange);
    this.inputUnsub = options.subscribeInput((event) =>
      this.judge.handleInput(event),
    );
    this.hitUnsub = this.judge.onHit((pos, prefixes) => {
      this.recordTiming(pos, prefixes);
      this.renderer.paintHit(pos, prefixes);
    });
    this.strikeUnsub = this.judge.onStrike((pos, { prefixes, ...strike }) => {
      const tick = this.measures[pos.measureIdx]?.notes[pos.noteIdx]?.tick;

      new Set(prefixes.map(elementOf)).forEach((element) => {
        if (element && tick !== undefined) {
          this.strength.record({ tick, element, ...strike });
        }
      });
    });
    this.roundUnsub = this.judge.onRound(() => this.strength.startRound());
    this.passUnsub = this.judge.onPass((score) =>
      this.loopListeners.forEach((listener) =>
        listener({ ...score, speed: this.frameSpeed }),
      ),
    );
  }

  get timeStore(): TimeStore {
    return this.transport.timeStore;
  }

  subscribe = (listener: () => void): (() => void) =>
    this.transport.subscribe(listener);

  /** Called with how each whole time round the loop went. */
  onLoop = (listener: (score: LoopScore) => void): (() => void) => {
    this.loopListeners.add(listener);

    return () => {
      this.loopListeners.delete(listener);
    };
  };

  getSnapshot = (): PlaybackSnapshot => this.transport.getSnapshot();

  setContext(context: EngineContext): void {
    this.chart = context.chart;
    this.measures = context.measures;
    this.score.refresh();
    this.delaySeconds = context.delaySeconds;
    this.mapping = context.mapping;
    this.renderer.setContext({
      chart: context.chart,
      renderData: context.renderData,
    });
    this.transport.setContext({
      chart: context.chart,
      measures: context.measures,
      delaySeconds: context.delaySeconds,
      countInEnabled: context.countInEnabled,
      finishAfterLastNote: context.finishAfterLastNote,
      minDurationSeconds: context.minDurationSeconds,
    });
    this.judge.setContext({
      chart: context.chart,
      measures: context.measures,
      mapping: context.mapping,
    });

    this.renderFrame();
  }

  setSettings(settings: EngineSettings): void {
    this.renderer.setSettings(settings.playheadStyle);
    this.renderFrame();
  }

  setClickSettings(volume: number, tone: number): void {
    this.transport.setClickSettings(volume, tone);
  }

  setMapping(mapping: InputMapping): void {
    this.mapping = mapping;
    this.judge.setContext({
      chart: this.chart,
      measures: this.measures,
      mapping,
    });
    this.score.refresh();
  }

  setRendererRefs(rendererRefs: GameRendererRefs): void {
    this.renderer.setRefs(rendererRefs);
    this.renderFrame();
  }

  setLoopRegion(region: LoopRegion | undefined): void {
    this.loopRegion = region;
    this.judge.setLoopRegion(region);
    this.renderer.setLoopRegion(region);
    this.transport.setLoopRegion(region);
  }

  play(): void {
    this.transport.play();
  }

  playFromTick(tick: number): void {
    this.transport.playFromTick(tick);
  }

  pause(): void {
    this.transport.pause();
  }

  cancel(): void {
    this.transport.cancel();
  }

  seekSeconds(seconds: number): void {
    this.transport.seekSeconds(seconds);
  }

  setStemVolume(name: string, gain: number): void {
    this.transport.setStemVolume(name, gain);
  }

  setMasterVolume(gain: number): void {
    this.transport.setMasterVolume(gain);
  }

  setPlaybackSpeed(speed: number): void {
    if (speed !== this.transport.playbackSpeed) {
      this.judge.spoilPass();
    }

    this.transport.setPlaybackSpeed(speed);
    this.timing.clear();
    this.syncPlaybackRate();
  }

  setSpeedRamp(ramp: SpeedRamp | undefined): void {
    this.transport.setSpeedRamp(ramp);
  }

  /** Shows the scrolling layout earlier, or later if negative. */
  setStaffOffset(ms: number): void {
    this.staffOffsetSeconds = ms / 1000;
    this.renderer.setStaffOffset(this.staffOffsetSeconds);
  }

  /** How far ahead of the audio to draw things, so that they meet the beat. */
  get displayLead(): number {
    return this.transport.getSnapshot().isPlaying
      ? (DISPLAY_LEAD_SECONDS + this.staffOffsetSeconds) *
          this.transport.playbackSpeed
      : 0;
  }

  /** Looks around the scrolling layout while playback is stopped. */
  pan(distance: number): void {
    this.renderer.pan(distance);
  }

  showMeasure(index: number): void {
    this.renderer.showMeasure(index);
  }

  renderFrame(): void {
    if (!this.chart) {
      return;
    }

    const chartTime = this.transport.timeStore.get() - this.delaySeconds;
    const tick = secondsToTicks(
      chartTime,
      this.chart.resolution,
      this.chart.tempos,
    );

    this.judge.setTick(tick);
    this.frameSpeed = this.transport.playbackSpeed;
    this.renderer.render(chartTime, tick);
    this.updateScore(chartTime, this.chart);
  }

  private updateScore(chartTime: number, chart: ParsedChart): void {
    // The last notes of a bar can still be hit just after it.
    const settledTick = secondsToTicks(
      chartTime - HIT_TOLERANCE_SECONDS,
      chart.resolution,
      chart.tempos,
    );
    const bar =
      lowerBound(
        this.measures.length,
        (index) => this.measures[index].startTick > settledTick,
      ) - 1;

    this.score.enterBar(bar, () => ({
      song: this.judge.scoreBefore(),
      played: this.judge.scoreBefore(this.measures[bar]?.startTick ?? 0),
    }));
  }

  dispose(): void {
    this.timeUnsub();
    this.transportUnsub();
    this.inputUnsub();
    this.hitUnsub();
    this.passUnsub();
    this.strikeUnsub();
    this.roundUnsub();
    this.loopListeners.clear();
    this.renderer.dispose();
    this.transport.dispose();
  }

  /**
   * How far a hit landed from its note, in real time: slowed playback stretches
   * the gap between song positions, so it is divided back out.
   */
  private recordTiming(pos: NotePos, prefixes: string[]): void {
    const { chart } = this;
    const note = this.measures[pos.measureIdx]?.notes[pos.noteIdx];

    // The soft stroke before a flam may be the one that was heard.
    if (!chart || !note || note.graceNotes?.length) {
      return;
    }

    const secondsAt = (tick: number) =>
      ticksToSeconds(tick, chart.resolution, chart.tempos);
    const played = this.transport.livePosition - this.delaySeconds;
    const loopSeconds = this.loopRegion
      ? secondsAt(this.loopRegion.endTick) -
        secondsAt(this.loopRegion.startTick)
      : 0;
    const offsetMs =
      (loopedOffset(played - secondsAt(note.tick), loopSeconds) * 1000) /
      this.transport.playbackSpeed;

    new Set(prefixes.map(elementOf)).forEach((element) => {
      if (element) {
        this.timing.record(element, offsetMs, note.tick);
      }
    });
  }

  private handleFrame = (): void => {
    this.renderFrame();
  };

  private handleTransportChange = (): void => {
    this.judge.setEnabled(this.transport.getSnapshot().isPlaying);
    this.syncPlaybackRate();
  };

  private syncPlaybackRate(): void {
    if (this.hasSteadyHitWindow) {
      this.judge.setPlaybackSpeed(this.transport.playbackSpeed);
    }

    this.renderer.setPlaybackRate(
      this.transport.getSnapshot().isPlaying ? this.transport.playbackSpeed : 0,
    );
  }

  private handleEnded(): void {
    const score = this.judge.scoreBefore();

    this.score.set({ song: score, played: score });
    this.onEndedCb({
      hitNotes: this.judge.hitCount,
      falseHits: this.judge.falseHitCount,
      totalNotes: this.totalNotes(),
    });
  }

  private totalNotes(): number {
    return this.measures
      .flatMap((measure) => measure.notes)
      .reduce(
        (sum, note) => sum + scoredPrefixes(note, this.mapping).length,
        0,
      );
  }
}
