import {
  Measure,
  Note,
  ParsedChart,
  RenderData,
} from '../../../chart-parser/types';
import { InputMapping, ScoreData } from '../../../types';
import { PlayheadStyle } from '../../types';
import { InputEvent } from '../../input/types';
import { AudioPlayerFactory, PlayerMode, TrackConfig } from '../audio-player';

export interface EngineOptions {
  trackData: TrackConfig[];
  isDev: boolean;
  player: PlayerMode;
  /** Plays something other than a song's recordings. */
  createPlayer?: AudioPlayerFactory;
  /** Judges hits in real time, however fast or slow it plays. */
  hasSteadyHitWindow?: boolean;
  subscribeInput: (listener: (event: InputEvent) => void) => () => void;
  onEnded: (score: ScoreData) => void;
  onError: () => void;
}

export interface EngineContext {
  chart: ParsedChart | undefined;
  measures: Measure[];
  renderData: RenderData[];
  delaySeconds: number;
  countInEnabled: boolean;
  finishAfterLastNote?: boolean;
  minDurationSeconds: number;
  mapping: InputMapping;
}

export interface EngineSettings {
  playheadStyle: PlayheadStyle;
}

export type JudgeHitHandler = (pos: NotePos, prefixes: string[]) => void;

export type JudgeStrikeHandler = (
  pos: NotePos,
  strike: {
    prefixes: string[];
    value: number;
    /** False if it was too soft for an accent, or too hard for a ghost. */
    counts: boolean;
    /** Whether the note had been hit already. */
    isExtra: boolean;
  },
) => void;

/** How one time round the loop went. */
export interface LoopScore extends ScoreData {
  hitNotes: number;
  speed: number;
}

export interface JudgeContext {
  chart: ParsedChart | undefined;
  measures: Measure[];
  mapping: InputMapping;
}

export type IsHit = (tick: number, prefix: string) => boolean;

export interface GameRendererContext {
  chart: ParsedChart | undefined;
  renderData: RenderData[];
}

export interface GameRendererRefs {
  cursorEl: HTMLElement | undefined;
  highlightEls: (HTMLElement | undefined)[];
  /** The row that slides under a fixed playhead in the scrolling layout. */
  trackEl?: HTMLElement;
}

export interface NotePos {
  measureIdx: number;
  noteIdx: number;
}

export interface NoteEntry {
  tick: number;
  note: Note;
  pos: NotePos;
}

export interface ActiveNote extends NotePos {
  noteHeadEls: SVGElement[];
}

export type PlaybackState =
  | 'idle'
  | 'parked'
  | 'counting-in'
  | 'playing'
  | 'ended';

export interface LoopRegion {
  startTick: number;
  endTick: number;
}

export interface TransportContext {
  chart: ParsedChart | undefined;
  measures: Measure[];
  delaySeconds: number;
  countInEnabled: boolean;
  finishAfterLastNote?: boolean;
  minDurationSeconds: number;
}

export interface PlaybackSnapshot {
  state: PlaybackState;
  isPlaying: boolean;
  isCounting: boolean;
  isStarted: boolean;
  isEnded: boolean;
  countInBeat: number | undefined;
  countInBeatMs: number | undefined;
  isReady: boolean;
  /** The audio couldn't be loaded, so it never will be ready. */
  hasFailed: boolean;
  duration: number;
  playbackSpeed: number;
  /** How many times the loop has come round, where the player keeps count. */
  round: number;
}

export interface TransportOptions {
  trackData: TrackConfig[];
  isDev: boolean;
  createPlayer: AudioPlayerFactory;
  onEnded: () => void;
  onError: () => void;
  onSeek?: (tick: number) => void;
  /** Each picture for which the audio clock hasn't moved since the last. */
  onClockHeld?: () => void;
}
