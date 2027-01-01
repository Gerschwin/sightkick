export type SampleBlock = Float32Array<ArrayBuffer>;

export interface TrackConfig {
  name: string;
  urls: string[];
}

export interface AudioTrackHandle {
  name: string;
  setVolume(gain: number): void;
}

export interface LoopWindow {
  start: number;
  end: number;
}

export interface AudioPlayer {
  ready: Promise<unknown>;
  context: AudioContext;
  audioTracks: AudioTrackHandle[];
  duration: number;
  isInitialised: boolean;
  currentTime: number;
  start(offset?: number, startAt?: number): Promise<void> | void;
  stop(): void;
  pause(): void;
  setMasterVolume(volume: number): void;
  setLoop?(loop: LoopWindow | undefined): void;
  contextTimeForSongTime(songTime: number): number;
  destroy(): void;
}

/** Speeding up by itself as a loop goes round. */
export interface SpeedRamp {
  /** How much faster each step is, as a playback speed. */
  step: number;
  /** How many times round between steps. */
  rounds: number;
  max: number;
}

export interface SpeedControllableAudioPlayer extends AudioPlayer {
  playbackSpeed: number;
  /** How many times the loop has come round, where the player keeps count. */
  round?: number;
  setPlaybackSpeed(speed: number): void;
  setSpeedRamp?(ramp: SpeedRamp | undefined): void;
}

export function isSpeedControllable(
  player: AudioPlayer,
): player is SpeedControllableAudioPlayer {
  return 'setPlaybackSpeed' in player;
}

export type AudioPlayerFactory = (
  trackConfigs: TrackConfig[],
  onEnded: () => void,
  getMinDurationSeconds: () => number,
) => AudioPlayer;
