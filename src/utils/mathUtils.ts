export interface Point2D {
  x: number;
  y: number;
  visibility?: number;
}

/**
 * Exponential Moving Average Filter to smooth landmark coordinates and reduce tracking jitter.
 */
export class EMASmoother {
  private smoothed: { [key: number]: Point2D } = {};
  private alpha: number;

  constructor(alpha: number = 0.25) {
    this.alpha = alpha; // Weight for incoming coordinate (lower = smoother but higher latency)
  }

  filter(id: number, current: Point2D): Point2D {
    if (!this.smoothed[id]) {
      this.smoothed[id] = { ...current };
      return current;
    }
    const prev = this.smoothed[id];
    const nextX = prev.x + this.alpha * (current.x - prev.x);
    const nextY = prev.y + this.alpha * (current.y - prev.y);
    const nextVis = prev.visibility !== undefined && current.visibility !== undefined
      ? prev.visibility + this.alpha * (current.visibility - prev.visibility)
      : current.visibility;

    const updated = { x: nextX, y: nextY, visibility: nextVis };
    this.smoothed[id] = updated;
    return updated;
  }

  reset() {
    this.smoothed = {};
  }
}

/**
 * Calculates the angle (in degrees) formed at point B (vertex) by vectors BA and BC.
 */
export function calculateAngle(a: Point2D, b: Point2D, c: Point2D): number {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) {
    angle = 360.0 - angle;
  }
  return angle;
}
