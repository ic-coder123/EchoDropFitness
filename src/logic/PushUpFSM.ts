import { Point2D, calculateAngle } from '../utils/mathUtils';

export type PushUpState = 'IDLE' | 'UP' | 'DESCENDING' | 'BOTTOM_LOCK' | 'ASCENDING';
export type ValidationError = 'BACK_ARCHED' | 'SHORT_RANGE' | 'LOW_CONFIDENCE' | 'NOT_IN_POSITION' | 'NONE';

export interface FSMOutput {
  state: PushUpState;
  reps: number;
  error: ValidationError;
  statusText: string;
}

export class PushUpFSM {
  private state: PushUpState = 'IDLE';
  private reps: number = 0;
  private currentError: ValidationError = 'NONE';
  private statusText: string = 'Looking for form...';

  private activeSide: 'left' | 'right' | null = null;

  // Cooldown & validation tracking
  private minElbowAngleThisRep: number = 180;
  private stateEntryTime: number = Date.now();
  private entryShoulderY: number = 0; // Shoulder Y at state entry — used to detect if body is actually descending
  private entryWristY: number = 0;    // Wrist Y at state entry — used to detect if hands are moving (standing wave)

  // Threshold constants
  private static readonly ELBOW_EXTENDED = 155; // Above this, arms are straight (UP state)
  private static readonly ELBOW_FLEXED = 95;    // Below this, chest is close to floor (BOTTOM_LOCK)
  private static readonly BACK_STRAIGHT_THRESHOLD = 145; // Angle shoulder-hip-knee must be > 145 deg (allows for camera skew)
  private static readonly VISIBILITY_THRESHOLD = 0.45; // More lenient to handle side/angled cameras and deep positions

  // Body position check — prevents standing-and-waving false positives
  private static readonly WRIST_ABOVE_SHOULDER_BUFFER = 0.02; // If wrist.y is more than this above shoulder.y, hands are overhead (tightened from 0.05)
  private static readonly POSITION_CHECK_VISIBILITY = 0.35; // Minimum visibility for shoulder used in position check
  private static readonly SHOULDER_DESCENT_MIN = 0.02; // Min shoulder.y increase during descent — body sway is < 0.01, real push-ups are 0.05-0.20
  private static readonly WRIST_STABILITY_MAX = 0.04;   // Max wrist.y change allowed (hands must stay planted)

