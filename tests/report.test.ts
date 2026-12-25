import { describe, expect, it } from 'vitest';
import { buildReport, type Results } from '../src/game/report';

const empty: Results = {
  version: 'abc1234',
  mock: false,
  link: null,
  route: null,
  drift: null,
  delay: null,
  flicks: null,
  steering: null,
  smoothingMs: 30,
};

const lineFor = (r: Partial<Results>, start: string) =>
  buildReport({ ...empty, ...r }).split('\n').find((l) => l.startsWith(`| ${start}`));

describe('buildReport', () => {
  it('never passes a check that was not measured', () => {
    const report = buildReport(empty);
    expect(report.match(/\| Not measured \| – \|/g)).toHaveLength(5);
    expect(report).not.toMatch(/\| (Yes|No) \|/);
  });

  it('judges each check against its target', () => {
    const link = { medianMs: 7, p95Ms: 18, posesPerSecond: 59, longestGapMs: 48, lost: 0, expected: 100 };
    expect(lineFor({ link }, 'Sensor')).toContain('| 59 per second | Yes |');
    expect(lineFor({ link }, 'Network')).toContain('| 7.0 ms | Yes |');
    expect(lineFor({ link: { ...link, medianMs: 45 } }, 'Network')).toContain('| No |');
    expect(lineFor({ delay: { frames: 18, fps: 240 } }, 'Total')).toContain('75 ms (18 frames at 240 fps) | Yes |');
    expect(lineFor({ delay: { frames: 30, fps: 240 } }, 'Total')).toContain('| No |');
    const flicks = { prompts: 20, detected: 18, falseThrows: 2, misses: [] };
    expect(lineFor({ flicks }, 'Flicks')).toContain('| Yes |');
    expect(lineFor({ flicks: { ...flicks, falseThrows: 3 } }, 'Flicks')).toContain('| No |');
  });

  it('judges drift in either direction, but only after two minutes', () => {
    expect(lineFor({ drift: { degrees: -4, seconds: 125 } }, 'Drift')).toContain('4.0 degrees after 125 s | Yes |');
    expect(lineFor({ drift: { degrees: -14, seconds: 125 } }, 'Drift')).toContain('| No |');
    expect(lineFor({ drift: { degrees: 1, seconds: 30 } }, 'Drift')).toContain('| Too short to judge |');
  });

  it('labels mock data', () => {
    expect(buildReport({ ...empty, mock: true })).toContain('Mock controller');
  });
});
