import { config } from '../../src/shared/config';
import { el } from '../../src/shared/dom';
import type { TouchLayout, TouchStick } from '../../src/shared/protocol';

/** The on-screen stick and buttons. */
export class TouchPad {
  stick: [number, number] = [0, 0];
  layoutId = 0;
  private settings: TouchStick | null = null;
  private touch: { id: number; x: number; y: number; startedAt: number; moved: number } | null = null;
  private slide = false;
  private nodes: HTMLElement[] = [];
  /** The layout button under each finger. */
  private readonly fingers = new Map<number, number>();
  private tapped = false;
  private tapTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly onChange: () => void) {
    const zone = el('stick-zone');
    zone.addEventListener('pointerdown', (e) => {
      if (this.touch) return;
      zone.setPointerCapture(e.pointerId);
      // The stick appears under the thumb, so there is no need to look for it.
      this.touch = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startedAt: performance.now(),
        moved: 0,
      };
      this.moveStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.touch?.id) this.moveStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointerup', (e) => {
      const { touch } = this;
      if (e.pointerId !== touch?.id) return;
      const { tapMs, tapMovePx } = config.gamepad;
      const quick = performance.now() - touch.startedAt < tapMs && touch.moved < tapMovePx;
      this.releaseStick();
      if (quick && this.settings?.tap) this.tap();
    });
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      zone.addEventListener(type, (e) => {
        if (e.pointerId === this.touch?.id) this.releaseStick();
      });
    }
    el('pad').addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** One bit per layout button, then one for a tap on the stick. */
  get buttons(): number {
    let bits = this.tapped ? 1 << this.nodes.length : 0;
    for (const index of this.fingers.values()) bits |= 1 << index;
    return bits;
  }

  setLayout(layout: TouchLayout): void {
    this.releaseAll();
    this.layoutId = layout.id;
    this.settings = layout.stick;
    this.slide = layout.slide;
    const zone = el('stick-zone');
    zone.hidden = !layout.stick;
    if (layout.stick) {
      const { left, top, width, height, radius } = layout.stick;
      Object.assign(zone.style, {
        left: `${left}%`,
        top: `${top}%`,
        width: `${width}%`,
        height: `${height}%`,
      });
      zone.style.setProperty('--radius', `${radius}px`);
    }
    this.nodes = layout.buttons.map((button, i) => this.createButton(button, i));
    el('buttons').replaceChildren(...this.nodes);
  }

  releaseAll(): void {
    clearTimeout(this.tapTimer);
    this.tapped = false;
    this.fingers.clear();
    this.showButtons();
    this.releaseStick();
  }

  private createButton(button: TouchLayout['buttons'][number], index: number): HTMLElement {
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
    node.addEventListener('pointerdown', (e) => {
      node.setPointerCapture(e.pointerId);
      this.setFinger(e.pointerId, index);
    });
    node.addEventListener('pointermove', (e) => {
      if (!this.slide || !this.fingers.has(e.pointerId)) return;
      // Between buttons the last one stays pressed, so a slide has no gap.
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pad-button');
      const next = this.nodes.indexOf(under as HTMLElement);
      if (next >= 0) this.setFinger(e.pointerId, next);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      node.addEventListener(type, (e) => this.setFinger(e.pointerId, null));
    }
    return node;
  }

  private setFinger(pointer: number, index: number | null): void {
    if ((this.fingers.get(pointer) ?? null) === index) return;
    if (index === null) this.fingers.delete(pointer);
    else this.fingers.set(pointer, index);
    this.showButtons();
    this.onChange();
  }

  private showButtons(): void {
    const { buttons } = this;
    this.nodes.forEach((node, i) => node.classList.toggle('down', (buttons & (1 << i)) !== 0));
  }

  private tap(): void {
    clearTimeout(this.tapTimer);
    this.tapped = true;
    this.onChange();
    this.tapTimer = setTimeout(() => {
      this.tapped = false;
      this.onChange();
    }, config.gamepad.flickPressMs);
  }

  private releaseStick(): void {
    this.touch = null;
    this.stick = [0, 0];
    el('stick').style.left = el('stick').style.top = '';
    el('knob').style.transform = '';
    this.onChange();
  }

  private moveStick(x: number, y: number): void {
    const { touch, settings } = this;
    if (!touch || !settings) return;
    let dx = x - touch.x;
    let dy = y - touch.y;
    const distance = Math.hypot(dx, dy);
    touch.moved = Math.max(touch.moved, distance);
    if (distance > settings.radius) {
      const scale = settings.radius / distance;
      dx *= scale;
      dy *= scale;
      if (settings.follow) {
        touch.x = x - dx;
        touch.y = y - dy;
      }
    }
    this.stick = [dx / settings.radius, -dy / settings.radius];
    const box = el('stick-zone').getBoundingClientRect();
    el('stick').style.left = `${touch.x - box.left}px`;
    el('stick').style.top = `${touch.y - box.top}px`;
    el('knob').style.transform = `translate(${dx}px, ${dy}px)`;
    this.onChange();
  }
}