  public update(landmarks: any): FSMOutput {
    // 1. Lock onto side (left or right) to avoid mid-rep coordinate jump glitches
    if (this.state === 'IDLE' || !this.activeSide) {
      const leftVisible = (landmarks[11]?.visibility ?? 0) + (landmarks[13]?.visibility ?? 0) + (landmarks[15]?.visibility ?? 0);
      const rightVisible = (landmarks[12]?.visibility ?? 0) + (landmarks[14]?.visibility ?? 0) + (landmarks[16]?.visibility ?? 0);
      this.activeSide = leftVisible >= rightVisible ? 'left' : 'right';
    }

    const useLeft = this.activeSide === 'left';

    // Core points
    const shoulder: Point2D = useLeft ? landmarks[11] : landmarks[12];
    const elbow: Point2D = useLeft ? landmarks[13] : landmarks[14];
    const wrist: Point2D = useLeft ? landmarks[15] : landmarks[16];
    const hip: Point2D = useLeft ? landmarks[23] : landmarks[24];
    const knee: Point2D = useLeft ? landmarks[25] : landmarks[26];

    // 2. Confidence Thresholding (Required Arm joints only to track the main push-up action)
    const requiredArmPoints = [shoulder, elbow, wrist];
    const lowConfidence = requiredArmPoints.some(pt => !pt || (pt.visibility ?? 0) < PushUpFSM.VISIBILITY_THRESHOLD);

    if (lowConfidence) {
      this.currentError = 'LOW_CONFIDENCE';
      this.statusText = 'Adjust camera / Stand in frame';
      return this.getOutput();
    }

    if (this.currentError === 'LOW_CONFIDENCE') {
      this.currentError = 'NONE';
    }

    // 3. Body Position Check — prevent standing-and-waving false positives
    //    Wrist position: hands must be below the shoulders (catches overhead waving)
    if (shoulder && wrist && (shoulder.visibility ?? 0) >= PushUpFSM.POSITION_CHECK_VISIBILITY && (wrist.visibility ?? 0) >= PushUpFSM.POSITION_CHECK_VISIBILITY) {
      const handsAboveShoulder = wrist.y < (shoulder.y - PushUpFSM.WRIST_ABOVE_SHOULDER_BUFFER);
      if (handsAboveShoulder) {
        this.currentError = 'NOT_IN_POSITION';
        this.statusText = 'Hands go on the floor, not in the air!';
        this.resetFSM();
        return this.getOutput();
      }
    }

    if (this.currentError === 'NOT_IN_POSITION') {
      this.currentError = 'NONE';
    }

    // 4. Compute Elbow Angle
    const elbowAngle = calculateAngle(shoulder, elbow, wrist);

    // 5. Anti-Cheat: Back Alignment Constraint (Only checked if hips/knees are visible)
    const hasBackVisibility = hip && knee && (hip.visibility ?? 0) >= 0.40 && (knee.visibility ?? 0) >= 0.40;
    if (hasBackVisibility) {
      const backAngle = calculateAngle(shoulder, hip, knee);
      if (backAngle < PushUpFSM.BACK_STRAIGHT_THRESHOLD) {
        if (this.state !== 'IDLE') {
          this.currentError = 'BACK_ARCHED';
          this.statusText = 'Keep your back straight!';
          this.resetFSM(); // Reset FSM state to prevent partial/cheated reps
          return this.getOutput();
        }
      } else if (this.currentError === 'BACK_ARCHED') {
        this.currentError = 'NONE';
      }
    }

    // 6. State Machine Transitions
    const now = Date.now();
    const timeInState = now - this.stateEntryTime;

    switch (this.state) {
      case 'IDLE':
        this.statusText = 'Get into UP position (arms straight)';
        if (elbowAngle > PushUpFSM.ELBOW_EXTENDED) {
          this.transitionTo('UP');
          this.statusText = 'Form locked! Start descending.';
        }
        break;

      case 'UP':
        if (elbowAngle < 140) {
          this.entryShoulderY = shoulder.y;
          this.entryWristY = wrist.y;    // Record wrist position — must stay stable (hands on floor)
          this.transitionTo('DESCENDING');
          this.minElbowAngleThisRep = elbowAngle;
          this.statusText = 'Descending...';
        }
        break;

      case 'DESCENDING':
        // Biomechanical Signature Check — a real push-up requires:
        //   1. Shoulder DESCENDS (shoulder.y increases — body goes toward floor)
        //   2. Wrist STAYS STABLE (hands fixed on floor, unlike standing arm waves)
        // If EITHER condition fails after 300ms, the motion is arm-driven, not a push-up.
        if (timeInState > 300) {
          const shoulderDescended = (shoulder.y - this.entryShoulderY) > PushUpFSM.SHOULDER_DESCENT_MIN;
          const wristStable = Math.abs(wrist.y - this.entryWristY) < PushUpFSM.WRIST_STABILITY_MAX;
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

        if (elbowAngle <= PushUpFSM.ELBOW_FLEXED) {
          this.transitionTo('BOTTOM_LOCK');
          this.statusText = 'Bottom lock reached! Push up!';
        } else if (elbowAngle > PushUpFSM.ELBOW_EXTENDED) {
          // Cheated/Incomplete rep: pushed back up without going deep enough
          this.currentError = 'SHORT_RANGE';
          this.statusText = 'Go lower next time!';
          this.transitionTo('UP');
        }
        break;

      case 'BOTTOM_LOCK':
        // Require remaining at the bottom for a tiny window (e.g. 50ms) to ensure control
        if (elbowAngle > 105) {
          this.transitionTo('ASCENDING');
          this.statusText = 'Ascending...';
        }
        break;

      case 'ASCENDING':
        if (elbowAngle > PushUpFSM.ELBOW_EXTENDED) {
          // Completed full range of motion safely
          this.reps += 1;
          this.transitionTo('UP');
          this.statusText = 'Perfect rep! Keep it up!';
          this.currentError = 'NONE';
        } else if (elbowAngle < this.minElbowAngleThisRep + 10 && timeInState > 3000) {
          // Stuck or failing to push up
          this.statusText = 'Stay strong! Push through!';
        }
        break;
    }

    return this.getOutput();
  }

  private transitionTo(newState: PushUpState) {
    this.state = newState;
    this.stateEntryTime = Date.now();
  }

  private resetFSM() {
    this.state = 'IDLE';
    this.minElbowAngleThisRep = 180;
    this.stateEntryTime = Date.now();
    this.activeSide = null;
  }

  public resetReps() {
    this.reps = 0;
    this.resetFSM();
    this.currentError = 'NONE';
    this.statusText = 'Looking for form...';
    this.activeSide = null;
  }

  private getOutput(): FSMOutput {
    return {
      state: this.state,
      reps: this.reps,
      error: this.currentError,
      statusText: this.statusText
    };
  }
}
