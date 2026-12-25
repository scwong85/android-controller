import { CylinderGeometry, Group, Mesh, Vector3 } from 'three';
import { box, material, View } from './stage';

const FLIGHT_MS = 600;
const START = new Vector3(0, 0.4, 3);
const TARGET = new Vector3(0, 1.6, -7);

/** Each throw sends a parcel to the target. There is no aiming. */
export class TossView extends View {
  private readonly parcels: { mesh: Mesh; age: number }[] = [];
  private readonly target = new Group();
  private bump = 0;

  constructor() {
    super();
    this.addGrid(-0.5);
    ['#eef1f4', '#ff5b4f', '#eef1f4', '#ff5b4f'].forEach((color, i) => {
      const ring = new Mesh(new CylinderGeometry(1.6 - i * 0.4, 1.6 - i * 0.4, 0.1, 40), material(color));
      ring.rotation.x = Math.PI / 2;
      ring.position.z = i * 0.04;
      this.target.add(ring);
    });
    this.target.position.copy(TARGET);
    this.scene.add(this.target);
    this.camera.position.set(0, 2.4, 8);
    this.camera.lookAt(0, 1, -4);
  }

  throwParcel(): void {
    const mesh = box([0.6, 0.6, 0.6], START.toArray(), '#ffd166');
    this.scene.add(mesh);
    this.parcels.push({ mesh, age: 0 });
  }

  update(dtMs: number): void {
    for (const parcel of [...this.parcels]) {
      parcel.age += dtMs;
      const t = Math.min(1, parcel.age / FLIGHT_MS);
      parcel.mesh.position.lerpVectors(START, TARGET, t);
      parcel.mesh.position.y += Math.sin(t * Math.PI) * 1.8;
      parcel.mesh.rotation.set(t * 7, t * 4, 0);
      if (t < 1) continue;
      this.bump = 1;
      this.scene.remove(parcel.mesh);
      parcel.mesh.geometry.dispose();
      this.parcels.splice(this.parcels.indexOf(parcel), 1);
    }
    this.bump *= Math.exp(-dtMs / 120);
    this.target.scale.setScalar(1 + this.bump * 0.25);
  }
}
