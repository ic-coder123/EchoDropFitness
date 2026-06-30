import { calculateAngle } from '../../utils/mathUtils';
import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'overhead_press',
  name: 'Overhead Press',
  description: 'Build serious shoulder strength with strict pressing mechanics.',
  icon: '🏋️',
  color: '#f59e0b',
  tagline: 'Shoulder power',
};

const ELBOW_STRAIGHT = 160;
const ELBOW_BENT = 110;
const ARM_UP_THRESHOLD = 0.06;

export class OverheadPressTracker extends BaseExerciseTracker {
  readonly info = INFO;

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, elbow, wrist } = refs;
    const elbowAngle = calculateAngle(shoulder, elbow, wrist);
    const armIsUp = wrist.y < shoulder.y - ARM_UP_THRESHOLD;

    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Raise both arms above your head.';
        if (armIsUp && elbowAngle < ELBOW_BENT) {
          this.transitionTo('UP');
          this.statusText = 'Press straight up...';
        }
        break;

      case 'UP':
        if (elbowAngle > ELBOW_STRAIGHT && armIsUp) {
          this.transitionTo('LOCKED');
          this.statusText = 'Locked out! Lower with control.';
        } else if (!armIsUp && timeInState > 200) {
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Press all the way up! Arms overhead.';
          this.transitionTo('IDLE');
        }
        break;

      case 'LOCKED':
        if (!armIsUp && timeInState > 150) {
          this.transitionTo('DOWN');
          this.reps += 1;
          this.statusText = 'Good rep! Keep pressing.';
          this.currentError = 'NONE';
        } else if (armIsUp && timeInState > 4000) {
          this.statusText = 'Lock out and lower to complete the rep.';
        }
        break;

      case 'DOWN':
        if (armIsUp && elbowAngle < ELBOW_BENT) {
          this.transitionTo('UP');
          this.statusText = 'Press up!';
        }
        break;
    }

    return this.getOutput();
  }
}
