import {
  BoxGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';

export function material(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.6 });
}

export function box(
  size: [number, number, number],
  at: [number, number, number],
  color: string,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(...size), material(color));
  mesh.position.set(...at);
  return mesh;
}

/** A lit scene with its own camera. X is right, Y up and -Z away from the user. */
export class View {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(40, 1, 0.1, 200);

  constructor() {
    this.scene.background = new Color('#1c232b');
    const sun = new DirectionalLight('#ffffff', 2);
    sun.position.set(2, 5, 4);
    this.scene.add(new HemisphereLight('#ffffff', '#56606b', 1.8), sun);
  }

  protected addGrid(y: number): void {
    const grid = new GridHelper(12, 12, '#6b7886', '#39434e');
    grid.position.y = y;
    this.scene.add(grid);
  }
}

/** Draws one view at a time on the canvas. */
export class Stage {
  private readonly renderer: WebGLRenderer;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    new ResizeObserver(() => {
      const { clientWidth, clientHeight } = canvas;
      if (clientWidth && clientHeight) this.renderer.setSize(clientWidth, clientHeight, false);
    }).observe(canvas);
  }

  render(view: View): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (!clientWidth || !clientHeight) return;
    const aspect = clientWidth / clientHeight;
    if (view.camera.aspect !== aspect) {
      view.camera.aspect = aspect;
      view.camera.updateProjectionMatrix();
    }
    this.renderer.render(view.scene, view.camera);
  }
}
