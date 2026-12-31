import { useEffect, useMemo, useRef } from 'react';
import { minBy } from 'es-toolkit';
import { Hand, Sticking } from '../../../chart-parser/sticking';
import { InputMapping } from '../../../types';
import { inputBus } from '../../input';
import { Engine } from '../../services/engine';
import {
  crashIdOfPad,
  HAND_HOME,
  KIT_HEIGHT,
  KIT_PIECES,
  KIT_WIDTH,
  KitPiece,
  pieceIdOf,
  SECOND_CRASH_ID,
} from './constants';
import { nextStrokeIndex, stickPose } from './stick-pose';

interface DrumKitProps {
  engine: Engine | undefined;
  sticking: Sticking;
  delaySeconds: number;
  mapping: InputMapping;
}

const HANDS: Hand[] = ['left', 'right'];
// A bigger step than this is a seek or a loop, not playing.
const MAX_STEP_SECONDS = 0.25;
const NOTE_FLASH_MS = 280;
const HIT_FLASH_MS = 220;

function flash(el: SVGElement | null | undefined, from: number, ms: number) {
  el?.animate([{ opacity: from }, { opacity: 0 }], {
    duration: ms,
    easing: 'ease-out',
  });
}

function Piece({ piece }: { piece: KitPiece }) {
  const { element, x, y, rx, ry, depth = 0 } = piece;
  const color = `var(--color-${element})`;
  const isCymbal = !depth && element !== 'kick';

  return (
    <g>
      {depth > 0 && (
        <path
          d={`M${x - rx} ${y}v${depth}a${rx} ${ry} 0 0 0 ${rx * 2} 0v${-depth}`}
          fill="var(--color-ink)"
          stroke={color}
          strokeOpacity={0.5}
        />
      )}
      <ellipse
        cx={x}
        cy={y}
        rx={rx}
        ry={ry}
        fill={isCymbal ? color : 'var(--color-paper)'}
        fillOpacity={isCymbal ? 0.3 : 0.16}
        stroke={color}
        strokeWidth={2.5}
      />
      {isCymbal && (
        <ellipse
          cx={x}
          cy={y - 2}
          rx={rx * 0.2}
          ry={ry * 0.3}
          fill={color}
          fillOpacity={0.6}
        />
      )}
    </g>
  );
}

