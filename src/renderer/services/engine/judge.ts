import { isEqual } from 'es-toolkit';
import { Measure, Note, ParsedChart } from '../../../chart-parser/types';
import { InputMapping, ScoreData } from '../../../types';
import { CROSS_STICK_KEY } from '../../../chart-parser/constants';
import { InputEvent } from '../../input/types';
import { secondsToTicks, ticksToSeconds } from '../../../chart-parser/timing';
import {
  JudgeContext,
  JudgeHitHandler,
  JudgeStrikeHandler,
  LoopRegion,
  NoteEntry,
  NotePos,
} from './types';
import {
  ACCENT_VALUE_THRESHOLD,
  ELEMENT_TO_KEYS,
  GHOST_VALUE_THRESHOLD,
  HIT_TOLERANCE_SECONDS,
} from './constants';
import { isExtraPiece, isScored, keyPrefix, scoredPrefixes } from './helpers';
import { lowerBound } from '../../helpers';

export class Judge {
  private chart: ParsedChart | undefined;
  private measures: Measure[] = [];
  private noteIndex: NoteEntry[] = [];
  private mapping: InputMapping = {};
  /** The extra pieces this song has, as most have none. */
  private extras = new Set<string>();
  private loopRegion: LoopRegion | undefined;
  private enabled = false;
  private toleranceSeconds = HIT_TOLERANCE_SECONDS;
  private currentTick: number | undefined;
  private hits = new Map<number, Set<string>>();
  private hitTotal = 0;
  private falseHitTicks: number[] = [];
  /** How many extra hits each flam or drag has had for its quiet strokes. */
  private graceHits = new Map<number, number>();
  private hitListeners = new Set<JudgeHitHandler>();
  private strikeListeners = new Set<JudgeStrikeHandler>();
  private roundListeners = new Set<() => void>();
  private passListeners = new Set<(score: Required<ScoreData>) => void>();
  /** Counted apart, as the ticks can't tell one time round from the next. */
  private passFalseHits = 0;
  /** Whether this time round began at the start of the loop. */
  private isWholePass = false;

  setContext(context: JudgeContext): void {
    const chartChanged = this.chart !== context.chart;
    const measuresChanged = this.measures !== context.measures;
    const mappingChanged = this.mapping !== context.mapping;

    this.chart = context.chart;
    this.mapping = context.mapping;
    this.measures = context.measures;

    if (measuresChanged) {
      this.extras = new Set(
        context.measures.flatMap(({ notes }) =>
          notes.flatMap((note) => note.notes.filter(isExtraPiece)),
        ),
      );
    }

    // What counts depends on which extra pieces have a pad.
    if (measuresChanged || mappingChanged) {
      this.buildNoteIndex();
    }

    if (chartChanged) {
      if (this.isJustStarting) {
        // Notes that are added as the loop comes round are part of this time
        // round, and a hit on one of them may have come before it was there.
        this.falseHitTicks = [];
        this.passFalseHits = 0;
      } else {
        this.reset();
      }
    }
  }

