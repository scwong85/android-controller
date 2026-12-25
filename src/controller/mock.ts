import { Quaternion } from 'three';
import { config } from '../shared/config';
import { anglesToQuaternion } from '../shared/pose';
import type { MotionSample } from './flick';

/** Generated movement for testing without a phone. Says nothing about real sensors. */
export function startMockOrientation(onPose: (q: Quaternion) => void): void {
  setInterval(() => {
    const t = performance.now() / 1000;
    onPose(
      anglesToQuaternion({
        alpha: 40 * Math.sin(t * 0.7),
        beta: 45 + 30 * Math.sin(t * 1.1),
        gamma: 35 * Math.sin(t * 0.9),
      }),
    );
  }, 1000 / config.mock.frequencyHz);
}

/** Generated flicks, a 100 ms burst each. Returns a function that stops them. */
export function startMockMotion(onSample: (sample: MotionSample) => void): () => void {
  const timer = setInterval(() => {
    const time = performance.now();
    const flicking = time % config.mock.flickEveryMs < 100;
    onSample({ time, rotation: flicking ? 600 : 30, acceleration: flicking ? 20 : 1 });
  }, 1000 / config.mock.frequencyHz);
  return () => clearInterval(timer);
}
