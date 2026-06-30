import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'crunches',
  name: 'Crunches',
  description: 'Engage your core with controlled, high-quality crunch movements.',
  icon: '🔥',
  color: '#ef4444',
  tagline: 'Core engagement',
};

const CRUNCH_DEPTH = 0.06;

export class CrunchTracker extends BaseExerciseTracker {
  readonly info = INFO;

  protected sideSelectionIndices(): number[] {
    return [
      23, 24, // hips
      25, 26, // knees
      27, 28, // ankles
    ];
  }

  protected requiredLandmarkIndices(): number[] {
    return [
      11, 12, // shoulders
      23, 24, // hips
      25, 26, // knees
    ];
  }

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, hip } = refs;
    const crunchDepth = shoulder.y - hip.y; // positive = shoulder below hip
    const isCrunched = crunchDepth > CRUNCH_DEPTH;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Lay flat, hands behind head.';
        if (isCrunched) {
          this.transitionTo('FLEXED');
          this.statusText = 'Crunching...';
        }
        break;

      case 'FLEXED':
        if (!isCrunched && crunchDepth < -0.02) {
          this.transitionTo('EXTENDED');
          this.reps += 1;
          this.statusText = 'Good rep! Keep breathing.';
          this.currentError = 'NONE';
        } else if (isCrunched && Date.now() - this.stateEntryTime > 3000) {
          this.statusText = 'Lower back down to complete the rep.';
        }
        break;

      case 'EXTENDED':
        if (isCrunched) {
          this.transitionTo('FLEXED');
          this.statusText = 'Crunching...';
        }
        break;
    }

    return this.getOutput();
  }
}
