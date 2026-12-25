# Phone Motion Controller Test

Instructions for Claude Code. Save this file as `PLAN.md` in the root of an empty repo.

## Goal

Find out whether an old Android phone feels good enough as a motion controller for a browser game.

This is a feasibility test. Keep it small and easy to throw away. If it passes, the controller code moves into a three.js game as an optional input, so keep that part separate from the test scene.

**Not in scope:** iPhone support, several controllers, accounts, a backend, position tracking, polished art.

## How to work

- Build one milestone at a time. Stop at the end of each one, say what to test on the real phone, and wait for the results.
- Do not start the next milestone until the user confirms the current one.
- Real sensors, pairing and feel can only be tested by the user. Never report them as working based on mock data.
- Every threshold below is a starting value. Keep them together in `src/shared/config.ts`.
- Ask before adding a dependency that is not listed here.

## Stack

- TypeScript and Vite, with two HTML entry points
- three.js for the PC scene
- PeerJS for pairing, using its free public broker
- `qrcode` for the QR code
- Vitest for the maths and flick detection
- GitHub Pages for hosting, deployed by GitHub Actions

Use a relative Vite `base` so the site works under a repo subpath.

## Structure

```
index.html              PC game page
controller.html         phone page
src/shared/config.ts    all tunable values
src/shared/protocol.ts  message types, encode and decode
src/shared/pose.ts      orientation maths, no DOM code
src/controller/         sensors, flick detection, phone UI
src/game/               pairing, scene, metrics, mini-tests
tests/
```

## Architecture

```
Phone (controller.html)               PC (index.html)
sensors -> quaternion   --- pose --->  smoothing -> scene
flick, buttons          -- events -->  game actions
echo                    <--- ping ---  delay measurement
```

### Pairing

1. The PC page creates a random, unguessable peer ID.
2. It shows a QR code linking to `controller.html#<peerId>`, built from the page's own URL.
3. The phone opens the link, shows a Start button and connects when it is tapped.
4. The PC accepts one controller at a time. After a disconnect, the phone can reconnect without a new QR code.

### Two channels

| Channel | Carries | Delivery |
|---|---|---|
| events | buttons, flicks, recenter | reliable, ordered |
| pose | orientation, ping and echo | unordered, no retransmits |

Use the normal PeerJS connection for events.

PeerJS's `reliable: false` option may only turn off ordering and still retransmit lost packets. Check the installed version. If so, create the pose channel on the underlying `RTCPeerConnection`, on both sides, once the connection opens:

```ts
conn.peerConnection.createDataChannel('pose', {
  negotiated: true, id: 100, ordered: false, maxRetransmits: 0,
});
```

- Give each pose packet a sequence number, and drop any packet older than the latest one.
- Skip sending when `bufferedAmount` shows a backlog. A fresh pose is worth more than a complete history.
- Send binary data: sequence number, phone timestamp, quaternion.

### Orientation

- Prefer `RelativeOrientationSensor` at 60 Hz with `referenceFrame: 'device'`. It avoids the magnetometer, so nearby metal does not disturb it.
- Fall back to the `deviceorientation` event. Build its quaternion from alpha, beta and gamma with Euler order `ZXY`: `new Euler(beta, gamma, alpha, 'ZXY')`, in radians.
- Both give a device-to-world rotation with Z up. Rotate by -90 degrees around X to get three.js's Y-up world.
- Device axes are X right, Y towards the top edge, Z out of the screen. Build the phone model with the same axes.

**Recenter resets heading only,** so that tilt stays true to gravity:

1. Rotate the vector `(0, 1, -1)` by the Y-up orientation. This gives a usable forward direction whether the phone is flat or upright.
2. Drop the vertical part, then `yaw0 = atan2(-f.x, -f.z)`.
3. Display orientation = rotation of `-yaw0` around Y, multiplied by the Y-up orientation.

### Smoothing

Slerp towards the latest pose with a factor of `1 - exp(-dt / tau)`, so it behaves the same at any frame rate. `tau` is a slider from 0 to 150 ms. At 0, apply the pose directly.

## Milestones

### 1. Sensor check

