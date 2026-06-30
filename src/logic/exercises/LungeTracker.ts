import { calculateAngle } from '../../utils/mathUtils';
import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'lunges',
  name: 'Lunges',
  description: 'Build unilateral leg strength and balance with perfect lunge form.',
  icon: '🦿',
  color: '#8b5cf6',
  tagline: 'Unilateral leg work',
};

const KNEE_STRAIGHT = 160;
const KNEE_FLEXED = 100;
const MIN_HIP_DROP = 0.04;

export class LungeTracker extends BaseExerciseTracker {
  readonly info = INFO;

  private minKneeAngleThisRep = 180;
  private entryHipY = 0;

  protected sideSelectionIndices(): number[] {
    return [
      23, 24, // hips
      25, 26, // knees
      27, 28, // ankles
    ];
  }

  protected requiredLandmarkIndices(): number[] {
    return [
      23, 24, // hips
      25, 26, // knees
      27, 28, // ankles
      11, 12, // shoulders
    ];
  }

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { hip, knee, ankle } = refs;
    const kneeAngle = calculateAngle(hip, knee, ankle);

    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Stand upright to begin.';
        if (kneeAngle > KNEE_STRAIGHT) {
          this.transitionTo('STANDING');
          this.statusText = 'Step forward and lower into a lunge.';
        }
        break;

      case 'STANDING':
        if (kneeAngle < 150) {
          this.entryHipY = hip.y;
          this.minKneeAngleThisRep = kneeAngle;
          this.transitionTo('DESCENDING');
          this.statusText = 'Descending... Keep your chest up.';
        }
        break;

      case 'DESCENDING':
        if (kneeAngle < this.minKneeAngleThisRep) {
          this.minKneeAngleThisRep = kneeAngle;
        }

        if (timeInState > 400 && (hip.y - this.entryHipY) < MIN_HIP_DROP) {
          this.currentError = 'NOT_IN_POSITION';
          this.statusText = 'You need to actually lunge down!';
          this.resetFSM();
          return this.getOutput();
        }

        if (kneeAngle <= KNEE_FLEXED) {
          this.transitionTo('BOTTOM_LOCK');
          this.statusText = 'Depth reached! Drive back up.';
        } else if (kneeAngle > KNEE_STRAIGHT) {
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Go deeper next time!';
          this.transitionTo('STANDING');
        }
        break;

      case 'BOTTOM_LOCK':
        if (kneeAngle > 110) {
          this.transitionTo('ASCENDING');
          this.statusText = 'Ascending...';
        }
        break;

      case 'ASCENDING':
        if (kneeAngle > KNEE_STRAIGHT) {
          this.reps += 1;
          this.transitionTo('STANDING');
          this.statusText = 'Good rep! Keep going!';
          this.currentError = 'NONE';
        } else if (
          kneeAngle < this.minKneeAngleThisRep + 10 &&
          timeInState > 4000
        ) {
          this.statusText = 'Push through! Almost there!';
        }
        break;
    }

    return this.getOutput();
  }
}
