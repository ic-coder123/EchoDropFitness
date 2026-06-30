import { calculateAngle } from '../../utils/mathUtils';
import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'pushups',
  name: 'Pushups',
  description: 'Master the ultimate bodyweight exercise for chest, shoulders and triceps.',
  icon: '💪',
  color: '#3b82f6',
};

// Thresholds
const ELBOW_EXTENDED = 155;
const ELBOW_FLEXED = 95;
const BACK_STRAIGHT_THRESHOLD = 145;
const WRIST_ABOVE_SHOULDER_BUFFER = 0.02;
const POSITION_CHECK_VISIBILITY = 0.35;
const SHOULDER_DESCENT_MIN = 0.02;
const WRIST_STABILITY_MAX = 0.04;

export class PushUpTracker extends BaseExerciseTracker {
  readonly info = INFO;

  private minElbowAngleThisRep = 180;
  private entryShoulderY = 0;
  private entryWristY = 0;

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, elbow, wrist, hip, knee } = refs;
    const elbowAngle = calculateAngle(shoulder, elbow, wrist);

    // ---- Layer 1: Wrist above shoulder? (overhead waving) ----
    if (
      shoulder && wrist &&
      (shoulder.visibility ?? 0) >= POSITION_CHECK_VISIBILITY &&
      (wrist.visibility ?? 0) >= POSITION_CHECK_VISIBILITY
    ) {
      if (wrist.y < shoulder.y - WRIST_ABOVE_SHOULDER_BUFFER) {
        this.currentError = 'NOT_IN_POSITION';
        this.statusText = 'Hands go on the floor, not in the air!';
        this.resetFSM();
        return this.getOutput();
      }
    }

    if (this.currentError === 'NOT_IN_POSITION') {
      this.currentError = 'NONE';
    }

    // ---- Back alignment check ----
    if (hip && knee && (hip.visibility ?? 0) >= 0.4 && (knee.visibility ?? 0) >= 0.4) {
      const backAngle = calculateAngle(shoulder, hip, knee);
      if (backAngle < BACK_STRAIGHT_THRESHOLD) {
        if (this.state !== 'IDLE') {
          this.currentError = 'BACK_ARCHED';
          this.statusText = 'Keep your back straight!';
          this.resetFSM();
          return this.getOutput();
        }
      } else if (this.currentError === 'BACK_ARCHED') {
        this.currentError = 'NONE';
      }
    }

    // ---- State Machine ----
    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Get into UP position (arms straight)';
        if (elbowAngle > ELBOW_EXTENDED) {
          this.transitionTo('UP');
          this.statusText = 'Form locked! Start descending.';
        }
        break;

      case 'UP':
        if (elbowAngle < 140) {
          this.entryShoulderY = shoulder.y;
          this.entryWristY = wrist.y;
          this.minElbowAngleThisRep = elbowAngle;
          this.transitionTo('DESCENDING');
          this.statusText = 'Descending...';
        }
        break;

      case 'DESCENDING':
        // Biomechanical Signature Check
        if (timeInState > 300) {
          const shoulderDescended = (shoulder.y - this.entryShoulderY) > SHOULDER_DESCENT_MIN;
          const wristStable = Math.abs(wrist.y - this.entryWristY) < WRIST_STABILITY_MAX;
          if (!shoulderDescended || !wristStable) {
            this.currentError = 'NOT_IN_POSITION';
            this.statusText = !shoulderDescended
              ? 'Your body needs to go down, not just your arms!'
              : 'Keep your hands planted on the floor!';
            this.resetFSM();
            return this.getOutput();
          }
        }

        if (elbowAngle < this.minElbowAngleThisRep) {
          this.minElbowAngleThisRep = elbowAngle;
        }

        if (elbowAngle <= ELBOW_FLEXED) {
          this.transitionTo('BOTTOM_LOCK');
          this.statusText = 'Bottom lock reached! Push up!';
        } else if (elbowAngle > ELBOW_EXTENDED) {
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Go lower next time!';
          this.transitionTo('UP');
        }
        break;

      case 'BOTTOM_LOCK':
        if (elbowAngle > 105) {
          this.transitionTo('ASCENDING');
          this.statusText = 'Ascending...';
        }
        break;

      case 'ASCENDING':
        if (elbowAngle > ELBOW_EXTENDED) {
          this.reps += 1;
          this.transitionTo('UP');
          this.statusText = 'Perfect rep! Keep it up!';
          this.currentError = 'NONE';
        } else if (elbowAngle < this.minElbowAngleThisRep + 10 && timeInState > 3000) {
          this.statusText = 'Stay strong! Push through!';
        }
        break;
    }

    return this.getOutput();
  }
}