  private get isJustStarting(): boolean {
    return (
      this.isWholePass &&
      this.loopRegion !== undefined &&
      this.chart !== undefined &&
      this.currentTick !== undefined &&
      this.currentTick - this.loopRegion.startTick < this.chart.resolution
    );
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** Keeps how close a hit must be the same in real time at any speed. */
  setPlaybackSpeed(speed: number): void {
    this.toleranceSeconds = HIT_TOLERANCE_SECONDS * speed;
  }

  setLoopRegion(region: LoopRegion | undefined): void {
    // The same one is set again when the music is drawn again.
    if (!isEqual(region, this.loopRegion)) {
      this.isWholePass = false;
    }

    this.loopRegion = region;
    this.buildNoteIndex();
  }

  setTick(tick: number | undefined): void {
    if (tick === undefined) {
      this.currentTick = undefined;

      return;
    }

    const effectiveTick = this.wrapLoopTick(tick);

    if (
      this.loopRegion &&
      this.currentTick !== undefined &&
      effectiveTick < this.currentTick
    ) {
      this.finishPass();
      // All of them, even if the picture was late and it is past the first.
      this.rewindTo(Math.min(effectiveTick, this.loopRegion.startTick));
      this.currentTick = effectiveTick;
      this.roundListeners.forEach((listener) => listener());

      return;
    }

    this.currentTick = effectiveTick;
  }

  rewindTo(tick: number): void {
    for (const [hitTick, prefixes] of this.hits) {
      if (hitTick >= tick) {
        this.hitTotal -= prefixes.size;
        this.hits.delete(hitTick);
      }
    }

    for (const graceTick of this.graceHits.keys()) {
      if (graceTick >= tick) {
        this.graceHits.delete(graceTick);
      }
    }

    this.falseHitTicks = this.falseHitTicks.filter((t) => t < tick);
    this.currentTick = tick;
    this.passFalseHits = 0;
    // Going from ticks to seconds and back can be off by a fraction of one.
    this.isWholePass =
      this.loopRegion !== undefined && tick < this.loopRegion.startTick + 1;
  }

  /** This time round won't count, such as when the speed changes halfway. */
  spoilPass(): void {
    this.isWholePass = false;
  }

  /** Called with the score of each whole time round the loop. */
  onPass(listener: (score: Required<ScoreData>) => void): () => void {
    this.passListeners.add(listener);

    return () => {
      this.passListeners.delete(listener);
    };
  }

  private finishPass(): void {
    if (!this.isWholePass) {
      return;
    }

    const score = {
      hitNotes: this.noteIndex.reduce(
        (sum, { tick }) => sum + (this.hits.get(tick)?.size ?? 0),
        0,
      ),
      totalNotes: this.noteIndex.reduce(
        (sum, { note }) => sum + scoredPrefixes(note, this.mapping).length,
        0,
      ),
      falseHits: this.passFalseHits,
    };

    this.passListeners.forEach((listener) => listener(score));
  }

  onHit(listener: JudgeHitHandler): () => void {
    this.hitListeners.add(listener);

    return () => {
      this.hitListeners.delete(listener);
    };
  }

  /** Called with how hard a note was hit, even if that was wrong for it. */
  onStrike(listener: JudgeStrikeHandler): () => void {
    this.strikeListeners.add(listener);

    return () => {
      this.strikeListeners.delete(listener);
    };
  }

  /** Called each time the loop comes round, whole or not. */
  onRound(listener: () => void): () => void {
    this.roundListeners.add(listener);

    return () => {
      this.roundListeners.delete(listener);
    };
  }

  /** The score for the notes before a tick, or for them all. */
  scoreBefore(tick = Infinity): Required<ScoreData> {
    const score = {
      hitNotes: 0,
      totalNotes: 0,
      falseHits: this.falseHitCount,
    };

    for (const entry of this.noteIndex) {
      if (entry.tick >= tick) {
        break;
      }

      score.hitNotes += this.hits.get(entry.tick)?.size ?? 0;
      score.totalNotes += scoredPrefixes(entry.note, this.mapping).length;
    }

    return score;
  }

  isScored(prefix: string): boolean {
    return isScored(prefix, this.mapping);
  }

  isHit(tick: number, prefix: string): boolean {
    return this.hits.get(tick)?.has(prefix) ?? false;
  }

  get hitCount(): number {
    return this.hitTotal;
  }

  get falseHitCount(): number {
    return this.falseHitTicks.length;
  }

  reset(): void {
    this.hits.clear();
    this.graceHits.clear();
    this.hitTotal = 0;
    this.falseHitTicks = [];
    this.passFalseHits = 0;
    this.isWholePass = false;
  }

  private buildNoteIndex(): void {
    const index: NoteEntry[] = [];
    const loop = this.loopRegion;
    const hasLoop = loop !== undefined && loop.endTick > loop.startTick;

    this.measures.forEach((measure, measureIdx) => {
      measure.notes.forEach((note, noteIdx) => {
        if (
          scoredPrefixes(note, this.mapping).length > 0 &&
          (!hasLoop ||
            (note.tick >= loop.startTick && note.tick < loop.endTick))
        ) {
          index.push({ tick: note.tick, note, pos: { measureIdx, noteIdx } });
        }
      });
    });

    index.sort((a, b) => a.tick - b.tick);
    this.noteIndex = index;
  }

  private wrapLoopTick(tick: number): number {
    const loop = this.loopRegion;
    const chart = this.chart;

    if (
      !loop ||
      !chart ||
      loop.endTick <= loop.startTick ||
      this.noteIndex.length === 0 ||
      tick < loop.startTick ||
      tick >= loop.endTick
    ) {
      return tick;
    }

    const currentTimeS = ticksToSeconds(tick, chart.resolution, chart.tempos);
    const toleranceTicks =
      secondsToTicks(
        currentTimeS + this.toleranceSeconds,
        chart.resolution,
        chart.tempos,
      ) - tick;
    const nextFirstTick =
      loop.endTick + (this.noteIndex[0].tick - loop.startTick);
    const lastTick = this.noteIndex[this.noteIndex.length - 1].tick;
    const seamTick = Math.max(
      nextFirstTick - toleranceTicks,
      (lastTick + nextFirstTick) / 2,
    );

    return tick >= seamTick ? tick - (loop.endTick - loop.startTick) : tick;
  }

  private firstNoteAtOrAfter(tick: number): number {
    return lowerBound(
      this.noteIndex.length,
      (index) => this.noteIndex[index].tick >= tick,
    );
  }

  private recordHit(tick: number, prefix: string): void {
    let prefixes = this.hits.get(tick);

    if (!prefixes) {
      prefixes = new Set();
      this.hits.set(tick, prefixes);
    }

    if (!prefixes.has(prefix)) {
      prefixes.add(prefix);
      this.hitTotal += 1;
    }
  }

  private containingMeasure(tick: number): Measure | undefined {
    const firstAfter = lowerBound(
      this.measures.length,
      (index) => this.measures[index].startTick > tick,
    );
    const candidate = this.measures[firstAfter - 1];

    if (candidate && tick >= candidate.startTick && tick < candidate.endTick) {
      return candidate;
    }

    return undefined;
  }

  private isInSilentRegion(tick: number): boolean {
    const containing = this.containingMeasure(tick);

    if (!containing) {
      return true;
    }

    return containing.notes.every(
      (note) => scoredPrefixes(note, this.mapping).length === 0,
    );
  }

  private hasScoreableNoteNear(tick: number, toleranceTicks: number): boolean {
    const entry =
      this.noteIndex[this.firstNoteAtOrAfter(tick - toleranceTicks)];

    return entry !== undefined && entry.tick <= tick + toleranceTicks;
  }

  /**
   * Whether an extra hit is the quiet start of a flam or drag. Either that or
   * its main stroke has the note already, so it can be just after as well. A
   * drag starts earlier than a note can be hit.
   */
  private isGraceHit(
    tick: number,
    toleranceTicks: number,
    expectedPrefixes: Set<string>,
  ): boolean {
    const graceCount = ({ note }: NoteEntry) =>
      (note.graceNotes ?? []).filter((keys) =>
        keys.some((key) => expectedPrefixes.has(keyPrefix(key))),
      ).length;

    for (
      let i = this.firstNoteAtOrAfter(tick - toleranceTicks);
      i < this.noteIndex.length &&
      this.noteIndex[i].tick <= tick + 2 * toleranceTicks;
      i += 1
    ) {
      const entry = this.noteIndex[i];
      const used = this.graceHits.get(entry.tick) ?? 0;

      if (used < graceCount(entry)) {
        this.graceHits.set(entry.tick, used + 1);

        return true;
      }
    }

    const loop = this.loopRegion;
    const first = this.noteIndex[0];

    // The first note of the next time round has its own before the end of this.
    return (
      loop !== undefined &&
      first !== undefined &&
      graceCount(first) > 0 &&
      tick + 2 * toleranceTicks >= loop.endTick + first.tick - loop.startTick
    );
  }

  private maybeRecordFalseHit(
    tick: number,
    toleranceTicks: number,
    expectedPrefixes: Set<string>,
  ): void {
    // The pedal opens and closes the hi-hat as well, which isn't a wrong hit.
    const isOnlyPedal = [...expectedPrefixes].every((prefix) =>
      ELEMENT_TO_KEYS.hatfoot.includes(prefix),
    );

    if (
      !isOnlyPedal &&
      (!this.isInSilentRegion(tick) ||
        this.hasScoreableNoteNear(tick, toleranceTicks)) &&
      !this.isGraceHit(tick, toleranceTicks, expectedPrefixes)
    ) {
      this.falseHitTicks.push(tick);
      this.passFalseHits += 1;
    }
  }

  handleInput({ controlId, value }: InputEvent): void {
    if (value === 0 || !this.enabled) {
      return;
    }

    const expectedPrefixes = new Set(
      Object.entries(this.mapping).flatMap(([element, controls]) =>
        controls?.includes(controlId)
          ? (ELEMENT_TO_KEYS[element] ?? []).filter(
              (prefix) => !isExtraPiece(prefix) || this.extras.has(prefix),
            )
          : [],
      ),
    );

    if (expectedPrefixes.size === 0) {
      return;
    }

    const { snare, snarerim } = this.mapping;
    // Without a pad for the rim, the snare will do for it.
    const canCrossStick =
      !snarerim?.length ||
      snarerim.includes(controlId) ||
      !snare?.includes(controlId);
    const plays = (key: string) =>
      expectedPrefixes.has(keyPrefix(key)) &&
      (canCrossStick || key !== CROSS_STICK_KEY);
    const tick = this.currentTick;
    const chart = this.chart;

    if (tick === undefined || chart === undefined) {
      return;
    }

    const currentTimeS = ticksToSeconds(tick, chart.resolution, chart.tempos);
    const toleranceTicks =
      secondsToTicks(
        currentTimeS + this.toleranceSeconds,
        chart.resolution,
        chart.tempos,
      ) - tick;
    let bestDist = Infinity;
    let bestNote: Note | undefined;
    let bestPos: NotePos | undefined;

    for (
      let i = this.firstNoteAtOrAfter(tick - toleranceTicks);
      i < this.noteIndex.length;
      i += 1
    ) {
      const entry = this.noteIndex[i];

      if (entry.tick > tick + toleranceTicks) {
        break;
      }

      const dist = Math.abs(entry.tick - tick);

      if (dist >= bestDist) {
        continue;
      }

      const hasMatchingKey = entry.note.notes.some(plays);

      if (hasMatchingKey) {
        bestDist = dist;
        bestNote = entry.note;
        bestPos = entry.pos;
      }
    }

    if (!bestNote || !bestPos) {
      this.maybeRecordFalseHit(tick, toleranceTicks, expectedPrefixes);

      return;
    }

    const hit = bestNote;
    const pos = bestPos;
    const accentPrefixes = new Set((hit.accents ?? []).map(keyPrefix));
    const ghostPrefixes = new Set((hit.ghosts ?? []).map(keyPrefix));
    const passesVelocity = (prefix: string) => {
      if (accentPrefixes.has(prefix)) {
        return value > ACCENT_VALUE_THRESHOLD;
      }

      if (ghostPrefixes.has(prefix)) {
        return value < GHOST_VALUE_THRESHOLD;
      }

      return true;
    };
    const matching = hit.notes.filter(plays).map(keyPrefix);
    const unhit = matching.filter((p) => !this.isHit(hit.tick, p));
    const newPrefixes = unhit.filter(passesVelocity);
    const isExtra = unhit.length === 0;

    // Another hit on the same note is a slip, unless it is part of a flam.
    if (!isExtra || hit.graceNotes?.length) {
      const prefixes = isExtra ? matching : unhit;

      this.strikeListeners.forEach((listener) =>
        listener(pos, {
          prefixes,
          value,
          counts: prefixes.every(passesVelocity),
          isExtra,
        }),
      );
    }

    if (newPrefixes.length === 0) {
      this.maybeRecordFalseHit(tick, toleranceTicks, expectedPrefixes);

      return;
    }

    newPrefixes.forEach((p) => this.recordHit(hit.tick, p));
    this.hitListeners.forEach((listener) => listener(pos, newPrefixes));
  }
}
