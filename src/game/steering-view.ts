import { ConeGeometry, Group, Mesh } from 'three';
import { config } from '../shared/config';
import { box, material, View } from './stage';
import type { GateResult, SteeringRun } from './steering-run';

const CONE = material('#ff8a3d');
const RESULT = { clean: material('#7fe0a0'), hit: material('#ff5b4f'), missed: material('#7a8591') };
const coneGeometry = new ConeGeometry(0.35, 1.1, 16);

/** The scooter stays near the origin, and the road moves past it. */
export class SteeringView extends View {
  private readonly road = new Group();
  private readonly cones = new Group();
  private readonly scooter = new Group();
  private readonly bars = new Group();
  private run: SteeringRun | null = null;
  private coneRows: { row: Group; shown: GateResult | null }[] = [];

  constructor() {
    super();
    const width = config.course.roadHalfWidth * 2 + 2;
    this.scene.add(box([width, 0.1, 160], [0, -0.05, -60], '#2b343e'), this.road, this.scooter);
    this.road.add(this.cones);
    for (let i = 0; i < 40; i++) this.road.add(box([0.15, 0.02, 1.6], [0, 0.01, -i * 4], '#5d6875'));

    this.bars.position.set(0, 1.15, -0.55);
    this.bars.add(box([1, 0.08, 0.08], [0, 0, 0], '#eef1f4'));
    this.scooter.add(
      box([0.45, 0.12, 1.3], [0, 0.3, 0], '#2f7fd6'), // deck
      box([0.1, 1, 0.1], [0, 0.75, -0.55], '#9aa6b2'), // steering column
      box([0.5, 0.5, 0.5], [0, 0.65, 0.35], '#ffd166'), // parcel
      box([0.14, 0.45, 0.45], [0, 0.22, -0.75], '#14181d'), // wheels
      box([0.14, 0.45, 0.45], [0, 0.22, 0.75], '#14181d'),
      this.bars,
    );
    this.camera.fov = 55;
    this.camera.position.set(0, 4, 7.5);
  }

  start(run: SteeringRun): void {
    this.run = run;
    this.cones.clear();
    this.coneRows = run.gates.map((gate) => {
      const row = new Group();
      row.position.set(gate.x, 0.55, -gate.distance);
      for (const side of [-1, 1]) {
        const cone = new Mesh(coneGeometry, CONE);
        cone.position.x = side * config.course.gateHalfWidth;
        row.add(cone);
      }
      this.cones.add(row);
      return { row, shown: null };
    });
  }

  update(): void {
    const { run } = this;
    if (run) {
      this.scooter.position.x = run.x;
      this.scooter.rotation.set(0, -run.heading, -run.heading * 0.5, 'YXZ');
      this.bars.rotation.y = -run.heading * 0.6;
      this.cones.position.z = run.distance;
      this.road.children.forEach((child, i) => {
        if (child !== this.cones) child.position.z = 8 - (((i * 4 - run.distance) % 160) + 160) % 160;
      });
      run.gates.forEach(({ result }, i) => {
        const cone = this.coneRows[i];
        if (!result || cone.shown === result) return;
        cone.shown = result;
        for (const child of cone.row.children) (child as Mesh).material = RESULT[result];
      });
    }
    const x = (run?.x ?? 0) * 0.7;
    this.camera.position.x = x;
    this.camera.lookAt(x, 0.5, -6);
  }
}
