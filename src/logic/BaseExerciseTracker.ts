import { TrackerOutput, ExerciseTracker, ExerciseInfo, LANDMARK } from './types';

/**
 * Shared visibility/confidence threshold for all exercise trackers.
 */
const VISIBILITY_THRESHOLD = 0.45;

/**
 * Extracts the dominant side's landmarks.
 * Subclasses can override which landmark indices to use for side selection
 * via `sideSelectionIndices()`.
 */
function pickSide(landmarks: any, indices: number[]): 'left' | 'right' | null {
  // Group indices into left (odd) and right (even) — MediaPipe convention
  const leftIndices = indices.filter(i => i % 2 === 1);
  const rightIndices = indices.filter(i => i % 2 === 0);

  const leftVis = leftIndices.reduce((sum, i) => sum + (landmarks[i]?.visibility ?? 0), 0);
  const rightVis = rightIndices.reduce((sum, i) => sum + (landmarks[i]?.visibility ?? 0), 0);

  if (leftVis < 0.15 && rightVis < 0.15) return null;
  return leftVis >= rightVis ? 'left' : 'right';
}

export interface LandmarkRefs {
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
}

// Local Point2D to avoid circular dependency
interface Point2D {
  x: number;
  y: number;
  visibility?: number;
}

/**
 * Abstract base for all exercise trackers.
 * Handles side-locking, confidence gating, and common lifecycle.
 * Subclasses override `onUpdate()` with their specific FSM logic.
 */
export abstract class BaseExerciseTracker implements ExerciseTracker {
  abstract readonly info: ExerciseInfo;

  protected state: string = 'IDLE';
  protected reps: number = 0;
  protected currentError: string = 'NONE';
  protected statusText: string = 'Look your best into the camera.';

  protected activeSide: 'left' | 'right' | null = null;
  protected stateEntryTime: number = Date.now();

  /**
   * Which landmark indices to use for deciding the dominant side.
   * Override for leg-dominant exercises (squats use hip/knee/ankle).
   */
  protected sideSelectionIndices(): number[] {
    return [
      LANDMARK.LEFT_SHOULDER, LANDMARK.RIGHT_SHOULDER,
      LANDMARK.LEFT_ELBOW, LANDMARK.RIGHT_ELBOW,
      LANDMARK.LEFT_WRIST, LANDMARK.RIGHT_WRIST,
    ];
  }

  /**
   * Landmarks that must pass the visibility threshold.
   * Override to change which joints are required for tracking.
   */
  protected requiredLandmarkIndices(): number[] {
    return [
      LANDMARK.LEFT_SHOULDER, LANDMARK.RIGHT_SHOULDER,
      LANDMARK.LEFT_ELBOW, LANDMARK.RIGHT_ELBOW,
      LANDMARK.LEFT_WRIST, LANDMARK.RIGHT_WRIST,
    ];
  }

  protected visibilityThreshold(): number {
    return VISIBILITY_THRESHOLD;
  }

  update(landmarks: any): TrackerOutput {
    // 1. Side locking — use exercise-specific landmark indices
    if (this.state === 'IDLE' || !this.activeSide) {
      const side = pickSide(landmarks, this.sideSelectionIndices());
      if (!side) {
        this.currentError = 'LOW_CONFIDENCE';
        this.statusText = 'Stand in frame so I can see you.';
        return this.getOutput();
      }
      this.activeSide = side;
    }

    const useLeft = this.activeSide === 'left';

    // 2. Extract landmarks for this side
    const refs: LandmarkRefs = {
      shoulder: useLeft ? landmarks[LANDMARK.LEFT_SHOULDER] : landmarks[LANDMARK.RIGHT_SHOULDER],
      elbow: useLeft ? landmarks[LANDMARK.LEFT_ELBOW] : landmarks[LANDMARK.RIGHT_ELBOW],
      wrist: useLeft ? landmarks[LANDMARK.LEFT_WRIST] : landmarks[LANDMARK.RIGHT_WRIST],
      hip: useLeft ? landmarks[LANDMARK.LEFT_HIP] : landmarks[LANDMARK.RIGHT_HIP],
      knee: useLeft ? landmarks[LANDMARK.LEFT_KNEE] : landmarks[LANDMARK.RIGHT_KNEE],
      ankle: useLeft ? landmarks[LANDMARK.LEFT_ANKLE] : landmarks[LANDMARK.RIGHT_ANKLE],
    };

    // 3. Confidence gating on required landmarks
    const required = this.requiredLandmarkIndices().map(i => landmarks[i]);
    const lowConfidence = required.some(
      (pt) => !pt || (pt.visibility ?? 0) < this.visibilityThreshold()
    );

    if (lowConfidence) {
      this.currentError = 'LOW_CONFIDENCE';
      this.statusText = 'Adjust camera / Stay in frame';
      return this.getOutput();
    }

    if (this.currentError === 'LOW_CONFIDENCE') {
      this.currentError = 'NONE';
    }

    // 4. Delegate to subclass FSM
    return this.onUpdate(refs, landmarks);
  }

  /**
   * Subclass implements its state-machine logic here.
   */
  protected abstract onUpdate(refs: LandmarkRefs, rawLandmarks: any): TrackerOutput;

  // -------- Common helpers ----------

  protected transitionTo(newState: string): void {
    this.state = newState;
    this.stateEntryTime = Date.now();
  }

  protected resetFSM(): void {
    this.state = 'IDLE';
    this.stateEntryTime = Date.now();
    this.activeSide = null;
  }

  resetReps(): void {
    this.reps = 0;
    this.resetFSM();
    this.currentError = 'NONE';
    this.statusText = 'Looking for form...';
  }

  protected getOutput(): TrackerOutput {
    return {
      state: this.state,
      reps: this.reps,
      error: this.currentError,
      statusText: this.statusText,
    };
  }
}
