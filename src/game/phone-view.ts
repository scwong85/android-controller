import { Group, type Quaternion } from 'three';
import { box, View } from './stage';

/** Same axes as the device: X right, Y towards the top edge, Z out of the screen. */
function buildPhone(): Group {
  const phone = new Group();
  phone.add(
    box([1.5, 3.2, 0.18], [0, 0, 0], '#5d6875'),
    box([1.36, 3.0, 0.02], [0, 0, 0.1], '#2f7fd6'), // screen
    box([1.36, 0.35, 0.03], [0, 1.32, 0.11], '#ffd166'), // top of the screen
    box([0.12, 0.7, 0.12], [0.77, 0.5, 0], '#ff6b5e'), // right edge
    box([0.45, 0.45, 0.08], [0.4, 1.2, -0.12], '#14181d'), // camera, on the back
  );
  return phone;
}

/** The phone model, following the real phone. */
export class PhoneView extends View {
  private readonly phone = buildPhone();

  constructor() {
    super();
    this.addGrid(-2.2);
    this.scene.add(this.phone);
    // Behind and above, as the user sees the phone. The monitor is towards -Z.
    this.camera.position.set(0, 4.5, 7);
    this.camera.lookAt(0, 0, 0);
  }

  update(orientation: Quaternion): void {
    this.phone.quaternion.copy(orientation);
  }
}
