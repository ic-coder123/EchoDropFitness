export interface Point2D {
  x: number;
  y: number;
  visibility?: number;
}

export interface TrackerOutput {
  state: string;
  reps: number;
  error: string;
  statusText: string;
}

export interface ExerciseInfo {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  tagline?: string;
}

export interface ExerciseTracker {
  readonly info: ExerciseInfo;
  update(landmarks: any): TrackerOutput;
  resetReps(): void;
}

// Common landmark indices for MediaPipe Pose
export const LANDMARK = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;
