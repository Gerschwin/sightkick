import { ReactNode, Ref, useEffect, useId, useMemo, useRef } from 'react';
import { Hand, Sticking } from '../../../chart-parser/sticking';
import { InputMapping } from '../../../types';
import { inputBus } from '../../input';
import { Engine } from '../../services/engine';
import {
  KIT_HEIGHT,
  KIT_WIDTH,
  KitPiece,
  PEDAL_ID,
  PIECE_BY_ID,
  pieceIdOf,
  piecesWithPads,
  RIM_ID,
  SECOND_CRASH_ID,
  strokesOnPieces,
} from './constants';
import { strokesByHand } from './hand-strokes';
import {
  hatOpenness,
  nextStrokeIndex,
  pedalPress,
  Point,
  stickPose,
  strikePoint,
} from './stick-pose';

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
const RING_MS = 280;
const SWAY_MS = 700;
const BEATER_TRAVEL = 22;
const HAT_LIFT = 9;
// In line with the middle of the kick drum.
const PEDAL = { x: PIECE_BY_ID.get('kick')!.x - 10, y: 292, beaterY: 278 };
/** What lights up for a pad without a piece of its own. */
const SHARED_PIECES: Record<string, string> = {
  [SECOND_CRASH_ID]: 'crash',
  [RIM_ID]: 'snare',
};
const HAT_PEDAL = { x: 83, y: 286, width: 19, height: 42, rx: 4 };

/** Shows where the stick landed. */
function ripple(el: SVGElement | null | undefined) {
  el?.animate(
    [
      { opacity: 0.9, transform: 'scale(0.3)' },
      { opacity: 0, transform: 'scale(1)' },
    ],
    { duration: RING_MS, easing: 'ease-out' },
  );
}

function sway(el: SVGElement | null | undefined) {
  el?.animate(
    [0, 4, -3, 2, -1, 0].map((degrees) => ({
      transform: `rotate(${degrees}deg)`,
    })),
    { duration: SWAY_MS, easing: 'ease-out' },
  );
}

function flash(el: SVGElement | null | undefined, from: number, ms: number) {
  el?.animate([{ opacity: from }, { opacity: 0 }], {
    duration: ms,
    easing: 'ease-out',
  });
}

