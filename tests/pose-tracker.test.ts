import type { Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { PoseTracker } from '../src/game/pose-tracker';
import { anglesToQuaternion, toYUp } from '../src/shared/pose';

const flat = (alpha: number) => anglesToQuaternion({ alpha, beta: 0, gamma: 0 });
const push = (t: PoseTracker, q: Quaternion) => t.push([q.x, q.y, q.z, q.w]);
const degreesFrom = (q: Quaternion, alpha: number) =>
  (q.angleTo(toYUp(flat(alpha))) * 180) / Math.PI;

describe('PoseTracker', () => {
  it('uses the first pose as forward, then follows turns', () => {
    const t = new PoseTracker();
    t.tauMs = 0;
    push(t, flat(130));
    expect(degreesFrom(t.update(16), 0)).toBeCloseTo(0, 3);
    push(t, flat(160));
    expect(degreesFrom(t.update(16), 30)).toBeCloseTo(0, 3);
    t.recenter();
    expect(degreesFrom(t.update(16), 0)).toBeCloseTo(0, 3);
  });

  it('smooths towards the latest pose, but recenters at once', () => {
    const t = new PoseTracker();
    t.tauMs = 100;
    push(t, flat(0));
    t.update(16);
    push(t, flat(40));
    expect(degreesFrom(t.update(100), 0)).toBeCloseTo(40 * (1 - Math.exp(-1)), 2);
    t.recenter();
    expect(degreesFrom(t.update(1), 0)).toBeCloseTo(0, 3);
  });

  it('reports how far the phone has turned since recentering', () => {
    const t = new PoseTracker();
    expect(t.headingOffset).toBeNull();
    push(t, flat(100));
    expect(t.headingOffset).toBeCloseTo(0, 4);
    push(t, flat(92));
    expect(t.headingOffset).toBeCloseTo(-8, 4);
  });

  it('does nothing harmful before the first pose', () => {
    const t = new PoseTracker();
    t.recenter();
    expect(t.update(16).length()).toBe(1);
  });
});
