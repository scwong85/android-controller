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
  steering: {
    deadZoneDeg: 2,
    /** Turn beyond neutral that gives full steering at sensitivity 1. */
    fullTurnDeg: 45,
    defaultSensitivity: 1,
    /**
     * Share of gravity that must lie in the screen plane, from 0 (flat) to 1 (upright).
     * Below this, about 20 degrees from flat, the angle is unreliable.
     */
    minUpright: 0.35,
  },
  course: {
    gates: 20,
    speed: 9,
    firstGate: 30,
    gateSpacing: 16,
    /** Largest sideways step from one gate to the next. */
    gateShift: 4,
    gateHalfWidth: 1.7,
    roadHalfWidth: 6,
    /** Closer to a cone than this counts as hitting it. */
    coneHitDistance: 0.6,
    maxHeadingDeg: 35,
    /** How quickly the scooter follows the steering. */
    headingTauMs: 80,
  },
  flick: {
    /** Degrees per second. */
    minRotation: 400,
    /** m/s², without gravity. */
    minAcceleration: 12,
    cooldownMs: 400,
    /** Rotation and acceleration peak at slightly different moments in a flick. */
    coincidenceMs: 100,
    vibrateMs: 60,
    /** How often the phone reports its strongest movement, to help with tuning. */
    reportMs: 250,
  },
  flickTest: {
    prompts: 20,
    startDelayMs: 4000,
    minGapMs: 1500,
    maxGapMs: 3500,
    promptMs: 2000,
    /** Pass criteria. */
    minDetected: 18,
    maxFalse: 2,
  },
  /** Pass criteria not listed with their own test above. */
  pass: { totalDelayMs: 100, driftDeg: 10, driftSeconds: 120 },
  gamepad: {
    phoneUrl: 'https://scwong85.github.io/android-controller/gamepad/phone/index.html',
    /** The phone repeats its state this often when nothing changes. */
    heartbeatMs: 50,
    /** Release everything when the phone goes quiet for this long. */
    silenceMs: 300,
    /** How often the PC app refreshes the virtual pad. */
    refreshMs: 8,
    stickDeadZone: 0.12,
    /** How long a flick or a tap on the stick presses its button. */
    flickPressMs: 100,
    /** A touch on the stick shorter and stiller than this is a tap. */
    tapMs: 200,
    tapMovePx: 12,
    buzzMs: 25,
    /** Moving by tilt, as shares of the tilt that the user showed for a direction. */
    tiltDeadShare: 0.2,
    tiltFullShare: 0.6,
    /** A shown tilt must be at least this many degrees. */
    minTaughtTilt: 8,
    /** Ignore tilt changes this long after a flick, which tilts the phone too. */
    flickFreezeMs: 300,
    /** A tilt must last this long, so that the start of a flick does not count. */
    tiltDwellMs: 60,
    /** A tilt ends below this share of its starting angle. */
    tiltRelease: 0.6,
  },
  mock: { frequencyHz: 60, flickEveryMs: 2500 },
} as const;