/** A kit that plays along with the chart, and rings the drums you hit. */
export function DrumKit({
  engine,
  sticking,
  delaySeconds,
  mapping,
}: DrumKitProps) {
  const noteRefs = useRef(new Map<string, SVGElement | null>());
  const hitRefs = useRef(new Map<string, SVGElement | null>());
  const stickRefs = useRef(new Map<Hand, SVGGElement | null>());
  const { strokes, isGuess, hasTwoCrashes } = sticking;
  const pieces = KIT_PIECES.filter(
    ({ id }) => hasTwoCrashes || id !== SECOND_CRASH_ID,
  );
  const byHand = useMemo(
    () => ({
      left: strokes.filter(({ hand }) => hand === 'left'),
      right: strokes.filter(({ hand }) => hand === 'right'),
    }),
    [strokes],
  );

  useEffect(() => {
    let shown: number | undefined;
    const draw = () => {
      const time =
        (engine?.timeStore.get() ?? 0) -
        delaySeconds +
        (engine?.displayLead ?? 0);

      HANDS.forEach((hand) => {
        const { tip, butt } = stickPose(byHand[hand], hand, time);
        const stick = stickRefs.current.get(hand);

        stick?.querySelectorAll('line').forEach((line) => {
          line.setAttribute('x1', tip.x.toFixed(1));
          line.setAttribute('y1', tip.y.toFixed(1));
          line.setAttribute('x2', butt.x.toFixed(1));
          line.setAttribute('y2', butt.y.toFixed(1));
        });
        stick
          ?.querySelector('text')
          ?.setAttribute(
            'transform',
            `translate(${butt.x.toFixed(1)} ${butt.y.toFixed(1)})`,
          );
      });

      if (
        shown !== undefined &&
        time > shown &&
        time - shown < MAX_STEP_SECONDS
      ) {
        strokes
          .slice(
            nextStrokeIndex(strokes, shown),
            nextStrokeIndex(strokes, time),
          )
          .forEach((stroke) =>
            flash(
              noteRefs.current.get(pieceIdOf(stroke)),
              stroke.isGhost ? 0.45 : 1,
              stroke.isAccent ? NOTE_FLASH_MS * 1.6 : NOTE_FLASH_MS,
            ),
          );
      }

      shown = time;
    };

    draw();

    return engine?.timeStore.subscribe(draw);
  }, [engine, strokes, byHand, delaySeconds]);

  useEffect(() => {
    const pieceHit = (element: string) => {
      if (element !== 'crash' && element !== SECOND_CRASH_ID) {
        return element;
      }

      const time = (engine?.timeStore.get() ?? 0) - delaySeconds;
      const nearest = minBy(
        strokes.filter((stroke) => stroke.element === 'crash'),
        (stroke) => Math.abs(stroke.time - time),
      );

      // With every crash pad on one name, go by which was called for.
      return (
        crashIdOfPad(element, mapping, hasTwoCrashes) ??
        (nearest ? pieceIdOf(nearest) : 'crash')
      );
    };

    return inputBus.subscribe(({ controlId, value }) => {
      if (value === 0) {
        return;
      }

      Object.entries(mapping).forEach(([element, controls]) => {
        if (controls?.includes(controlId)) {
          flash(hitRefs.current.get(pieceHit(element)), 1, HIT_FLASH_MS);
        }
      });
    });
  }, [mapping, engine, strokes, hasTwoCrashes, delaySeconds]);

  return (
    <div
      data-testid="drum-kit"
      className="shrink-0 flex flex-col items-center font-ui"
    >
      <svg
        viewBox={`0 0 ${KIT_WIDTH} ${KIT_HEIGHT}`}
        width={KIT_WIDTH}
        height={KIT_HEIGHT}
        role="img"
        aria-label="Drum kit playing along"
      >
        {pieces.map((piece) => (
          <g key={piece.id} data-piece={piece.id}>
            <Piece piece={piece} />
            <ellipse
              ref={(el) => {
                noteRefs.current.set(piece.id, el);
              }}
              data-testid={`kit-note-${piece.id}`}
              cx={piece.x}
              cy={piece.y}
              rx={piece.rx}
              ry={piece.ry}
              fill={`var(--color-${piece.element})`}
              opacity={0}
            />
            <ellipse
              ref={(el) => {
                hitRefs.current.set(piece.id, el);
              }}
              data-testid={`kit-hit-${piece.id}`}
              cx={piece.x}
              cy={piece.y}
              rx={piece.rx + 5}
              ry={piece.ry + 5}
              fill="none"
              stroke="white"
              strokeWidth={4}
              opacity={0}
            />
            <text
              x={piece.x}
              y={piece.labelY}
              textAnchor="middle"
              fontSize={11}
              fill="var(--color-text-muted)"
            >
              {piece.label}
            </text>
          </g>
        ))}
        {HANDS.map((hand) => (
          <g
            key={hand}
            ref={(el) => {
              stickRefs.current.set(hand, el);
            }}
            data-testid={`stick-${hand}`}
          >
            <line stroke="#1c1a14" strokeWidth={8} strokeLinecap="round" />
            <line stroke="#e2bd84" strokeWidth={5} strokeLinecap="round" />
            <text
              transform={`translate(${HAND_HOME[hand].x} ${HAND_HOME[hand].y})`}
              textAnchor="middle"
              dy={-14}
              fontSize={15}
              fontWeight="bold"
              fill="white"
              stroke="#1c1a14"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {hand === 'left' ? 'L' : 'R'}
            </text>
          </g>
        ))}
      </svg>
      {isGuess && (
        <div className="text-xs text-text-faint">
          Suggested hands: this chart doesn&apos;t say which is used
        </div>
      )}
    </div>
  );
}
