/** What the PC is showing, which decides what the phone's button and sensors do. */
export type Mode = 'rotation' | 'steering' | 'toss';

/** Strongest movement: rotation in degrees per second, acceleration in m/s². */
export interface MotionPeak {
  rotation: number;
  acceleration: number;
}

/** Showing the PC which tilt means which direction. */
export const TEACH_STEPS = ['start', 'up', 'right', 'down', 'left'] as const;
export type TeachStep = (typeof TEACH_STEPS)[number];

/** Phone to PC on the reliable channel, sent as JSON by PeerJS. */
export type ControllerEvent =
  | { type: 'hello'; mock: boolean }
  | { type: 'recenter' }
  /** The main button, in modes other than rotation. */
  | { type: 'action' }
  | { type: 'flick' }
  /** The phone is now tilted for this direction. */
  | { type: 'teach'; step: TeachStep }
  | ({ type: 'motion' } & MotionPeak);

export interface TouchButton {
  label: string;
  /** What it does in the game, shown under the label. */
  hint?: string;
  /** Centre, in percent of the screen. */
  x: number;
  y: number;
  /** Diameter, in percent of the shorter screen side. */
  size: number;
}

/** The phone screen of the gamepad app. A button's position in the list is its bit. */
export interface TouchLayout {
  /** Echoed in input packets, so that buttons from an old layout are ignored. 0 to 255. */
  id: number;
  orientation: 'portrait' | 'landscape';
  /** The thumb stick. Null for none. */
  stick: TouchStick | null;
  buttons: TouchButton[];
  /** The thumb can slide from one button to the next without lifting. */
  slide: boolean;
  /** Moving by tilt: `now` asks the user to show their directions, `offer` has a button for it. */
  teach: 'no' | 'offer' | 'now';
  /** What counts as a flick, in degrees per second and m/s². Null turns flicks off. */
  flick: MotionPeak | null;
}

export interface TouchStick {
  /** Where a thumb can start the stick, in percent of the screen. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Travel from the centre to full tilt, in CSS pixels. */
  radius: number;
  /** The centre trails behind a thumb that moves too far, so that turning back is instant. */
  follow: boolean;
  /** A quick tap counts as one more button, whose bit comes after those of `buttons`. */
  tap: boolean;
}

/** PC to phone. `busy` turns a controller away because another one is in use. */
export type HostEvent =
  | { type: 'busy' }
  | { type: 'mode'; mode: Mode }
  | { type: 'layout'; layout: TouchLayout }
  /** A short vibration, to confirm a gesture. */
  | { type: 'buzz' }
  /** Whether the shown directions can be used. */
  | { type: 'taught'; ok: boolean };

type Quat = [number, number, number, number];

/** Complete state of the gamepad phone page, so that a lost packet repairs itself. */
export interface GamepadInput {
  /** Rotation of the screen as currently shown, X right and Y up, to a Z-up world. */
  q: Quat;
  /** -1 to 1, right and up positive. */
  stick: [number, number];
  /** One bit per layout button. */
  buttons: number;
  /** Flicks so far, modulo 256. */
  flicks: number;
  layoutId: number;
}

/** Sent as PeerJS metadata, so a returning phone can replace its own old connection. */
export interface ControllerMetadata {
  clientId: string;
}

/** Packets on the pose channel, in binary. */
export type Packet =
  | { type: 'pose'; seq: number; time: number; q: Quat }
  | ({ type: 'input'; seq: number; time: number } & GamepadInput)
  | { type: 'ping' | 'echo'; id: number; time: number };

const TYPE = { pose: 1, ping: 2, echo: 3, input: 4 } as const;
const HEADER_BYTES = 13; // type u8, seq or id u32, sender's clock f64
const POSE_BYTES = HEADER_BYTES + 16; // quaternion, 4 x f32
const INPUT_BYTES = POSE_BYTES + 12; // stick 2 x f32, buttons u16, flicks u8, layout u8
const BYTES = { pose: POSE_BYTES, ping: HEADER_BYTES, echo: HEADER_BYTES, input: INPUT_BYTES };

