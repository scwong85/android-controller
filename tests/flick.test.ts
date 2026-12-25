import { describe, expect, it } from 'vitest';
import { FlickDetector } from '../src/controller/flick';
import { FlickTest } from '../src/game/flick-test';
import { config } from '../src/shared/config';

/** Counts detections over [duration ms, rotation, acceleration] stretches at 60 Hz. */
function detect(...stretches: [number, number, number][]): number {
  const detector = new FlickDetector();
  let time = 0;
  let count = 0;
  for (const [duration, rotation, acceleration] of stretches) {
    for (const end = time + duration; time < end; time += 1000 / 60) {
      if (detector.push({ time, rotation, acceleration })) count++;
    }
  }
  return count;
}

describe('FlickDetector', () => {
  it('detects one flick once', () => {
    expect(detect([500, 20, 1], [150, 700, 25], [500, 20, 1])).toBe(1);
  });

  it('can use easier thresholds', () => {
    const sample = { time: 1000, rotation: 300, acceleration: 8 };
    expect(new FlickDetector().push(sample)).toBe(false);
    expect(new FlickDetector({ rotation: 260, acceleration: 7 }).push(sample)).toBe(true);
  });

  it('needs both rotation and acceleration', () => {
    expect(detect([500, 700, 5])).toBe(0);
    expect(detect([500, 100, 25])).toBe(0);
  });

  it('allows the two peaks to be slightly apart, but not far', () => {
    expect(detect([60, 100, 25], [60, 100, 5], [60, 700, 5])).toBe(1);
    expect(detect([60, 100, 25], [200, 100, 5], [60, 700, 5])).toBe(0);
  });

  it('ignores the follow-through, then detects the next flick', () => {
    expect(detect([100, 700, 25], [100, 50, 5], [100, 700, 25], [600, 20, 1])).toBe(1);
    expect(detect([100, 700, 25], [500, 20, 1], [100, 700, 25])).toBe(2);
  });
});

describe('FlickTest', () => {
  const { startDelayMs, minGapMs, promptMs, prompts } = config.flickTest;

  it('counts detected, missed and false flicks', () => {
    const t = new FlickTest(0, () => 0);
    let now = 0;
    t.flick(now); // before the first prompt
    now += startDelayMs;
    t.update(now);
    expect(t.phase).toBe('prompt');
    t.motion({ rotation: 300, acceleration: 9 });
    t.motion({ rotation: 200, acceleration: 11 });
    now += promptMs;
    t.update(now);
    expect(t.misses).toEqual([{ rotation: 300, acceleration: 11 }]);

    for (let i = 1; i < prompts; i++) {
      now += minGapMs;
      t.update(now);
      t.flick(now + 300);
      now += 300;
    }
    expect(t.phase).toBe('done');
    t.flick(now); // after the end, not counted
    expect([t.prompts, t.detected, t.falseThrows]).toEqual([prompts, prompts - 1, 1]);
    expect(t.passed).toBe(true);
  });

  it('fails with too many false throws', () => {
    const t = new FlickTest(0, () => 0);
    for (let i = 0; i <= config.flickTest.maxFalse; i++) t.flick(0);
    t.detected = prompts;
    expect(t.passed).toBe(false);
  });
});
