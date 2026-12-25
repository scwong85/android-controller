import { ViiperClient, Xbox360, type ViiperDevice } from 'viiperclient';
import { NEUTRAL_PAD, type PadButton, type PadState } from '../../shared/mapping';
import type { PadStatus } from './ipc';

const { Button, Xbox360Input } = Xbox360;

const BITS: Record<Exclude<PadButton, 'LT' | 'RT'>, number> = {
  A: Button.A,
  B: Button.B,
  X: Button.X,
  Y: Button.Y,
  LB: Button.LShoulder,
  RB: Button.RShoulder,
  Back: Button.Back,
  Start: Button.Start,
  L3: Button.LThumb,
  R3: Button.RThumb,
  Up: Button.DPadUp,
  Down: Button.DPadDown,
  Left: Button.DPadLeft,
  Right: Button.DPadRight,
};

const axis = (value: number) => Math.round(Math.max(-1, Math.min(1, value)) * 32767);

function toXbox(state: PadState) {
  let buttons = 0;
  for (const name of state.pressed) {
    if (name !== 'LT' && name !== 'RT') buttons |= BITS[name];
  }
  return new Xbox360Input({
    Buttons: buttons,
    Lt: state.pressed.includes('LT') ? 255 : 0,
    Rt: state.pressed.includes('RT') ? 255 : 0,
    Lx: axis(state.left[0]),
    Ly: axis(state.left[1]),
    Rx: axis(state.right[0]),
    Ry: axis(state.right[1]),
    Reserved: [0, 0, 0, 0, 0, 0],
  });
}

const RETRY_MS = 2000;
const REQUEST_TIMEOUT_MS = 3000;
/** Longer, because Windows sets up the new USB device first. */
const ADD_TIMEOUT_MS = 10000;
/** Let go of everything if the window stops sending, for example after a crash. */
const STALE_MS = 500;
/** Repeat an unchanged state this often, as a safety net. */
const REPEAT_MS = 100;

/** A virtual Xbox 360 pad made by a VIIPER server on this PC. Reconnects by itself. */
export class VirtualPad {
  status: PadStatus = { name: 'connecting' };
  private readonly client: ViiperClient;
  private device: ViiperDevice | null = null;
  private busId: number | null = null;
  private state = NEUTRAL_PAD;
  private stateAt = 0;
  private sent = '';
  private sentAt = 0;
  private closed = false;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(
    private readonly onStatus: (status: PadStatus) => void,
    port = Number(process.env.VIIPER_API_PORT) || 3242,
  ) {
    this.client = new ViiperClient('127.0.0.1', port);
    this.timer = setInterval(() => this.flush(), 50);
    void this.open();
  }

  set(state: PadState): void {
    this.state = state;
    this.stateAt = Date.now();
    this.flush();
  }

  async close(): Promise<void> {
    this.closed = true;
    clearInterval(this.timer);
    this.device?.close();
    this.device = null;
    if (this.busId !== null) await withTimeout(this.client.busremove(this.busId)).catch(() => {});
  }

  private async open(): Promise<void> {
    if (this.closed) return;
    let reached = false;
    try {
      const { version } = await withTimeout(this.client.ping());
      reached = true;
      this.busId = (await withTimeout(this.client.buscreate())).busId;
      const { device } = await withTimeout(
        this.client.addDeviceAndConnect(this.busId, { type: 'xbox360' }),
        ADD_TIMEOUT_MS,
      );
      const lost = (reason: string) => {
        if (this.device !== device) return;
        this.device = null;
        this.retry('no-server', reason);
      };
      device.on('error', (error: Error) => lost(error.message));
      device.on('end', () => lost('VIIPER closed the virtual pad.'));
      this.device = device;
      this.sent = '';
      this.setStatus({ name: 'ready', version });
      this.flush();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.retry(reached ? 'refused' : 'no-server', reason);
    }
  }

  private retry(name: 'no-server' | 'refused', reason: string): void {
    // Start from a new bus. A restarted server has forgotten the old one.
    if (this.busId !== null) void withTimeout(this.client.busremove(this.busId)).catch(() => {});
    this.busId = null;
    this.setStatus({ name, reason });
    setTimeout(() => void this.open(), RETRY_MS);
  }

  private setStatus(status: PadStatus): void {
    this.status = status;
    if (!this.closed) this.onStatus(status);
  }

  private flush(): void {
    const { device } = this;
    if (!device) return;
    const now = Date.now();
    const state = now - this.stateAt > STALE_MS ? NEUTRAL_PAD : this.state;
    const key = JSON.stringify(state);
    if (key === this.sent && now - this.sentAt < REPEAT_MS) return;
    this.sent = key;
    this.sentAt = now;
    // A failure also arrives as an 'error' event, which reconnects.
    device.send(toXbox(state)).catch(() => {});
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('VIIPER did not answer.')), timeoutMs);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
