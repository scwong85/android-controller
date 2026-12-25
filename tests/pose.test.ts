import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  anglesToQuaternion,
  headingOf,
  quaternionToAngles,
  removeHeading,
  smoothingFactor,
  toYUp,
} from '../src/shared/pose';

/** Where a device axis points in the world: X east, Y north, Z up. */
function world(q: Quaternion, x: number, y: number, z: number): number[] {
  return new Vector3(x, y, z).applyQuaternion(q).toArray();
}

function expectVector(actual: number[], expected: number[]): void {
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 6));
}

describe('anglesToQuaternion', () => {
  it('flat: the screen faces up and the top edge points north', () => {
    const q = anglesToQuaternion({ alpha: 0, beta: 0, gamma: 0 });
    expectVector(world(q, 0, 0, 1), [0, 0, 1]);
    expectVector(world(q, 0, 1, 0), [0, 1, 0]);
  });

  it('upright: the top edge points up and the screen faces the user', () => {
    const q = anglesToQuaternion({ alpha: 0, beta: 90, gamma: 0 });
    expectVector(world(q, 0, 1, 0), [0, 0, 1]);
    expectVector(world(q, 0, 0, 1), [0, -1, 0]);
  });

  it('turned 90 degrees left while flat: the top edge points west', () => {
    const q = anglesToQuaternion({ alpha: 90, beta: 0, gamma: 0 });
    expectVector(world(q, 0, 1, 0), [-1, 0, 0]);
    expectVector(world(q, 0, 0, 1), [0, 0, 1]);
  });

  it('upright and turned 90 degrees left: the screen faces east', () => {
    const q = anglesToQuaternion({ alpha: 90, beta: 90, gamma: 0 });
    expectVector(world(q, 0, 1, 0), [0, 0, 1]);
    expectVector(world(q, 0, 0, 1), [1, 0, 0]);
  });

  it('tilted right: the right edge points down', () => {
    const q = anglesToQuaternion({ alpha: 0, beta: 0, gamma: 90 });
    expectVector(world(q, 1, 0, 0), [0, 0, -1]);
  });
});

describe('quaternionToAngles', () => {
  it('reverses the conversion away from upright', () => {
    const angles = quaternionToAngles(anglesToQuaternion({ alpha: 30, beta: 40, gamma: -20 }));
    expect(angles.alpha).toBeCloseTo(30, 6);
    expect(angles.beta).toBeCloseTo(40, 6);
    expect(angles.gamma).toBeCloseTo(-20, 6);
  });
});

/** three.js world: X right, Y up, and -Z forward, towards the monitor. */
describe('Y-up conversion and heading', () => {
  const yUp = (alpha: number, beta: number, gamma: number) =>
    toYUp(anglesToQuaternion({ alpha, beta, gamma }));
  const recentered = (q: Quaternion) => removeHeading(q, headingOf(q)!);

  it('flat: the screen faces up and the top edge points forward', () => {
    expectVector(world(yUp(0, 0, 0), 0, 0, 1), [0, 1, 0]);
    expectVector(world(yUp(0, 0, 0), 0, 1, 0), [0, 0, -1]);
  });

  it('upright: the top edge points up and the screen faces the user', () => {
    expectVector(world(yUp(0, 90, 0), 0, 1, 0), [0, 1, 0]);
    expectVector(world(yUp(0, 90, 0), 0, 0, 1), [0, 0, 1]);
  });

  it('turned 90 degrees left: the top edge points left', () => {
    expectVector(world(yUp(90, 0, 0), 0, 1, 0), [-1, 0, 0]);
    expect(headingOf(yUp(90, 0, 0))).toBeCloseTo(Math.PI / 2, 6);
  });

  it('recentering gives the unturned pose, whether flat, upright or between', () => {
    for (const beta of [0, 45, 90]) {
      for (const alpha of [-120, 90, 200]) {
        const q = recentered(yUp(alpha, beta, 0));
        expect(q.angleTo(yUp(0, beta, 0))).toBeCloseTo(0, 5);
      }
    }
  });

  it('recentering leaves tilt true to gravity', () => {
    const before = yUp(70, 30, 25);
    const after = recentered(before);
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      expect(world(after, x, y, z)[1]).toBeCloseTo(world(before, x, y, z)[1], 6);
    }
    expect(headingOf(after)).toBeCloseTo(0, 6);
  });

  it('has no heading when the direction is vertical', () => {
    expect(headingOf(yUp(0, -45, 0))).toBeNull();
  });
});

describe('smoothingFactor', () => {
  it('applies the pose directly at 0', () => {
    expect(smoothingFactor(16, 0)).toBe(1);
  });

  it('gives the same result for one long frame or two short ones', () => {
    const left = (dt: number) => 1 - smoothingFactor(dt, 50);
    expect(left(16) * left(16)).toBeCloseTo(left(32), 10);
  });
});
