import type { PadState } from '../../shared/mapping';

export type PadStatus =
  | { name: 'connecting' }
  | { name: 'ready'; version: string }
  /** `no-server`: VIIPER does not answer. `refused`: it does, but cannot add the pad. */
  | { name: 'no-server' | 'refused'; reason: string };

/** What the preload script offers the window. */
export interface PadBridge {
  send(state: PadState): void;
  onStatus(listener: (status: PadStatus) => void): void;
}
