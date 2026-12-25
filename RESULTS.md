# Results

Tested on a OnePlus Nord with Chrome. Figures come from the user's phone and PC, never from mock data. Where the user gave no figure, this says so.

## Pass criteria

| Check | Target | Result | Pass |
|---|---|---|---|
| Sensor updates | about 50+ per second | 59 per second | Yes |
| Network round trip | median under 30 ms | 7.3 ms | Yes |
| Total delay | under about 100 ms | Not measured. The user could not film it, and judged the delay acceptable by feel | By feel only |
| Drift | under 10 degrees in 2 minutes | 1.0 degrees after 65 s | Likely: well under the limit, but a shorter test than planned |
| Flicks | 18 of 20 detected, at most 2 false | 20 of 20 detected, 0 false | Yes |

Measured with version 69f7b93. The drift figure was reported separately from the copied report.

## Other findings

- The phone has a gyroscope, and Chrome offers `RelativeOrientationSensor`, so the fallback was not needed.
- Best steering run: 20 of 20 gates clean, no cones hit, at sensitivity 1.0.
- Smoothing was at its default of 30 ms.
- The 95th percentile round trip was 37.7 ms, and 17.9 ms in an earlier session. The longest gap at the PC was 73.7 ms, and 48 ms earlier. So there are occasional short hitches, though the median is steady.
- No packets were lost, out of 9994.
- The connection was direct over the local network (prflx / host).
- The wake lock kept the screen on.
- All three rotation axes were correct, and recenter worked.
- The flick thresholds need no change for this phone and user: 400 degrees per second, 12 m/s² and a 400 ms cooldown.

## Decision

**Go ahead: move the controller into the game as an optional input.** Sensor rate, round trip and flicks meet their targets, and the user reports everything working as intended.

Two points are accepted rather than proven: total delay was judged by feel, and drift was measured for about half the planned time. If the game ever feels laggy, film the total delay first.

## What to move into the game

- Phone page: `controller.html` and `src/controller/`
- Shared by both sides: `src/shared/`
- PC side: `src/game/host.ts`, `src/game/metrics.ts` and `src/game/pose-tracker.ts`

The rest of `src/game/` is test scenery and can be thrown away. The game would use `ControllerHost` for the connection, `PoseTracker` for orientation, `SteeringInput` for steering, and the `flick` event for throwing.
