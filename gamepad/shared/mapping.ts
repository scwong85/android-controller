import { MathUtils, type Vector3 } from 'three';
import { config } from '../../src/shared/config';
import type { GamepadInput, TeachStep, TouchLayout } from '../../src/shared/protocol';
import {
  areUsable,
  defaultDirections,
  tiltBetween,
  tiltToStick,
  upVector,
  type Directions,
} from './tilt-stick';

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
  /** Pad button for each layout button, in the same order, then one for a tap on the stick. */
  touch: PadButton[];
  stick: 'left' | 'right';
  /** Moves the stick by tilting instead. Until taught, `full` degrees give full speed. */
  tiltStick: { full: number } | null;
  /** Pressed briefly by a flick. */
  flick: PadButton | null;
  /**
   * Pressed while the phone is tilted at least `angle` degrees from neutral. With `toggle`,
   * one tilt starts the press and the next one ends it.
   */
  tilts: { direction: TiltDirection; angle: number; button: PadButton; toggle?: boolean }[];
}

/** Tilt in degrees. `forward` is null when the phone lies on its side and it is unclear. */
export interface Tilt {
  right: number;
  forward: number | null;
}

/** Lean of the screen, from gravity alone, so it does not drift. */
function lean(q: GamepadInput['q']): Tilt {
  const up = upVector(q);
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
  /** What the user showed for moving by tilt. */
  directions: Directions | null = null;
  private teaching: Partial<Directions> | null = null;
  private neutralUp: Vector3 | null = null;
  private input: GamepadInput | null = null;
  private heardAt = -Infinity;
  private neutral: Tilt | null = null;
  private flicks: number | null = null;
  private flickedAt = -Infinity;
  /** Tilt gestures so far. */
  tiltCount = 0;
  private tilts: { held: boolean; on: boolean; since: number | null }[];

  constructor(readonly profile: Profile) {
    this.tilts = profile.tilts.map(() => ({ held: false, on: false, since: null }));
  }

  /** Takes the current hold as neutral. Tilts do nothing before the first call. */
  setNeutral(): void {
    if (this.input) {
      this.neutral = lean(this.input.q);
      this.neutralUp = upVector(this.input.q);
    }
    this.releaseTilts();
  }

  /** For a new connection. */
  reset(): void {
    this.input = null;
    this.heardAt = -Infinity;
    this.neutral = null;
    this.neutralUp = null;
    this.teaching = null;
    this.flicks = null;
    this.flickedAt = -Infinity;
    this.releaseTilts();
  }

  /**
   * Records the current tilt for a direction. The stick rests from `start` to the last one.
   * Then returns whether the directions are usable, and uses them if so.
   */
  teach(step: TeachStep): boolean | null {
    if (step === 'start') {
      this.teaching = {};
      return null;
    }
    if (!this.teaching || !this.input || !this.neutralUp) return null;
    this.teaching[step] = tiltBetween(this.neutralUp, upVector(this.input.q));
    const { up, right, down, left } = this.teaching;
    if (!up || !right || !down || !left) return null;
    this.teaching = null;
    const directions = { up, right, down, left };
    if (!areUsable(directions)) return false;
    this.directions = directions;
    return true;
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
      if (this.tilts[i].on) pressed.add(button);
    });

    const stick = profile.tiltStick
      ? this.stickFromTilt(profile.tiltStick.full, input)
      : shapeStick(input.stick);
    return {
      pressed: PAD_BUTTONS.filter((b) => pressed.has(b)),
      left: profile.stick === 'left' ? stick : [0, 0],
      right: profile.stick === 'right' ? stick : [0, 0],
    };
  }

  private stickFromTilt(full: number, input: GamepadInput): [number, number] {
    const neutral = this.neutralUp;
    if (!neutral || this.teaching) return [0, 0];
    const [right, forward] = tiltBetween(neutral, upVector(input.q));
    const directions = this.directions ?? defaultDirections(neutral, full);
    return tiltToStick([right / this.tiltScale, forward / this.tiltScale], directions);
  }

  private releaseTilts(): void {
    for (const tilt of this.tilts) {
      tilt.held = tilt.on = false;
      tilt.since = null;
    }
  }

  private updateTilts(now: number): void {
    const { tilt } = this;
    if (!tilt) return;
    const { flickFreezeMs, tiltDwellMs, tiltRelease } = config.gamepad;
    const frozen = now - this.flickedAt < flickFreezeMs;
    this.profile.tilts.forEach(({ direction, angle, toggle }, i) => {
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
        if (now - state.since >= tiltDwellMs) {
          state.held = true;
          state.on = !state.on;
          this.tiltCount++;
        }
      }
      if (state.held || amount <= limit) state.since = null;
      if (!toggle) state.on = state.held;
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
