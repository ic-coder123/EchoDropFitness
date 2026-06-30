import { calculateAngle } from '../../utils/mathUtils';
import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, LANDMARK, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'squats',
  name: 'Squats',
  description: 'Transform your lower body with perfect squat technique.',
  icon: '🦵',
  color: '#f97316',
};

// Squat thresholds (angles in degrees, positions in normalized coords)
const KNEE_STRAIGHT = 160;     // Above this = legs straight (STANDING)
const KNEE_FLEXED = 100;       // Below this = parallel / deep enough (BOTTOM_LOCK)
const BACK_TOO_LEAN = 125;     // shoulder-hip-knee angle below this = leaning forward
const MIN_HIP_DROP = 0.04;     // hip.y must drop by at least this during descent

export class SquatTracker extends BaseExerciseTracker {
  readonly info = INFO;

  // Track hip/knee/ankle for side selection (arm-indepedent)
  protected sideSelectionIndices(): number[] {
    return [
      LANDMARK.LEFT_HIP, LANDMARK.RIGHT_HIP,
      LANDMARK.LEFT_KNEE, LANDMARK.RIGHT_KNEE,
      LANDMARK.LEFT_ANKLE, LANDMARK.RIGHT_ANKLE,
    ];
  }

  // Require hip, knee, ankle + shoulder for back-angle check
  protected requiredLandmarkIndices(): number[] {
    return [
      LANDMARK.LEFT_HIP, LANDMARK.RIGHT_HIP,
      LANDMARK.LEFT_KNEE, LANDMARK.RIGHT_KNEE,
      LANDMARK.LEFT_ANKLE, LANDMARK.RIGHT_ANKLE,
      LANDMARK.LEFT_SHOULDER, LANDMARK.RIGHT_SHOULDER,
    ];
  }

  // Tracking vars
  private minKneeAngleThisRep = 180;
  private entryHipY = 0;
  // @ts-ignore reserved for future knee-cave detection logic
  private _kneeCaveWarningIssued = false;

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, hip, knee, ankle } = refs;
    const kneeAngle = calculateAngle(hip, knee, ankle);
    const backAngle = shoulder && hip && knee
      ? calculateAngle(shoulder, hip, knee)
      : 180;

    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Stand upright to begin.';
        if (kneeAngle > KNEE_STRAIGHT && backAngle > BACK_TOO_LEAN) {
          this.transitionTo('STANDING');
          this.statusText = 'Good stance! Start descending.';
        }
        break;

      case 'STANDING':
        if (kneeAngle < 150) {
          this.entryHipY = hip.y;
          this.minKneeAngleThisRep = kneeAngle;
          this._kneeCaveWarningIssued = false;
          this.transitionTo('DESCENDING');
          this.statusText = 'Descending... Keep your chest up.';
        }
        break;

      case 'DESCENDING':
        // Track min knee angle for depth check
        if (kneeAngle < this.minKneeAngleThisRep) {
          this.minKneeAngleThisRep = kneeAngle;
        }

        // Form check: leaning forward?
        if (backAngle < BACK_TOO_LEAN && timeInState > 400) {
          this.currentError = 'NOT_IN_POSITION';
          this.statusText = 'Chest up! Don\'t lean forward.';
          this.resetFSM();
          return this.getOutput();
        }

        // Hip must actually drop (like shoulder must descend for push-ups)
        if (timeInState > 400 && (hip.y - this.entryHipY) < MIN_HIP_DROP) {
          this.currentError = 'NOT_IN_POSITION';
          this.statusText = 'You need to actually squat down!';
          this.resetFSM();
          return this.getOutput();
        }

        // Hit depth?
        if (kneeAngle <= KNEE_FLEXED) {
          this.transitionTo('BOTTOM_LOCK');
          this.statusText = 'Depth reached! Drive up!';
        } else if (kneeAngle > KNEE_STRAIGHT) {
          // Came back up without going deep enough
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
