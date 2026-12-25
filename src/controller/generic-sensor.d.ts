/** The parts of the Generic Sensor API used here. TypeScript's DOM library lacks them. */
interface GenericSensorOptions {
  frequency?: number;
  referenceFrame?: 'device' | 'screen';
}

interface GenericSensor extends EventTarget {
  start(): void;
  stop(): void;
}

interface GenericSensorErrorEvent extends Event {
  readonly error: DOMException;
}

interface RelativeOrientationSensor extends GenericSensor {
  readonly quaternion: [number, number, number, number] | null;
}

interface Window {
  RelativeOrientationSensor?: new (options?: GenericSensorOptions) => RelativeOrientationSensor;
  Gyroscope?: new (options?: GenericSensorOptions) => GenericSensor;
}
