import { calculateAngle } from '../../utils/mathUtils';
import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'hammer_curls',
  name: 'Hammer Curls',
  description: 'Build stronger forearms and brachialis with neutral-grip hammer curls.',
  icon: '🔨',
  color: '#ec4899',
  tagline: 'Forearms & brachialis',
};

const ELBOW_EXTENDED = 160;
const ELBOW_FLEXED = 50;
const SHOULDER_SWAY_MAX = 0.015;

export class HammerCurlTracker extends BaseExerciseTracker {
  readonly info = INFO;

  private minElbowAngleThisRep = 180;
  private entryShoulderY = 0;

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, elbow, wrist } = refs;
    const elbowAngle = calculateAngle(shoulder, elbow, wrist);

    // Layer 1: NOT_IN_POSITION — arms should be below shoulders, not overhead
    if (wrist.y < shoulder.y - 0.05) {
      this.currentError = 'NOT_IN_POSITION';
      this.statusText = 'Keep your elbows down for hammer curls!';
      this.resetFSM();
      return this.getOutput();
    }

    if (this.currentError === 'NOT_IN_POSITION') {
      this.currentError = 'NONE';
    }

    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Stand straight, arms at your sides.';
        if (elbowAngle > ELBOW_EXTENDED) {
          this.transitionTo('DOWN');
          this.statusText = 'Ready! Curl those weights up.';
        }
        break;

      case 'DOWN':
        if (elbowAngle < 145) {
          this.entryShoulderY = shoulder.y;
          this.minElbowAngleThisRep = elbowAngle;
          this.transitionTo('CURLING_UP');
          this.statusText = 'Curl up...';
        }
        break;

      case 'CURLING_UP':
        // Track min angle
        if (elbowAngle < this.minElbowAngleThisRep) {
          this.minElbowAngleThisRep = elbowAngle;
        }

        // Form check: body swaying?
        if (timeInState > 300 && Math.abs(shoulder.y - this.entryShoulderY) > SHOULDER_SWAY_MAX) {
          this.currentError = 'NOT_IN_POSITION';
          this.statusText = 'Stop swinging! Keep your elbows pinned.';
          this.resetFSM();
          return this.getOutput();
        }

        if (elbowAngle <= ELBOW_FLEXED) {
          this.transitionTo('TOP_LOCK');
          this.statusText = 'Squeeze! Then lower slowly.';
        } else if (elbowAngle > ELBOW_EXTENDED) {
          // Went back to straight without curling — partial
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Curl all the way up!';
          this.transitionTo('DOWN');
        }
        break;

      case 'TOP_LOCK':
        if (elbowAngle > 80) {
          this.transitionTo('CURLING_DOWN');
          this.statusText = 'Lowering... Control it!';
        }
        break;

      case 'CURLING_DOWN':
        if (elbowAngle > ELBOW_EXTENDED) {
          this.reps += 1;
          this.transitionTo('DOWN');
          this.statusText = 'Solid rep! Keep going!';
          this.currentError = 'NONE';
        } else if (elbowAngle < this.minElbowAngleThisRep && timeInState > 300) {
          // Started curling again without going down — incomplete
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Full range of motion! Go all the way down.';
          this.transitionTo('DOWN');
        }
        break;
    }

    return this.getOutput();
  }
}
