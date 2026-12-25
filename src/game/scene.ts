import {
  BoxGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  WebGLRenderer,
} from 'three';

function box(size: [number, number, number], at: [number, number, number], color: string): Mesh {
  const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color, roughness: 0.6 }));
  mesh.position.set(...at);
  return mesh;
}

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

export class PhoneScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 0.1, 50);
  private readonly phone = buildPhone();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene.background = new Color('#1c232b');

    const grid = new GridHelper(12, 12, '#6b7886', '#39434e');
    grid.position.y = -2.2;
    const sun = new DirectionalLight('#ffffff', 2);
    sun.position.set(2, 5, 4);
    this.scene.add(new HemisphereLight('#ffffff', '#56606b', 1.8), sun, grid, this.phone);

    // Behind and above, as the user sees the phone. The monitor is towards -Z.
    this.camera.position.set(0, 4.5, 7);
    this.camera.lookAt(0, 0, 0);

    new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (w === 0 || h === 0) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }).observe(canvas);
  }

  render(orientation: Quaternion): void {
    this.phone.quaternion.copy(orientation);
    this.renderer.render(this.scene, this.camera);
  }
}
