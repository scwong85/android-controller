import { Quaternion, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Mapper, NEUTRAL_PAD, type PadButton, type Profile } from '../gamepad/shared/mapping';
import { PROFILES } from '../gamepad/shared/profiles';
import { config } from '../src/shared/config';
import {
  decodeHostEvent,
  decodePacket,
  encodePacket,
  type GamepadInput,
} from '../src/shared/protocol';

/** Screen axes to a Z-up world, for a user facing +Y. `lean` 0 is flat, 90 is upright. */
function hold(lean: number, clockwise = 0, roll = 0): GamepadInput['q'] {
  const about = (x: number, y: number, z: number, deg: number) =>
    new Quaternion().setFromAxisAngle(new Vector3(x, y, z), (deg * Math.PI) / 180);
  const q = about(1, 0, 0, lean).multiply(about(0, 0, 1, -clockwise)).multiply(about(0, 1, 0, roll));
  return [q.x, q.y, q.z, q.w];
}

const [twoHands, tiltMove, thumbMove] = PROFILES;
/** Plain gestures, independent of how the game profiles are tuned. */
const gestures: Profile = {
  ...thumbMove,
  flick: 'A',
  tilts: [
    { direction: 'right', angle: 18, button: 'X' },
    { direction: 'left', angle: 18, button: 'Y' },
    { direction: 'forward', angle: 30, button: 'B' },
  ],
};
const LEAN = 50;

