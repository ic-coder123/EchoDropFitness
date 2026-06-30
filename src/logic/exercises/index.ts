import { ExerciseInfo, ExerciseTracker } from '../types';
import { PushUpTracker } from './PushUpTracker';
import { SquatTracker } from './SquatTracker';
import { BicepCurlTracker } from './BicepCurlTracker';
import { HammerCurlTracker } from './HammerCurlTracker';
import { OverheadPressTracker } from './OverheadPressTracker';
import { CrunchTracker } from './CrunchTracker';
import { JumpingJackTracker } from './JumpingJackTracker';
import { LungeTracker } from './LungeTracker';

const TRACKER_CLASSES = [
  PushUpTracker,
  SquatTracker,
  BicepCurlTracker,
  HammerCurlTracker,
  OverheadPressTracker,
  CrunchTracker,
  JumpingJackTracker,
  LungeTracker,
] as const satisfies (new () => ExerciseTracker)[];

const infoMap = new Map<string, ExerciseInfo>();
for (const Klass of TRACKER_CLASSES) {
  const instance = new Klass();
  infoMap.set(instance.info.id, instance.info);
}

export const EXERCISE_LIST: ExerciseInfo[] = Array.from(infoMap.values());

export function getTracker(id: string): ExerciseTracker {
  for (const Klass of TRACKER_CLASSES) {
    const instance = new Klass();
    if (instance.info.id === id) {
      return instance;
    }
  }
  return new PushUpTracker();
}

export function getExerciseInfo(id: string): ExerciseInfo | undefined {
  return infoMap.get(id);
}
