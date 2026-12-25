import { MathUtils, Quaternion, Vector3 } from 'three';
import { config } from '../../src/shared/config';
import type { GamepadInput, TouchLayout } from '../../src/shared/protocol';

export const PAD_BUTTONS = [
  'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right',
] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];

/** What the virtual pad should show. Sticks are -1 to 1, right and up positive. */
export interface PadState {
  pressed: PadButton[];
  left: [number, number];
  right: [number, number];
}

export const NEUTRAL_PAD: PadState = { pressed: [], left: [0, 0], right: [0, 0] };

export type TiltDirection = 'left' | 'right' | 'forward' | 'back';

/** How one game is played with the phone. */
export interface Profile {
  id: string;
  name: string;
  /** Shown in the PC app. */
  notes: string;
  layout: TouchLayout;
  /** Pad button for each layout button, in the same order. */
  touch: PadButton[];
  stick: 'left' | 'right';
  /** Pressed briefly by a flick. */
  flick: PadButton | null;
  /** Held while the phone is tilted at least `angle` degrees from neutral. */
  tilts: { direction: TiltDirection; angle: number; button: PadButton }[];
}

/** Tilt in degrees. `forward` is null when the phone lies on its side and it is unclear. */
export interface Tilt {
  right: number;
  forward: number | null;
}

/** Lean of the screen, from gravity alone, so it does not drift. */
function lean(q: GamepadInput['q']): Tilt {
  const up = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...q).normalize().invert());
  return {
    right: MathUtils.radToDeg(Math.asin(MathUtils.clamp(-up.x, -1, 1))),
    forward: Math.hypot(up.y, up.z) < 0.3 ? null : -MathUtils.radToDeg(Math.atan2(up.y, up.z)),
  };
}

const wrap = (degrees: number) => MathUtils.euclideanModulo(degrees + 180, 360) - 180;

/** Turns phone input into pad state, using a profile. */
export class Mapper {
  /** Multiplies the tilt angles of the profile. */
  tiltScale = 1;
  private input: GamepadInput | null = null;
  private heardAt = -Infinity;
  private neutral: Tilt | null = null;
  private flicks: number | null = null;
  private flickedAt = -Infinity;
  private tilts: { held: boolean; since: number | null }[];

  constructor(readonly profile: Profile) {
    this.tilts = profile.tilts.map(() => ({ held: false, since: null }));
  }

  /** Takes the current hold as neutral. Tilts do nothing before the first call. */
  setNeutral(): void {
    if (this.input) this.neutral = lean(this.input.q);
    this.releaseTilts();
  }

  /** For a new connection. */
  reset(): void {
    this.input = null;
    this.heardAt = -Infinity;
    this.neutral = null;
    this.flicks = null;
    this.flickedAt = -Infinity;
    this.releaseTilts();
  }

  get hasNeutral(): boolean {
    return this.neutral !== null;
  }

  /** Tilt from neutral. */
  get tilt(): Tilt | null {
    if (!this.input || !this.neutral) return null;
    const now = lean(this.input.q);
    const { neutral } = this;
    return {
      right: now.right - neutral.right,
      forward:
        now.forward === null || neutral.forward === null ? null : wrap(now.forward - neutral.forward),
    };
  }

  push(now: number, input: GamepadInput): void {
    this.input = input;
    this.heardAt = now;
    if (this.flicks !== null && input.flicks !== this.flicks) this.flickedAt = now;
    this.flicks = input.flicks;
  }

  update(now: number): PadState {
    const { input, profile } = this;
    if (!input || now - this.heardAt > config.gamepad.silenceMs) {
      this.releaseTilts();
      return NEUTRAL_PAD;
    }
    this.updateTilts(now);

    const pressed = new Set<PadButton>();
    if (input.layoutId === profile.layout.id) {
      profile.touch.forEach((button, i) => {
        if (input.buttons & (1 << i)) pressed.add(button);
      });
    }
    if (profile.flick && now - this.flickedAt < config.gamepad.flickPressMs) pressed.add(profile.flick);
    profile.tilts.forEach(({ button }, i) => {
      if (this.tilts[i].held) pressed.add(button);
    });

    const stick = shapeStick(input.stick);
    return {
      pressed: PAD_BUTTONS.filter((b) => pressed.has(b)),
      left: profile.stick === 'left' ? stick : [0, 0],
      right: profile.stick === 'right' ? stick : [0, 0],
    };
  }

  private releaseTilts(): void {
    for (const tilt of this.tilts) {
      tilt.held = false;
      tilt.since = null;
    }
  }

  private updateTilts(now: number): void {
    const { tilt } = this;
    if (!tilt) return;
    const { flickFreezeMs, tiltDwellMs, tiltRelease } = config.gamepad;
    const frozen = now - this.flickedAt < flickFreezeMs;
    this.profile.tilts.forEach(({ direction, angle }, i) => {
      const state = this.tilts[i];
      const sideways = direction === 'left' || direction === 'right';
      const value = sideways ? tilt.right : tilt.forward;
      if (frozen || value === null) {
        state.since = null;
        return;
      }
      const amount = direction === 'left' || direction === 'back' ? -value : value;
      const limit = angle * this.tiltScale;
      if (state.held) {
        state.held = amount > limit * tiltRelease;
      } else if (amount > limit) {
        state.since ??= now;
        if (now - state.since >= tiltDwellMs) state.held = true;
      }
      if (state.held || amount <= limit) state.since = null;
    });
  }
}

/** Applies the dead zone, and keeps the stick inside the unit circle. */
function shapeStick([x, y]: [number, number]): [number, number] {
  const { stickDeadZone } = config.gamepad;
  const length = Math.hypot(x, y);
  if (length <= stickDeadZone) return [0, 0];
  const scale = Math.min(1, (length - stickDeadZone) / (1 - stickDeadZone)) / length;
  return [x * scale, y * scale];
}
