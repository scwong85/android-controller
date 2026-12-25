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
    /** Round trips older than this are left out of the median and 95th percentile. */
    pingWindowMs: 10000,
    /** How often to look up the selected ICE candidate. */
    routeRefreshMs: 1000,
  },
  link: {
    /** Limit for reaching the broker, and again for reaching the other device. */
    connectTimeoutMs: 10000,
    pingIntervalMs: 200,
    /** With no data for this long, treat the other side as gone. */
    silenceMs: 5000,
    brokerRetryMs: 3000,
    /** Skip a pose while more than this is waiting to be sent. */
    maxBufferedBytes: 128,
    /** Milestone 2 gate. */
    targetRoundTripMs: 30,
    /**
     * STUN only. PeerJS's default TURN servers would hide a blocked local
     * network by sending the data over the internet.
     */
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[],
  },
  smoothing: {
    /** Time constant. 0 applies each pose directly. */
    defaultTauMs: 30,
    maxTauMs: 150,
    stepMs: 5,
  },
  mock: { frequencyHz: 60 },
} as const;
