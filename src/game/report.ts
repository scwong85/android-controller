import { config } from '../shared/config';
import type { MotionPeak } from '../shared/protocol';
import type { LinkReading } from './metrics';

/** Null means not measured. */
export interface Results {
  version: string;
  mock: boolean;
  link: LinkReading | null;
  route: string | null;
  /** Heading error after returning the phone to where it was recentered. */
  drift: { degrees: number; seconds: number } | null;
  /** From slow-motion film: frames between the phone moving and the monitor following. */
  delay: { frames: number; fps: number } | null;
  flicks: { prompts: number; detected: number; falseThrows: number; misses: MotionPeak[] } | null;
  steering: { gates: number; clean: number; hit: number; missed: number; sensitivity: number } | null;
  smoothingMs: number;
}

export function delayMs({ frames, fps }: { frames: number; fps: number }): number {
  return (frames * 1000) / fps;
}

type Row = [check: string, target: string, result: string, pass: string];

const NOT_MEASURED = 'Not measured';

function row(check: string, target: string, result: string | null, pass: boolean | string): Row {
  if (result === null) return [check, target, NOT_MEASURED, '–'];
  return [check, target, result, typeof pass === 'string' ? pass : pass ? 'Yes' : 'No'];
}

/** The measurements as Markdown. */
export function buildReport(r: Results): string {
  const { pass, flickTest, sensor, link: linkConfig } = config;
  const { link, drift, delay, flicks, steering } = r;
  const rate = link?.posesPerSecond ?? null;
  const median = link?.medianMs ?? null;
  const total = delay && delayMs(delay);

  const rows: Row[] = [
    row(
      'Sensor updates received',
      `about ${sensor.targetUpdatesPerSecond}+ per second`,
      rate === null ? null : `${rate.toFixed(0)} per second`,
      rate !== null && Math.round(rate) >= sensor.targetUpdatesPerSecond,
    ),
    row(
      'Network round trip',
      `median under ${linkConfig.targetRoundTripMs} ms`,
      median === null ? null : `${median.toFixed(1)} ms`,
      median !== null && median < linkConfig.targetRoundTripMs,
    ),
    row(
      'Total delay',
      `under about ${pass.totalDelayMs} ms`,
      delay && total !== null ? `${total.toFixed(0)} ms (${delay.frames} frames at ${delay.fps} fps)` : null,
      total !== null && total < pass.totalDelayMs,
    ),
    row(
      'Drift',
      `under ${pass.driftDeg} degrees in ${pass.driftSeconds / 60} minutes`,
      drift && `${Math.abs(drift.degrees).toFixed(1)} degrees after ${drift.seconds.toFixed(0)} s`,
      drift && drift.seconds < pass.driftSeconds
        ? 'Too short to judge'
        : drift !== null && Math.abs(drift.degrees) < pass.driftDeg,
    ),
    row(
      'Flicks',
      `${flickTest.minDetected} of ${flickTest.prompts} detected, at most ${flickTest.maxFalse} false`,
      flicks && `${flicks.detected} of ${flicks.prompts} detected, ${flicks.falseThrows} false`,
      flicks !== null &&
        flicks.detected >= flickTest.minDetected &&
        flicks.falseThrows <= flickTest.maxFalse,
    ),
  ];

  const ms = (value: number | null) => (value === null ? NOT_MEASURED : `${value.toFixed(1)} ms`);
  const lines = [
    '## Measurements',
    '',
    ...(r.mock ? ['**Mock controller: generated movement, not a real phone.**', ''] : []),
    '| Check | Target | Result | Pass |',
    '|---|---|---|---|',
    ...rows.map((cells) => `| ${cells.join(' | ')} |`),
    '',
    `- Round trip, 95th percentile: ${ms(link?.p95Ms ?? null)}`,
    `- Longest gap in the last 5 s: ${ms(link?.longestGapMs ?? null)}`,
    `- Lost packets: ${link ? `${link.lost} of ${link.expected}` : NOT_MEASURED}`,
    `- Route (PC / phone): ${r.route ?? NOT_MEASURED}`,
    `- Best steering run: ${
      steering
        ? `${steering.clean} of ${steering.gates} gates clean, ${steering.hit} cones hit, ` +
          `${steering.missed} missed, sensitivity ${steering.sensitivity.toFixed(1)}`
        : NOT_MEASURED
    }`,
    `- Smoothing: ${r.smoothingMs} ms`,
  ];
  if (flicks?.misses.length) {
    const misses = flicks.misses.map(
      (m) => `${m.rotation.toFixed(0)}°/s and ${m.acceleration.toFixed(0)} m/s²`,
    );
    lines.push(`- Strongest movement in missed flicks: ${misses.join('; ')}`);
  }
  lines.push(`- Version: ${r.version}`);
  return `${lines.join('\n')}\n`;
}
