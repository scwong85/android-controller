import { describe, expect, it } from 'vitest';
import { RateMeter } from '../src/shared/rate-meter';

function feed(meter: RateMeter, from: number, to: number, step: number): void {
  for (let t = from; t <= to; t += step) meter.add(t);
}

describe('RateMeter', () => {
  it('has no numbers before the first update', () => {
    const meter = new RateMeter(2000, 5000);
    expect(meter.perSecond(100)).toBeNull();
    expect(meter.longestGapMs(100)).toBeNull();
  });

  it('measures a steady rate', () => {
    const meter = new RateMeter(2000, 5000);
    feed(meter, 0, 6000, 20);
    expect(meter.perSecond(6000)).toBeCloseTo(50, 5);
    expect(meter.longestGapMs(6000)).toBe(20);
  });

  it('is not skewed before the window has filled', () => {
    const meter = new RateMeter(2000, 5000);
    feed(meter, 0, 1500, 20);
    expect(meter.perSecond(1500)).toBeCloseTo(50, 0);
  });

  it('reports a pause, then forgets it after the gap window', () => {
    const meter = new RateMeter(2000, 5000);
    feed(meter, 0, 1000, 20);
    feed(meter, 1300, 9000, 20);
    const early = new RateMeter(2000, 5000);
    feed(early, 0, 1000, 20);
    feed(early, 1300, 5000, 20);
    expect(early.longestGapMs(5000)).toBe(300);
    expect(meter.longestGapMs(9000)).toBe(20);
  });

  it('counts a gap that is still open, and the rate falls to zero', () => {
    const meter = new RateMeter(2000, 5000);
    feed(meter, 0, 1000, 20);
    expect(meter.longestGapMs(9000)).toBe(8000);
    expect(meter.perSecond(9000)).toBe(0);
  });

  it('starts afresh after a reset', () => {
    const meter = new RateMeter(2000, 5000);
    meter.add(0);
    meter.reset();
    feed(meter, 60000, 62000, 20);
    expect(meter.longestGapMs(62000)).toBe(20);
  });
});