const shade = (color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, var(--color-bg))`;
const isCymbal = ({ depth, body }: KitPiece) => !depth && !body;

function Stand({ piece }: { piece: KitPiece }) {
  return (
    <path
      d={piece.stand}
      fill="none"
      stroke={`var(--color-${piece.element})`}
      strokeOpacity={0.6}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** One drum or cymbal, with what lights it up lying on its surface. */
function Piece({
  piece,
  topRef,
  children,
}: {
  piece: KitPiece;
  /** The part of a hi-hat that the pedal moves. */
  topRef?: Ref<SVGGElement>;
  children: ReactNode;
}) {
  const gradientId = useId();
  const { element, x, y, rx, ry, depth = 0, body } = piece;
  const color = `var(--color-${element})`;
  const surface = (
    <ellipse
      cx={x}
      cy={y}
      rx={rx}
      ry={ry}
      fill={shade(color, 30)}
      stroke={color}
      strokeWidth={1.8}
    />
  );

  if (isCymbal(piece)) {
    return (
      <>
        {element === 'hihat' && (
          <ellipse
            cx={x}
            cy={y + 9}
            rx={rx}
            ry={ry}
            fill={shade(color, 18)}
            stroke={color}
            strokeOpacity={0.6}
          />
        )}
        <g ref={topRef}>
          {surface}
          {children}
          <path
            d={`M${x - rx * 0.86} ${y + ry * 0.1}Q${x - rx * 0.75} ${
              y - ry * 0.72
            } ${x - rx * 0.08} ${y - ry * 0.86}Z`}
            fill="none"
            stroke={color}
            strokeOpacity={0.45}
          />
          <ellipse
            cx={x}
            cy={y + 2}
            rx={rx * 0.3}
            ry={ry * 0.32}
            fill={shade(color, 45)}
          />
          <ellipse
            cx={x}
            cy={y - 1}
            rx={rx * 0.24}
            ry={ry * 0.26}
            fill={color}
          />
        </g>
      </>
    );
  }

  return (
    <>
      {body ? (
        <path
          d={`M${x - body.width / 2} ${y - body.height}h${body.width}l${
            rx - body.width / 2
          } ${body.height}h${-rx * 2}Z`}
          fill={shade(color, 42)}
        />
      ) : (
        <>
          <linearGradient id={gradientId}>
            <stop offset={0} stopColor={shade(color, 55)} />
            <stop offset={0.35} stopColor={shade(color, 42)} />
            <stop offset={1} stopColor={shade(color, 24)} />
          </linearGradient>
          <path
            d={`M${x - rx} ${y}v${depth}a${rx} ${ry} 0 0 0 ${
              rx * 2
            } 0v${-depth}`}
            fill={`url(#${gradientId})`}
          />
        </>
      )}
      {surface}
      {children}
    </>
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
  const swayRefs = useRef(new Map<string, SVGElement | null>());
  const ringRefs = useRef(new Map<string, SVGElement | null>());
  const stickRefs = useRef(new Map<Hand, SVGGElement | null>());
  const beaterRef = useRef<SVGGElement>(null);
  const topHatRef = useRef<SVGGElement>(null);
  const hatPedalRef = useRef<SVGRectElement>(null);
  const { isGuess, hatOpenings } = sticking;
  const pieces = useMemo(
    () =>
      piecesWithPads(
        mapping,
        new Set(sticking.strokes.map(({ element }) => element)),
      ),
    [mapping, sticking],
  );
  const has = (pieceId: string) => pieces.some(({ id }) => id === pieceId);
  const strokes = useMemo(
    () => strokesOnPieces(sticking.strokes, pieces, mapping),
    [sticking, pieces, mapping],
  );
  const byHand = useMemo(() => strokesByHand(strokes), [strokes]);
  const kicks = useMemo(
    () => strokes.filter(({ element }) => element === 'kick'),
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
        const { grip, tip, butt, presence } = stickPose(
          byHand[hand],
          hand,
          time,
        );
        const stick = stickRefs.current.get(hand);
        const place = (selector: string, from: Point, to: Point) =>
          stick?.querySelectorAll(selector).forEach((line) => {
            line.setAttribute('x1', from.x.toFixed(1));
            line.setAttribute('y1', from.y.toFixed(1));
            line.setAttribute('x2', to.x.toFixed(1));
            line.setAttribute('y2', to.y.toFixed(1));
          });

        place('[data-part=shaft]', butt, tip);
        place('[data-part=handle]', butt, grip);
        stick
          ?.querySelector('[data-part=hand]')
          ?.setAttribute(
            'transform',
            `translate(${grip.x.toFixed(1)} ${grip.y.toFixed(1)})`,
          );
        stick?.setAttribute('opacity', (0.55 + 0.45 * presence).toFixed(2));
      });
      beaterRef.current?.setAttribute(
        'transform',
        `translate(0 ${(-BEATER_TRAVEL * pedalPress(kicks, time)).toFixed(1)})`,
      );

      if (hatOpenings) {
        const openness = hatOpenness(hatOpenings, time);

        topHatRef.current?.setAttribute(
          'transform',
          `translate(0 ${(-HAT_LIFT * openness).toFixed(1)})`,
        );
        hatPedalRef.current?.setAttribute('opacity', (1 - openness).toFixed(2));
      }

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
          .forEach((stroke) => {
            const id = pieceIdOf(stroke);

            flash(
              noteRefs.current.get(stroke.isCrossStick ? RIM_ID : id),
              stroke.isGhost ? 0.45 : 1,
              stroke.isAccent ? NOTE_FLASH_MS * 1.6 : NOTE_FLASH_MS,
            );
            sway(swayRefs.current.get(id));

            if (stroke.hand) {
              ripple(ringRefs.current.get(`${id}-${stroke.hand}`));
            }
          });
      }

      shown = time;
    };

    draw();

    return engine?.timeStore.subscribe(draw);
  }, [engine, strokes, byHand, kicks, hatOpenings, delaySeconds]);

  useEffect(() => {
    return inputBus.subscribe(({ controlId, value }) => {
      if (value === 0) {
        return;
      }

      Object.entries(mapping).forEach(([element, controls]) => {
        if (controls?.includes(controlId)) {
          // A second crash that isn't shown is the only one there is.
          flash(
            hitRefs.current.get(element) ??
              hitRefs.current.get(SHARED_PIECES[element]),
            1,
            HIT_FLASH_MS,
          );
        }
      });
    });
  }, [mapping]);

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
        {pieces.filter(isCymbal).map((piece) => (
          <Stand key={piece.id} piece={piece} />
        ))}
        {has('hihat') && (
          <rect
            {...HAT_PEDAL}
            fill={shade('var(--color-hihat)', 25)}
            stroke="var(--color-hihat)"
            strokeWidth={2}
          />
        )}
        {has('hihat') && hatOpenings && (
          // Lit while the foot is down.
          <rect
            ref={hatPedalRef}
            data-testid="hat-pedal-down"
            {...HAT_PEDAL}
            fill={shade('var(--color-hihat)', 70)}
          />
        )}
        {has('hihat') && (
          <>
            <rect
              ref={(el) => {
                noteRefs.current.set(PEDAL_ID, el);
              }}
              data-testid="kit-note-hatfoot"
              {...HAT_PEDAL}
              fill="var(--color-hihat)"
              opacity={0}
            />
            <rect
              ref={(el) => {
                hitRefs.current.set(PEDAL_ID, el);
              }}
              data-testid="kit-hit-hatfoot"
              {...HAT_PEDAL}
              fill="none"
              stroke="white"
              strokeWidth={4}
              opacity={0}
            />
          </>
        )}
        {pieces.map((piece) => (
          <g key={piece.id} data-piece={piece.id}>
            {piece.stand && !isCymbal(piece) && <Stand piece={piece} />}
            <g transform={`rotate(${piece.tilt ?? 0} ${piece.x} ${piece.y})`}>
              <g
                ref={(el) => {
                  swayRefs.current.set(piece.id, isCymbal(piece) ? el : null);
                }}
                style={{ transformOrigin: `${piece.x}px ${piece.y}px` }}
              >
                <Piece
                  piece={piece}
                  topRef={piece.id === 'hihat' ? topHatRef : undefined}
                >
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
                </Piece>
                {piece.id === 'snare' && (
                  <ellipse
                    ref={(el) => {
                      noteRefs.current.set(RIM_ID, el);
                    }}
                    data-testid="kit-note-snarerim"
                    cx={piece.x}
                    cy={piece.y}
                    rx={piece.rx}
                    ry={piece.ry}
                    fill="none"
                    stroke="var(--color-snare)"
                    strokeWidth={9}
                    opacity={0}
                  />
                )}
                <ellipse
                  ref={(el) => {
                    hitRefs.current.set(piece.id, el);
                  }}
                  data-testid={`kit-hit-${piece.id}`}
                  cx={piece.x}
                  cy={piece.y}
                  rx={piece.rx + 4}
                  ry={piece.ry + 4}
                  fill="none"
                  stroke="white"
                  strokeWidth={4}
                  opacity={0}
                />
              </g>
            </g>
            <text
              x={piece.labelX ?? piece.x}
              y={piece.labelY}
              textAnchor="middle"
              fontSize={11}
              fill="var(--color-text-body)"
            >
              {piece.label}
            </text>
          </g>
        ))}
        {has('kick') && (
          <g stroke="var(--color-kick)" strokeWidth={2.5}>
            <g ref={beaterRef} data-testid="kick-beater">
              <path
                d={`M${PEDAL.x + 10} ${PEDAL.beaterY + 8}v${BEATER_TRAVEL + 8}`}
              />
              <circle
                cx={PEDAL.x + 10}
                cy={PEDAL.beaterY}
                r={8}
                fill={shade('var(--color-kick)', 50)}
              />
            </g>
            <rect
              x={PEDAL.x}
              y={PEDAL.y}
              width={20}
              height={38}
              rx={4}
              strokeWidth={2}
              fill={shade('var(--color-kick)', 30)}
            />
          </g>
        )}
        {pieces.flatMap(({ id }) =>
          HANDS.map((hand) => {
            const { x, y } = strikePoint(id, hand);

            return (
              <ellipse
                key={`${id}-${hand}`}
                ref={(el) => {
                  ringRefs.current.set(`${id}-${hand}`, el);
                }}
                cx={x}
                cy={y}
                rx={18}
                ry={13.5}
                fill="none"
                stroke="white"
                strokeWidth={2}
                opacity={0}
                style={{ transformOrigin: `${x}px ${y}px` }}
              />
            );
          }),
        )}
        {HANDS.map((hand) => (
          <g
            key={hand}
            ref={(el) => {
              stickRefs.current.set(hand, el);
            }}
            data-testid={`stick-${hand}`}
            strokeLinecap="round"
          >
            <line
              data-part="shaft"
              stroke="black"
              strokeOpacity={0.45}
              strokeWidth={9}
            />
            <line data-part="shaft" stroke="#e2bd84" strokeWidth={5.5} />
            <line data-part="handle" stroke="#e2bd84" strokeWidth={7.5} />
            <g data-part="hand">
              <circle r={11} fill="var(--color-text)" />
              <text
                y={4.2}
                textAnchor="middle"
                fontSize={12}
                fontWeight="bold"
                fill="var(--color-ink)"
              >
                {hand === 'left' ? 'L' : 'R'}
              </text>
            </g>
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