export function encodePacket(packet: Packet): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(BYTES[packet.type]));
  view.setUint8(0, TYPE[packet.type]);
  view.setUint32(1, 'seq' in packet ? packet.seq : packet.id);
  view.setFloat64(5, packet.time);
  if ('q' in packet) packet.q.forEach((v, i) => view.setFloat32(HEADER_BYTES + i * 4, v));
  if (packet.type === 'input') {
    packet.stick.forEach((v, i) => view.setFloat32(POSE_BYTES + i * 4, v));
    view.setUint16(POSE_BYTES + 8, packet.buttons);
    view.setUint8(POSE_BYTES + 10, packet.flicks);
    view.setUint8(POSE_BYTES + 11, packet.layoutId);
  }
  return view.buffer as ArrayBuffer;
}

/** Null for anything malformed, because it comes from another device. */
export function decodePacket(data: unknown): Packet | null {
  if (!(data instanceof ArrayBuffer) || data.byteLength < HEADER_BYTES) return null;
  const view = new DataView(data);
  const type = view.getUint8(0);
  const n = view.getUint32(1);
  const time = view.getFloat64(5);
  if (!Number.isFinite(time)) return null;
  const float = (i: number) => view.getFloat32(HEADER_BYTES + i * 4);
  if (type === TYPE.pose || type === TYPE.input) {
    if (data.byteLength !== (type === TYPE.pose ? POSE_BYTES : INPUT_BYTES)) return null;
    const q: Quat = [float(0), float(1), float(2), float(3)];
    if (!q.every(Number.isFinite)) return null;
    if (type === TYPE.pose) return { type: 'pose', seq: n, time, q };
    const stick: [number, number] = [float(4), float(5)];
    if (!stick.every(Number.isFinite)) return null;
    return {
      type: 'input',
      seq: n,
      time,
      q,
      stick,
      buttons: view.getUint16(POSE_BYTES + 8),
      flicks: view.getUint8(POSE_BYTES + 10),
      layoutId: view.getUint8(POSE_BYTES + 11),
    };
  }
  if (data.byteLength !== HEADER_BYTES) return null;
  if (type === TYPE.ping) return { type: 'ping', id: n, time };
  if (type === TYPE.echo) return { type: 'echo', id: n, time };
  return null;
}

export function decodeControllerEvent(data: unknown): ControllerEvent | null {
  const event = data as Record<string, unknown> | null;
  switch (event?.type) {
    case 'hello':
      return { type: 'hello', mock: event.mock === true };
    case 'recenter':
    case 'action':
    case 'flick':
      return { type: event.type };
    case 'teach': {
      const step = TEACH_STEPS.find((s) => s === event.step);
      return step ? { type: 'teach', step } : null;
    }
    case 'motion': {
      const { rotation, acceleration } = event;
      if (!Number.isFinite(rotation) || !Number.isFinite(acceleration)) return null;
      return { type: 'motion', rotation: rotation as number, acceleration: acceleration as number };
    }
    default:
      return null;
  }
}

export function decodeHostEvent(data: unknown): HostEvent | null {
  const event = data as Record<string, unknown> | null;
  if (event?.type === 'busy' || event?.type === 'buzz') return { type: event.type };
  if (event?.type === 'taught') return { type: 'taught', ok: event.ok === true };
  if (event?.type === 'layout') return decodeLayout(event.layout);
  if (event?.type !== 'mode') return null;
  const { mode } = event;
  return mode === 'rotation' || mode === 'steering' || mode === 'toss' ? { type: 'mode', mode } : null;
}

function decodeLayout(data: unknown): HostEvent | null {
  const layout = data as TouchLayout | null;
  const stick = layout?.stick;
  const numbers = (...values: unknown[]) => values.every(Number.isFinite);
  const valid =
    !!layout &&
    numbers(layout.id) &&
    (stick === null ||
      (!!stick && numbers(stick.left, stick.top, stick.width, stick.height, stick.radius))) &&
    (layout.flick === null ||
      numbers(layout.flick?.rotation, layout.flick?.acceleration)) &&
    (layout.orientation === 'portrait' || layout.orientation === 'landscape') &&
    Array.isArray(layout.buttons) &&
    layout.buttons.length <= 15 &&
    layout.buttons.every((b) => typeof b?.label === 'string' && numbers(b.x, b.y, b.size));
  return valid ? { type: 'layout', layout } : null;
}
