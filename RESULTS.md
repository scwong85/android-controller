# Results

Tested on a OnePlus Nord with Chrome. Figures come from the user's phone and PC, never from mock data. Where the user gave no figure, this says so.

## Pass criteria

| Check | Target | Result | Pass |
|---|---|---|---|
| Sensor updates | about 50+ per second | 59 per second | Yes |
| Network round trip | median under 30 ms | 7.0 ms | Yes |
| Total delay | under about 100 ms | No figure recorded | Open |
| Drift | under 10 degrees in 2 minutes | No figure recorded | Open |
| Flicks | 18 of 20 detected, at most 2 false | Reported as going well, no counts recorded | Reported yes |

## Other findings

- The phone has a gyroscope, and Chrome offers `RelativeOrientationSensor`, so the fallback was not needed.
- The longest gap between updates was 28 ms on the phone and 48 ms at the PC.
- The 95th percentile round trip was 17.9 ms, with 0 of 3410 packets lost.
- The connection was direct over the local network (prflx / host).
- The wake lock kept the screen on.
- All three rotation axes were correct, and recenter worked.
- The user reported that the steering and tossing tests went well. Scores, preferred sensitivity and preferred smoothing were not recorded.

## Decision

Provisional: go ahead and move the controller into the game as an optional input. Everything measured or reported so far passes. Total delay and drift still need figures before every criterion is met.

To fill the gaps, use **Record drift** in the Rotation tab and the **Results** section on the PC page, then **Copy results as Markdown**.

## What to move into the game

- Phone page: `controller.html` and `src/controller/`
- Shared by both sides: `src/shared/`
- PC side: `src/game/host.ts`, `src/game/metrics.ts` and `src/game/pose-tracker.ts`

The rest of `src/game/` is test scenery and can be thrown away. The game would use `ControllerHost` for the connection, `PoseTracker` for orientation, `SteeringInput` for steering, and the `flick` event for throwing.
