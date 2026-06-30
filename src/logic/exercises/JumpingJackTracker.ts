import { BaseExerciseTracker, LandmarkRefs } from '../BaseExerciseTracker';
import { ExerciseInfo, TrackerOutput } from '../types';

const INFO: ExerciseInfo = {
  id: 'jumping_jacks',
  name: 'Jumping Jacks',
  description: 'Boost cardio with full-body rhythmic jumping jacks.',
  icon: '⭐',
  color: '#eab308',
  tagline: 'Cardio conditioning',
};

const ARM_UP = 0.07;

export class JumpingJackTracker extends BaseExerciseTracker {
  readonly info = INFO;

  protected onUpdate(refs: LandmarkRefs): TrackerOutput {
    const { shoulder, wrist } = refs;
    const armsUp = wrist.y < shoulder.y - ARM_UP;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Jump and raise your arms!';
        if (armsUp) {
          this.transitionTo('OPEN');
          this.statusText = 'Arms up! Now jump back together.';
        }
        break;

      case 'OPEN':
        if (!armsUp) {
          this.transitionTo('CLOSED');
          this.reps += 1;
          this.statusText = 'Nice! Keep the rhythm.';
          this.currentError = 'NONE';
        } else if (Date.now() - this.stateEntryTime > 3000) {
          this.statusText = 'Bring arms down to complete the rep.';
        }
        break;

      case 'CLOSED':
        if (armsUp) {
          this.transitionTo('OPEN');
          this.statusText = 'Jump!';
        }
        break;
    }

    return this.getOutput();
  }
}
