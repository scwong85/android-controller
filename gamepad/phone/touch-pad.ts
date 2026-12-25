import { config } from '../../src/shared/config';
import { el } from '../../src/shared/dom';
import type { TouchLayout } from '../../src/shared/protocol';

/** The on-screen stick and buttons. */
export class TouchPad {
  stick: [number, number] = [0, 0];
  /** One bit per layout button. */
  buttons = 0;
  layoutId = 0;
  private stickPointer: number | null = null;
  private centre = { x: 0, y: 0 };

  constructor(private readonly onChange: () => void) {
    const zone = el('stick-zone');
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickPointer !== null) return;
      this.stickPointer = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      // The stick appears under the thumb, so there is no need to look for it.
      const box = zone.getBoundingClientRect();
      this.centre = { x: e.clientX, y: e.clientY };
      el('stick').style.left = `${e.clientX - box.left}px`;
      el('stick').style.top = `${e.clientY - box.top}px`;
      this.moveStick(0, 0);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointer) return;
      this.moveStick(e.clientX - this.centre.x, e.clientY - this.centre.y);
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId === this.stickPointer) this.releaseStick();
    };
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);
    zone.addEventListener('lostpointercapture', release);
    el('pad').addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setLayout(layout: TouchLayout): void {
    this.releaseAll();
    this.layoutId = layout.id;
    const zone = el('stick-zone').style;
    zone.left = `${layout.stick.left}%`;
    zone.top = `${layout.stick.top}%`;
    zone.width = `${layout.stick.width}%`;
    zone.height = `${layout.stick.height}%`;
    el('buttons').replaceChildren(...layout.buttons.map((b, i) => this.createButton(b, 1 << i)));
  }

  releaseAll(): void {
    this.buttons = 0;
    for (const node of document.querySelectorAll('.pad-button.down')) node.classList.remove('down');
    this.releaseStick();
  }

  private createButton(button: TouchLayout['buttons'][number], bit: number): HTMLElement {
    const node = document.createElement('div');
    node.className = 'pad-button';
    node.style.left = `${button.x}%`;
    node.style.top = `${button.y}%`;
    node.style.width = node.style.height = `${button.size}vmin`;
    node.append(button.label);
    if (button.hint) {
      const hint = document.createElement('small');
      hint.textContent = button.hint;
      node.append(hint);
    }
    const set = (down: boolean) => {
      node.classList.toggle('down', down);
      const buttons = down ? this.buttons | bit : this.buttons & ~bit;
      if (buttons === this.buttons) return;
      this.buttons = buttons;
      this.onChange();
    };
    node.addEventListener('pointerdown', (e) => {
      node.setPointerCapture(e.pointerId);
      set(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      node.addEventListener(type, () => set(false));
    }
    return node;
  }

  private releaseStick(): void {
    this.stickPointer = null;
    el('stick').style.left = el('stick').style.top = '';
    this.moveStick(0, 0);
  }

  private moveStick(dx: number, dy: number): void {
    const { stickRadius } = config.gamepad;
    const scale = 1 / Math.max(stickRadius, Math.hypot(dx, dy));
    this.stick = [dx * scale, -dy * scale];
    el('knob').style.transform =
      `translate(${this.stick[0] * stickRadius}px, ${-this.stick[1] * stickRadius}px)`;
    this.onChange();
  }
}