Build `controller.html` with a Start button, then show:

- which sensor source is in use
- live orientation values
- actual updates per second, and the longest gap in the last 5 seconds
- whether a gyroscope is present

Show a clear message if the page is not on HTTPS, a sensor is missing, or access is blocked. Set up the GitHub Pages deployment in this milestone, because the phone needs it.

**Gate:** gyroscope present and about 50 or more updates per second. If this fails, stop and discuss it with the user.

### 2. Connection

Add pairing, the QR code and both channels. On the PC, show:

- connection state
- median and 95th percentile round trip, from 5 pings per second
- pose packets received per second, and lost packets
- the selected ICE candidate type, to confirm that traffic stays on the local network

On the phone, request a screen wake lock and request it again when the page becomes visible.

**Gate:** pairing works by scanning, and median round trip is under 30 ms.

### 3. Rotation

Add the three.js scene with a phone model that follows the real one. Add the Recenter button on the phone and the smoothing slider on the PC.

**Gate:** all three axes turn the correct way, recenter works, and movement feels connected to the hand.

### 4. Mini-tests

**Steering:** a simple scooter drives forward through cones.

- Hold the phone sideways like a steering wheel.
- Take the steering angle from the direction of gravity within the screen plane, relative to a neutral angle set at the start. This does not drift.
- This angle becomes unreliable when the phone lies nearly flat. Hold the last value and show a hint.
- Add a small dead zone and a sensitivity setting.

**Tossing:** flick the phone to throw a parcel at a target.

- Detect flicks on the phone, using `devicemotion` rotation rate and acceleration without gravity.
- Start with rotation above 400 degrees per second, acceleration above 12 m/s², and a 400 ms cooldown.
- Vibrate briefly on a detected throw.
- Add a test mode that counts 20 prompted flicks and any false throws in between.

### 5. Results

Add a button that copies the measurements as Markdown, and write `RESULTS.md` with the user's findings.

## Pass criteria

These are starting targets, not fixed standards.

| Check | Target | How to measure |
|---|---|---|
| Sensor updates | about 50+ per second | on-screen counter |
| Network round trip | median under 30 ms | on-screen counter |
| Total delay | under about 100 ms | film phone and monitor together in slow motion, count frames |
| Drift | under 10 degrees in 2 minutes | mark a spot, recenter there, play for 2 minutes, return the phone to the spot |
| Flicks | 18 of 20 detected, at most 2 false | flick test mode |

**Decision**

- Everything passes: move the controller code into the game as an optional input.
- Steering passes but flicking fails: keep tilt, and throw with a button.
- Delay fails: check the Wi-Fi first, then try a second phone before dropping the idea.

## Development and testing

**Mock controller:** `controller.html?mock=1` sends generated movement, so that pairing and the scene can be tested without a phone. Label it clearly on screen.

**Unit tests:** cover the orientation conversion, heading-only recenter, stale packet handling and flick detection. Include known poses: flat, upright, and turned 90 degrees.

**Trying it on the phone:** Chrome gives motion data only to secure pages, so `http://192.168.x.x` will not work. Use one of these:

1. GitHub Pages. On a free GitHub plan the repo must be public.
2. USB, for faster changes. With USB debugging on, run `adb reverse tcp:5173 tcp:5173`, then open the page through `http://localhost:5173` on both devices. Pose data still travels over Wi-Fi.

**Cloud sessions:** the environment needs npm access, and it cannot reach the phone. Use GitHub Pages for phone tests there.

## Known risks

- Guest networks and some routers block devices from reaching each other. Detect a failed connection within 10 seconds and suggest this cause.
- The public PeerJS broker can be down. Show that as a separate error from a blocked network.
- An old phone may send updates unevenly. That is why the longest gap is shown as well as the average.
- A flicked phone can fly out of the hand. Show a reminder to use a strap or a firm grip before the flick test.

## First prompt

Paste this into Claude Code:

> Read PLAN.md. Build milestone 1 only, including the GitHub Pages deployment. Run the build and tests, then stop and tell me exactly what to check on my phone. Do not start milestone 2 until I send you the results.
