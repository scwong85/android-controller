import { describe, expect, it } from 'vitest';
import { percentile } from '../src/shared/percentile';
import { SequenceTracker } from '../src/shared/sequence';

describe('SequenceTracker', () => {
  it('drops stale and repeated packets', () => {
    const s = new SequenceTracker();
    expect([5, 6, 8, 7, 8, 9].map((n) => s.accept(n))).toEqual([true, true, true, false, false, true]);
  });

  it('counts missing packets as lost, but not late ones', () => {
    const s = new SequenceTracker();
    [10, 11, 13, 12, 16].forEach((n) => s.accept(n));
    expect(s.expected).toBe(7);
    expect(s.lost).toBe(2);
  });

  it('ignores packets from before the first one seen', () => {
    const s = new SequenceTracker();
    [1, 0, 3].forEach((n) => s.accept(n));
    expect(s.lost).toBe(1);
  });
});

describe('percentile', () => {
  it('finds the median and interpolates', () => {
    expect(percentile([9, 1, 5], 0.5)).toBe(5);
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([0, 100], 0.95)).toBeCloseTo(95);
    expect(percentile([], 0.5)).toBeNull();
  });
});
