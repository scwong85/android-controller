# Phone Motion Controller Test

A small test of whether an old Android phone feels good enough as a motion controller for a browser game. See [PLAN.md](PLAN.md) for the plan and pass criteria.

**Status:** all five milestones are built. See [RESULTS.md](RESULTS.md) for the findings.

Open https://scwong85.github.io/android-controller/ on the PC and scan its QR code with the phone. Add `&mock=1` before the `#` in the phone address to send generated movement instead of sensor data.

| Milestone | Result |
|---|---|
| 1. Sensor check | Passed on a OnePlus Nord: gyroscope present, RelativeOrientationSensor, 59 updates per second, longest gap 28 ms |
| 2. Connection | Passed: round trip median 7.0 ms, 95th percentile 17.9 ms, 59 poses per second, 0 of 3410 lost, direct local route |
| 3. Rotation | Passed: all directions correct, recenter works |
| 4. Mini-tests | Passed: 20 of 20 flicks with no false throws, 20 of 20 gates clean |
| 5. Results | Go ahead: move the controller into the game as an optional input |

## Phone Gamepad

[gamepad/](gamepad/README.md) is a follow-up: a Windows app that turns the phone into a virtual Xbox controller for other games.

## Development

```
npm install
npm run dev
npm test
npm run build
```

Chrome shares motion data only with secure pages. For quick changes over USB, run `adb reverse tcp:5173 tcp:5173` and open `http://localhost:5173` on both devices. Pushing to `main` tests, builds and deploys to GitHub Pages.
