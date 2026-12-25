import { Quaternion } from 'three';
import { config } from '../shared/config';
import { anglesToQuaternion } from '../shared/pose';

export type SourceName = 'RelativeOrientationSensor' | 'deviceorientation';
/** `missing`: no such hardware or API. `blocked`: refused by the browser. `silent`: no data. */
export type SensorFailure = 'missing' | 'blocked' | 'silent';
export type GyroState = 'present' | SensorFailure;

type Stop = () => void;

interface Attempt {
  onData: () => void;
  onFail: (reason: SensorFailure) => void;
}

function classify(error: unknown): SensorFailure {
  const name = (error as { name?: string } | null)?.name;
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : 'missing';
}

/** Runs a Generic Sensor. Fails at most once, and never after `stop`. */
function runSensor<T extends GenericSensor>(
  create: () => T,
  onReading: (sensor: T) => void,
  onFail: (reason: SensorFailure) => void,
): Stop {
  let sensor: T;
  try {
    sensor = create();
  } catch (error) {
    onFail(classify(error));
    return () => {};
  }
  const reading = () => onReading(sensor);
  const failed = (event: Event) => {
    stop();
    onFail(classify((event as GenericSensorErrorEvent).error));
  };
  const stop = () => {
    sensor.removeEventListener('reading', reading);
    sensor.removeEventListener('error', failed);
    sensor.stop();
  };
  sensor.addEventListener('reading', reading);
  sensor.addEventListener('error', failed);
  sensor.start();
  return stop;
}

/** Adds the "nothing arrived in time" failure to an attempt. */
function withTimeout(start: (attempt: Attempt) => Stop, attempt: Attempt): Stop {
  let settled = false;
  let stopSource: Stop = () => {};
  const timer = setTimeout(() => {
    stopSource();
    fail('silent');
  }, config.sensor.firstReadingTimeoutMs);
  const fail = (reason: SensorFailure) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    attempt.onFail(reason);
  };
  stopSource = start({
    onData: () => {
      clearTimeout(timer);
      attempt.onData();
    },
    onFail: fail,
  });
  return () => {
    settled = true;
    clearTimeout(timer);
    stopSource();
  };
}

export interface OrientationHandlers {
  /** Device-to-world rotation, Z up. The quaternion is reused between calls. */
  onPose: (q: Quaternion) => void;
  onSource: (source: SourceName) => void;
  /** Every source failed, or the one in use stopped working. */
  onFail: (reason: SensorFailure) => void;
}

/** Streams orientation from the best source available. */
export function startOrientation(handlers: OrientationHandlers): Stop {
  const q = new Quaternion();
  let active: SourceName | null = null;
  let stopCurrent: Stop = () => {};
  let stopped = false;

  const deliver = (source: SourceName) => {
    if (active !== source) {
      active = source;
      handlers.onSource(source);
    }
    handlers.onPose(q);
  };

  const useEvent = (sensorFailure: SensorFailure) => {
    if (stopped) return;
    stopCurrent = withTimeout(
      ({ onData }) => {
        const listener = (e: DeviceOrientationEvent) => {
          // Browsers send one event of nulls when there is no hardware.
          if (e.alpha === null || e.beta === null || e.gamma === null) return;
          q.copy(anglesToQuaternion({ alpha: e.alpha, beta: e.beta, gamma: e.gamma }));
          onData();
        };
        window.addEventListener('deviceorientation', listener);
        return () => window.removeEventListener('deviceorientation', listener);
      },
      {
        onData: () => deliver('deviceorientation'),
        // The event never says why it is silent, so report the sensor's reason.
        onFail: () => handlers.onFail(sensorFailure),
      },
    );
  };

  const Sensor = window.RelativeOrientationSensor;
  if (!Sensor) {
    useEvent('silent');
  } else {
    stopCurrent = withTimeout(
      ({ onData, onFail }) =>
        runSensor(
          () => new Sensor({ frequency: config.sensor.frequencyHz, referenceFrame: 'device' }),
          (sensor) => {
            if (!sensor.quaternion) return;
            q.fromArray(sensor.quaternion);
            onData();
          },
          onFail,
        ),
      // Deferred, so a synchronous failure cannot overwrite the new `stopCurrent`.
      {
        onData: () => deliver('RelativeOrientationSensor'),
        onFail: (reason) => queueMicrotask(() => useEvent(reason)),
      },
    );
  }

  return () => {
    stopped = true;
    stopCurrent();
  };
}

/** Finds out whether there is a gyroscope, then stops listening. */
export function detectGyroscope(): Promise<GyroState> {
  return new Promise((resolve) => {
    let sensorFailure: SensorFailure = 'silent';
    let stopSensor: Stop = () => {};
    const finish = (state: GyroState) => {
      clearTimeout(timer);
      window.removeEventListener('devicemotion', onMotion);
      stopSensor();
      resolve(state);
    };
    // Second opinion: rotation rates are null when there is no gyroscope.
    const onMotion = (e: DeviceMotionEvent) => {
      if (typeof e.rotationRate?.alpha === 'number') finish('present');
    };
    const timer = setTimeout(() => finish(sensorFailure), config.sensor.firstReadingTimeoutMs);
    window.addEventListener('devicemotion', onMotion);

    const Gyro = window.Gyroscope;
    if (Gyro) {
      stopSensor = runSensor(
        () => new Gyro({ frequency: config.sensor.frequencyHz }),
        () => finish('present'),
        (reason) => (sensorFailure = reason),
      );
    }
  });
}
