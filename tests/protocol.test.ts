import { describe, expect, it } from 'vitest';
import { decodeControllerEvent, decodeHostEvent, decodePacket, encodePacket } from '../src/shared/protocol';

describe('packets', () => {
  it('keeps a pose intact', () => {
    const pose = { type: 'pose', seq: 70000, time: 1234.5, q: [0.5, -0.5, 0.25, 1] } as const;
    expect(decodePacket(encodePacket({ ...pose, q: [...pose.q] }))).toEqual(pose);
  });

  it('keeps pings and echoes intact', () => {
    for (const type of ['ping', 'echo'] as const) {
      const packet = { type, id: 7, time: 99.25 };
      expect(decodePacket(encodePacket(packet))).toEqual(packet);
    }
  });

  it('rejects malformed data', () => {
    const pose = encodePacket({ type: 'pose', seq: 1, time: 1, q: [0, 0, 0, 1] });
    const badNumber = encodePacket({ type: 'pose', seq: 1, time: 1, q: [NaN, 0, 0, 1] });
    for (const bad of ['text', null, new ArrayBuffer(0), new ArrayBuffer(13), pose.slice(0, 20), badNumber]) {
      expect(decodePacket(bad)).toBeNull();
    }
  });
});

describe('decodeControllerEvent', () => {
  it('accepts known events and ignores anything else', () => {
    expect(decodeControllerEvent({ type: 'hello', mock: true })).toEqual({ type: 'hello', mock: true });
    expect(decodeControllerEvent({ type: 'hello' })).toEqual({ type: 'hello', mock: false });
    expect(decodeControllerEvent({ type: 'recenter' })).toEqual({ type: 'recenter' });
    for (const bad of [null, undefined, 'hello', {}, { type: 'other' }]) {
      expect(decodeControllerEvent(bad)).toBeNull();
    }
  });
});

describe('motion and mode events', () => {
  it('checks their contents', () => {
    const motion = { type: 'motion', rotation: 500, acceleration: 14 };
    expect(decodeControllerEvent(motion)).toEqual(motion);
    expect(decodeControllerEvent({ ...motion, rotation: 'fast' })).toBeNull();
    expect(decodeHostEvent({ type: 'mode', mode: 'toss' })).toEqual({ type: 'mode', mode: 'toss' });
    expect(decodeHostEvent({ type: 'mode', mode: 'other' })).toBeNull();
    expect(decodeHostEvent({ type: 'busy' })).toEqual({ type: 'busy' });
    expect(decodeHostEvent(null)).toBeNull();
  });
});
