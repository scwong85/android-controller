import { Quaternion } from 'three';
import { config } from '../shared/config';
import { anglesToQuaternion } from '../shared/pose';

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
