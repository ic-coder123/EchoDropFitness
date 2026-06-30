import { ExerciseInfo, ExerciseTracker } from '../types';
import { PushUpTracker } from './PushUpTracker';

/**
 * Registry of active trackers.
 *
 * Only PushUpTracker is wired to a verified FSM (src/logic/PushUpFSM.ts).
 * SquatTracker and BicepCurlTracker exist but their FSMs are not yet
 * implemented, so they are intentionally kept out of the active registry.
 * When you add a new FSM (e.g. SquatFSM), drop its tracker class in below.
 */
const TRACKER_CLASSES = [
  PushUpTracker,
] as const satisfies (new () => ExerciseTracker)[];

// Build lookup maps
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
  // Default to pushups
  return new PushUpTracker();
}

export function getExerciseInfo(id: string): ExerciseInfo | undefined {
  return infoMap.get(id);
}
