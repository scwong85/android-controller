import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SteeringRun } from '../src/game/steering-run';
import { config } from '../src/shared/config';
import { anglesToQuaternion, toYUp } from '../src/shared/pose';
import { SteeringInput, wheelAngle } from '../src/shared/steering';

/** Screen facing the user, leaning back, and turned clockwise as the user sees it. */
function hold(clockwise: number, leanBack = 0, heading = 0): Quaternion {
  const about = (x: number, y: number, z: number, deg: number) =>
    new Quaternion().setFromAxisAngle(new Vector3(x, y, z), (deg * Math.PI) / 180);
  const upright = toYUp(anglesToQuaternion({ alpha: 0, beta: 90, gamma: 0 }));
  return about(0, 1, 0, heading)
    .multiply(about(1, 0, 0, -leanBack))
    .multiply(about(0, 0, 1, -clockwise))
    .multiply(upright);
}

describe('wheelAngle', () => {
  it('grows clockwise, whatever the lean and heading', () => {
    expect(wheelAngle(hold(0))).toBeCloseTo(0, 5);
    expect(wheelAngle(hold(-90))).toBeCloseTo(-90, 5);
    expect(wheelAngle(hold(30, 40, 120))).toBeCloseTo(30, 5);
  });

  it('is unknown when the phone is nearly flat', () => {
    expect(wheelAngle(hold(30, 80))).toBeNull();
  });
});

describe('SteeringInput', () => {
  for (const neutral of [-90, 90, 175]) {
    it(`steers right for a clockwise turn from ${neutral} degrees`, () => {
      const s = new SteeringInput();
      expect(s.setNeutral(hold(neutral, 30))).toBe(true);
      s.update(hold(neutral + 20, 30));
      expect(s.angle).toBeCloseTo(20, 4);
      expect(s.value).toBeGreaterThan(0);
      s.update(hold(neutral - 20, 30));
      expect(s.value).toBeLessThan(0);
    });
  }

  it('has a dead zone, a limit and a sensitivity', () => {
    const s = new SteeringInput();
    s.setNeutral(hold(90));
    s.update(hold(90 + config.steering.deadZoneDeg - 0.1));
    expect(s.value).toBe(0);
    s.update(hold(90 + 80));
    expect(s.value).toBe(1);
    s.update(hold(90 + 20));
    const normal = s.value;
    s.sensitivity = 2;
    expect(s.value).toBeCloseTo(normal * 2, 6);
  });

  it('holds the last value when flat, and will not start flat', () => {
    const s = new SteeringInput();
    s.setNeutral(hold(90));
    s.update(hold(110));
    s.update(hold(60, 85));
    expect(s.reliable).toBe(false);
    expect(s.angle).toBeCloseTo(20, 4);
    expect(s.setNeutral(hold(60, 85))).toBe(false);
  });
});

describe('SteeringRun', () => {
  const drive = (run: SteeringRun, steer: () => number) => {
    for (let i = 0; i < 10000 && !run.done; i++) run.step(16, steer());
  };

  it('scores a straight drive through straight gates as clean', () => {
    const run = new SteeringRun(() => 0.5);
    drive(run, () => 0);
    expect(run.count('clean')).toBe(config.course.gates);
  });

  it('moves right for positive steering, and misses the gates', () => {
    const run = new SteeringRun(() => 0.5);
    drive(run, () => 1);
    expect(run.x).toBeGreaterThan(0);
    expect(run.count('missed')).toBe(config.course.gates);
  });

  it('counts a cone hit', () => {
    const run = new SteeringRun(() => 0.5);
    run.x = config.course.gateHalfWidth;
    drive(run, () => 0);
    expect(run.count('hit')).toBe(config.course.gates);
  });

  it('can be completed with the widest gate changes', () => {
    let i = 0;
    const run = new SteeringRun(() => (i++ % 2 ? 0 : 1));
    drive(run, () => {
      const gate = run.gates.find((g) => g.result === null)!;
      return Math.max(-1, Math.min(1, gate.x - run.x));
    });
    expect(run.count('clean')).toBe(config.course.gates);
  });
});
