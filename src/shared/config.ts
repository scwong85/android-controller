/** Every tunable value lives here. All are starting values, not fixed standards. */
export const config = {
  sensor: {
    /** Requested rate for the Generic Sensor API. */
    frequencyHz: 60,
    /** Try the next source if one has delivered nothing after this long. */
    firstReadingTimeoutMs: 2000,
    /** Milestone 1 gate. */
    targetUpdatesPerSecond: 50,
  },
  stats: {
    rateWindowMs: 2000,
    gapWindowMs: 5000,
    /** How often the on-screen numbers are redrawn. */
    refreshMs: 200,
  },
} as const;