describe('Mapper', () => {
  let mapper: Mapper;
  let now: number;
  let input: GamepadInput;

  /** Sends the input for a while at 60 Hz and returns the buttons at the end. */
  const play = (change: Partial<GamepadInput>, duration = 200): PadButton[] => {
    input = { ...input, ...change };
    let pressed: PadButton[] = [];
    for (const end = now + duration; now < end; now += 1000 / 60) {
      mapper.push(now, input);
      pressed = mapper.update(now).pressed;
    }
    return pressed;
  };

  const start = (profile = gestures) => {
    mapper = new Mapper(profile);
    now = 1000;
    input = { q: hold(LEAN), stick: [0, 0], buttons: 0, flicks: 7, layoutId: profile.layout.id };
    play({});
    mapper.setNeutral();
  };
  beforeEach(() => start());

  it('maps tilts by rolling or by turning like a wheel', () => {
    expect(play({ q: hold(LEAN, 0, 40) })).toEqual(['X']);
    expect(play({ q: hold(LEAN) })).toEqual([]);
    expect(play({ q: hold(LEAN, 40) })).toEqual(['X']);
    expect(play({ q: hold(LEAN, -40) })).toEqual(['Y']);
    expect(play({ q: hold(LEAN - 40) })).toEqual(['B']);
    expect(play({ q: hold(LEAN + 40) })).toEqual([]);
  });

  it('holds a tilt until the phone is well back, without flicker', () => {
    play({ q: hold(LEAN, 0, 40) });
    expect(play({ q: hold(LEAN, 0, 20) })).toEqual(['X']);
    expect(play({ q: hold(LEAN, 0, 10) })).toEqual([]);
    expect(play({ q: hold(LEAN, 0, 20) })).toEqual([]);
  });

  it('ignores tilt before neutral is set', () => {
    mapper.reset();
    expect(play({ q: hold(LEAN, 0, 60) })).toEqual([]);
    mapper.setNeutral();
    expect(play({})).toEqual([]);
    expect(play({ q: hold(LEAN) })).toEqual(['Y']);
  });

  it('presses once per flick, without a tilt from the same movement', () => {
    expect(play({ q: hold(LEAN, 0, 45) }, 40)).toEqual([]); // the start of the flick
    expect(play({ flicks: 8 }, 50)).toEqual(['A']);
    expect(play({}, 100)).toEqual([]);
    expect(play({ q: hold(LEAN) }, 500)).toEqual([]);
  });

  it('keeps a held tilt during a flick', () => {
    play({ q: hold(LEAN, 0, 40) });
    expect(play({ flicks: 8, q: hold(LEAN, 0, -30) }, 50)).toEqual(['A', 'X']);
    expect(play({ q: hold(LEAN, 0, 40) }, 400)).toEqual(['X']);
  });

  it('handles the flick counter wrapping round', () => {
    play({ flicks: 255 }, 500);
    expect(play({ flicks: 0 }, 50)).toEqual(['A']);
  });

  it('maps touch buttons, and ignores those of another layout', () => {
    start(twoHands);
    expect(play({ buttons: 0b11 })).toEqual(['A', 'X']);
    expect(play({ layoutId: 99 })).toEqual([]);
  });

  it('shapes the stick', () => {
    const stick = (x: number, y: number) => {
      play({ stick: [x, y] }, 20);
      return mapper.update(now).left;
    };
    expect(stick(0.1, 0)).toEqual([0, 0]);
    expect(stick(0, 1)[1]).toBeCloseTo(1, 6);
    expect(Math.hypot(...stick(1, 1))).toBeCloseTo(1, 6);
    expect(stick(-0.5, 0)[0]).toBeLessThan(0);
  });

  it('can toggle a button with a tilt', () => {
    start(thumbMove);
    const right = { q: hold(LEAN, 0, 40) };
    const back = { q: hold(LEAN) };
    expect(play(right)).toEqual(['X']);
    expect(play(back)).toEqual(['X']);
    expect(play(right)).toEqual([]);
    expect(play(back)).toEqual([]);
    expect(mapper.tiltCount).toBe(2);
    play(right);
    mapper.setNeutral();
    expect(play(right)).toEqual([]);
  });

  it('maps a tap on the stick', () => {
    start(thumbMove);
    expect(play({ buttons: 1 << thumbMove.layout.buttons.length }, 50)).toEqual(['A']);
  });

  it('moves by tilting, evenly in all directions', () => {
    start(tiltMove);
    const stick = (q: GamepadInput['q']) => {
      play({ q }, 20);
      return mapper.update(now).left;
    };
    expect(stick(hold(LEAN + 3))).toEqual([0, 0]);
    expect(stick(hold(LEAN - 25))[1]).toBeCloseTo(1, 1);
    expect(stick(hold(LEAN + 25))[1]).toBeCloseTo(-1, 1);
    expect(stick(hold(LEAN, 0, 25))[0]).toBeGreaterThan(0.95);
    expect(stick(hold(LEAN, 0, -25))[0]).toBeLessThan(-0.95);
    const part = stick(hold(LEAN - 11))[1];
    expect(part).toBeGreaterThan(0.4);
    expect(part).toBeLessThan(0.7);
    mapper.reset();
    expect(stick(hold(LEAN - 25))).toEqual([0, 0]);
  });

  describe('taught directions', () => {
    const stick = (q: GamepadInput['q']) => {
      play({ q }, 20);
      return mapper.update(now).left;
    };
    const teach = (...tilts: GamepadInput['q'][]) => {
      mapper.teach('start');
      return (['up', 'right', 'down', 'left'] as const).map((step, i) => {
        play({ q: tilts[i] }, 20);
        return mapper.teach(step);
      });
    };
    const expectStick = (q: GamepadInput['q'], x: number, y: number) => {
      const got = stick(q);
      expect(got[0]).toBeCloseTo(x, 1);
      expect(got[1]).toBeCloseTo(y, 1);
    };
    beforeEach(() => start(tiltMove));

    it('give exact directions for tilts that are skewed and mixed', () => {
      // Someone whose wrist mixes leaning, rolling and turning.
      const up = hold(LEAN - 20, 0, -12);
      const right = hold(LEAN + 6, 10, 28);
      const down = hold(LEAN + 22, 0, 10);
      const left = hold(LEAN + 8, -8, -30);
      expect(Math.abs(stick(right)[1])).toBeGreaterThan(0.25); // skewed before teaching
      expect(teach(up, right, down, left)).toEqual([null, null, null, true]);
      expectStick(up, 0, 1);
      expectStick(right, 1, 0);
      expectStick(down, 0, -1);
      expectStick(left, -1, 0);
      expectStick(hold(LEAN), 0, 0);
    });

    it('can be swapped, so that raising the top edge moves up', () => {
      const down = hold(LEAN - 20);
      const up = hold(LEAN + 20);
      expect(teach(up, hold(LEAN, 0, 30), down, hold(LEAN, 0, -30))[3]).toBe(true);
      expectStick(up, 0, 1);
      expectStick(down, 0, -1);
    });

    it('are refused when too small or too alike, and the old ones stay', () => {
      const [u, r, d, l] = [hold(LEAN - 20), hold(LEAN, 0, 30), hold(LEAN + 20), hold(LEAN, 0, -30)];
      expect(teach(u, hold(LEAN, 0, 4), d, l)[3]).toBe(false);
      expect(teach(u, u, d, l)[3]).toBe(false);
      expect(mapper.directions).toBeNull();
      expectStick(u, 0, 1);
      expect(teach(u, r, d, l)[3]).toBe(true);
    });

    it('do not move the stick while being shown', () => {
      mapper.teach('start');
      expect(stick(hold(LEAN - 25))).toEqual([0, 0]);
    });
  });

  it('lets go of everything when the phone goes quiet', () => {
    play({ q: hold(LEAN, 0, 40), stick: [1, 0], buttons: 1 });
    expect(mapper.update(now).pressed).not.toEqual([]);
    expect(mapper.update(now + config.gamepad.silenceMs + 1)).toEqual(NEUTRAL_PAD);
  });
});

describe('profiles', () => {
  it('have distinct layouts that the phone accepts', () => {
    expect(new Set(PROFILES.map((p) => p.layout.id)).size).toBe(PROFILES.length);
    for (const { layout, touch } of PROFILES) {
      expect(touch).toHaveLength(layout.buttons.length + (layout.stick?.tap ? 1 : 0));
      const event = { type: 'layout', layout };
      expect(decodeHostEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
    }
    expect(decodeHostEvent({ type: 'layout', layout: { id: 1 } })).toBeNull();
  });
});

describe('input packets', () => {
  it('survive the trip', () => {
    const packet = {
      type: 'input' as const, seq: 9, time: 5, q: [0, 0.5, 0, 1] as [number, number, number, number],
      stick: [-0.5, 0.25] as [number, number], buttons: 0x8001, flicks: 255, layoutId: 2,
    };
    const data = encodePacket(packet);
    expect(decodePacket(data)).toEqual(packet);
    expect(decodePacket(data.slice(0, 30))).toBeNull();
  });
});
