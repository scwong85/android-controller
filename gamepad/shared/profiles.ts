import type { TouchButton, TouchLayout } from '../../src/shared/protocol';
import type { PadButton, Profile } from './mapping';

type Placed = [button: PadButton, hint: string, x: number, y: number, size: number];

/** Builds the layout and its button mapping together, so they cannot get out of step. */
function screen(
  id: number,
  orientation: TouchLayout['orientation'],
  stick: TouchLayout['stick'],
  placed: Placed[],
): Pick<Profile, 'layout' | 'touch'> {
  const buttons = placed.map(([label, hint, x, y, size]): TouchButton => ({ label, hint, x, y, size }));
  return { layout: { id, orientation, stick, buttons }, touch: placed.map(([button]) => button) };
}

/** Uses the default Xbox controls of Hades II. */
export const PROFILES: Profile[] = [
  {
    id: 'hades2-two-hands',
    name: 'Hades II: two hands',
    notes:
      'Phone sideways. Left thumb moves, right thumb attacks and dashes. ' +
      'Flick for Special. Tilt forward for Cast.',
    ...screen(1, 'landscape', { left: 0, top: 22, width: 48, height: 78 }, [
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
    ]),
    stick: 'left',
    flick: 'Y',
    tilts: [{ direction: 'forward', angle: 25, button: 'B' }],
  },
  {
    id: 'hades2-one-hand',
    name: 'Hades II: one hand (experiment)',
    notes:
      'Phone upright. Thumb moves. Flick to dash. Tilt right and hold to attack, left for ' +
      'Special, forward for Cast. Turn on Autofire in the game.',
    ...screen(2, 'portrait', { left: 0, top: 46, width: 100, height: 54 }, [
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
    ]),
    stick: 'left',
    flick: 'A',
    // Measured against gravity, so with the phone leaning back 50 degrees, 18 here is a
    // wrist roll of about 29.
    tilts: [
      { direction: 'right', angle: 18, button: 'X' },
      { direction: 'left', angle: 18, button: 'Y' },
      { direction: 'forward', angle: 30, button: 'B' },
    ],
  },
];
