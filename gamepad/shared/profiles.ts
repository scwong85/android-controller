import type { TouchLayout, TouchStick } from '../../src/shared/protocol';
import type { PadButton, Profile } from './mapping';

type Placed = [button: PadButton, hint: string, x: number, y: number, size: number];

interface Screen extends Omit<TouchLayout, 'stick' | 'buttons' | 'teach'> {
  stick: (Omit<TouchStick, 'tap'> & { tap: PadButton | null }) | null;
  buttons: Placed[];
}

/** Builds the layout and its button mapping together, so they cannot get out of step. */
function screen({ stick, buttons, ...rest }: Screen): Pick<Profile, 'layout' | 'touch'> {
  const touch = buttons.map(([button]) => button);
  if (stick?.tap) touch.push(stick.tap);
  return {
    layout: {
      ...rest,
      // The PC app changes this for profiles that move by tilt.
      teach: 'no',
      stick: stick && { ...stick, tap: stick.tap !== null },
      buttons: buttons.map(([label, hint, x, y, size]) => ({ label, hint, x, y, size })),
    },
    touch,
  };
}

/** Uses the default Xbox controls of Hades II. */
export const PROFILES: Profile[] = [
  {
    id: 'hades2-two-hands',
    name: 'Hades II: two hands',
    notes:
      'Phone sideways. Left thumb moves, right thumb attacks and dashes. ' +
      'Flick for Special. Tilt forward for Cast.',
    ...screen({
      id: 1,
      orientation: 'landscape',
      stick: { left: 0, top: 22, width: 48, height: 78, radius: 60, follow: false, tap: null },
      slide: false,
      flick: { rotation: 400, acceleration: 12 },
      buttons: [
        ['X', 'Attack', 73, 74, 30],
        ['A', 'Dash', 90, 58, 30],
        ['Y', 'Special', 73, 36, 20],
        ['B', 'Cast', 90, 24, 20],
        ['RT', 'Hex', 57, 84, 18],
        ['RB', '', 57, 56, 16],
        ['LT', '', 7, 11, 16],
        ['LB', '', 18, 11, 16],
        ['Back', '', 34, 11, 14],
        ['Start', '', 66, 11, 14],
      ],
    }),
    stick: 'left',
    tiltStick: null,
    flick: 'Y',
    tilts: [{ direction: 'forward', angle: 25, button: 'B' }],
  },
  {
    id: 'hades2-tilt-move',
    name: 'Hades II: one hand, tilt to move',
    notes:
      'Tilt to move, the way you show the phone. Thumb on the big buttons: hold Attack, ' +
      'and slide to Dash without lifting. Turn on Autofire in the game.',
    ...screen({
      id: 3,
      orientation: 'portrait',
      stick: null,
      slide: true,
      flick: null,
      buttons: [
        ['X', 'Attack', 60, 74, 38],
        ['A', 'Dash', 78, 54, 34],
        ['Y', 'Special', 29, 58, 28],
        ['B', 'Cast', 19, 76, 24],
        ['RT', 'Hex', 46, 42, 22],
        ['RB', '', 21, 40, 20],
        ['LT', '', 38, 27, 18],
        ['LB', '', 16, 27, 18],
        ['Back', '', 16, 14, 15],
        ['Start', '', 82, 14, 15],
      ],
    }),
    stick: 'left',
    tiltStick: { full: 16 },
    flick: null,
    tilts: [],
  },
  {
    id: 'hades2-one-hand',
    name: 'Hades II: one hand, thumb moves',
    notes:
      'Phone upright. Thumb moves, and a quick tap in the stick area dashes. Tilt right once to ' +
      'start attacking and again to stop. Tilt left for Special, flick for Cast. Turn on ' +
      'Autofire in the game.',
    ...screen({
      id: 2,
      orientation: 'portrait',
      stick: { left: 0, top: 46, width: 100, height: 54, radius: 36, follow: true, tap: 'A' },
      slide: false,
      // Easier than with two hands, because the thumb must stay on the screen.
      flick: { rotation: 260, acceleration: 7 },
      buttons: [
        ['A', 'Dash', 82, 38, 20],
        ['X', 'Attack', 60, 38, 20],
        ['RT', 'Hex', 38, 38, 20],
        ['RB', '', 16, 38, 20],
        ['B', 'Cast', 82, 25, 18],
        ['Y', 'Special', 60, 25, 18],
        ['LT', '', 38, 25, 18],
        ['LB', '', 16, 25, 18],
        ['Back', '', 16, 14, 15],
        ['Start', '', 82, 14, 15],
      ],
    }),
    stick: 'left',
    tiltStick: null,
    flick: 'B',
    // Measured against gravity, so with the phone leaning back 50 degrees, 18 here is a
    // wrist roll of about 29.
    tilts: [
      { direction: 'right', angle: 18, button: 'X', toggle: true },
      { direction: 'left', angle: 15, button: 'Y' },
    ],
  },
];
