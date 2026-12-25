/** What the PC is showing, which decides what the phone's button and sensors do. */
export type Mode = 'rotation' | 'steering' | 'toss';

/** Strongest movement: rotation in degrees per second, acceleration in m/s². */
export interface MotionPeak {
  rotation: number;
  acceleration: number;
}

/** Phone to PC on the reliable channel, sent as JSON by PeerJS. */
export type ControllerEvent =
  | { type: 'hello'; mock: boolean }
  | { type: 'recenter' }
  /** The main button, in modes other than rotation. */
  | { type: 'action' }
  | { type: 'flick' }
  | ({ type: 'motion' } & MotionPeak);

/** PC to phone. `busy` turns a controller away because another one is in use. */
export type HostEvent = { type: 'busy' } | { type: 'mode'; mode: Mode };

/** Sent as PeerJS metadata, so a returning phone can replace its own old connection. */
export interface ControllerMetadata {
  clientId: string;
}

/** Packets on the pose channel, in binary. */
export type Packet =
  | { type: 'pose'; seq: number; time: number; q: [number, number, number, number] }
  | { type: 'ping' | 'echo'; id: number; time: number };

const TYPE = { pose: 1, ping: 2, echo: 3 } as const;
const HEADER_BYTES = 13; // type u8, seq or id u32, sender's clock f64
const POSE_BYTES = HEADER_BYTES + 16; // quaternion, 4 x f32

export function encodePacket(packet: Packet): ArrayBuffer {
  const isPose = packet.type === 'pose';
  const view = new DataView(new ArrayBuffer(isPose ? POSE_BYTES : HEADER_BYTES));
  view.setUint8(0, TYPE[packet.type]);
  view.setUint32(1, isPose ? packet.seq : packet.id);
  view.setFloat64(5, packet.time);
  if (isPose) packet.q.forEach((v, i) => view.setFloat32(HEADER_BYTES + i * 4, v));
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
  if (type === TYPE.pose) {
    if (data.byteLength !== POSE_BYTES) return null;
    const at = (i: number) => view.getFloat32(HEADER_BYTES + i * 4);
    const q: [number, number, number, number] = [at(0), at(1), at(2), at(3)];
    return q.every(Number.isFinite) ? { type: 'pose', seq: n, time, q } : null;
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
  if (event?.type === 'busy') return { type: 'busy' };
  if (event?.type !== 'mode') return null;
  const { mode } = event;
  return mode === 'rotation' || mode === 'steering' || mode === 'toss' ? { type: 'mode', mode } : null;
}
