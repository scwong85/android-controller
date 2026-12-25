import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { anglesToQuaternion, quaternionToAngles } from '../src/shared/pose';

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
