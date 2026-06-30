import React, { useEffect, useRef, useState, useCallback } from 'react';
import { EMASmoother, Point2D } from '../utils/mathUtils';
import { TrackerOutput, ExerciseTracker } from '../logic/types';
import { EXERCISE_LIST, getTracker, getExerciseInfo } from '../logic/exercises';
import { GroqService } from '../services/GroqService';

// Tell TypeScript about globals loaded via CDN
declare global {
  interface Window {
    Pose: any;
    Camera: any;
    drawConnectors: any;
    drawLandmarks: any;
    POSE_CONNECTIONS: any;
  }
}

export const FitnessCoach: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeExerciseId, setActiveExerciseId] = useState<string>('pushups');
  const [fsmState, setFsmState] = useState<TrackerOutput>({
    state: 'IDLE',
    reps: 0,
    error: 'NONE',
    statusText: 'Initializing MediaPipe...',
  });
  const [coachCue, setCoachCue] = useState<string>('Hey! Pick an exercise and get moving. I am watching.');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isMediaPipeLoaded, setIsMediaPipeLoaded] = useState<boolean>(false);

  // Core singletons kept in refs
  const smootherRef = useRef<EMASmoother>(new EMASmoother(0.25));
  const trackerRef = useRef<ExerciseTracker>(getTracker('pushups'));
  const groqRef = useRef<GroqService>(new GroqService());
  const cameraInstanceRef = useRef<any>(null);
  const poseInstanceRef = useRef<any>(null);

  // Re-create tracker when exercise changes
  const handleExerciseChange = useCallback((id: string) => {
    if (isCameraActive) {
      setIsCameraActive(false);
    }
    trackerRef.current = getTracker(id);
    smootherRef.current.reset();
    setActiveExerciseId(id);
    setFsmState({
      state: 'IDLE',
      reps: 0,
      error: 'NONE',
      statusText: `Switched to ${getExerciseInfo(id)?.name ?? id}.`,
    });
    setCoachCue(`Let's see those ${getExerciseInfo(id)?.name ?? id}!`);
  }, [isCameraActive]);

  // Initialize MediaPipe Pose
  useEffect(() => {
    if (!window.Pose) {
      setFsmState((prev: TrackerOutput) => ({ ...prev, statusText: 'Failed to load MediaPipe CDN. Check connection.' }));
      return;
    }

    const pose = new window.Pose({
      locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
    });

    pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    pose.onResults(onPoseResults);
    poseInstanceRef.current = pose;
    setIsMediaPipeLoaded(true);
    setFsmState((prev: TrackerOutput) => ({ ...prev, statusText: 'Camera is off. Click "Start Session" to begin.' }));

    return () => {
      if (cameraInstanceRef.current) {
        cameraInstanceRef.current.stop();
      }
      if (poseInstanceRef.current) {
        poseInstanceRef.current.close();
      }
    };
  }, []);

  // Handle active camera toggling
  useEffect(() => {
    if (!isCameraActive || !videoRef.current || !poseInstanceRef.current) {
      if (cameraInstanceRef.current) {
        cameraInstanceRef.current.stop();
        cameraInstanceRef.current = null;
      }
      return;
    }
    const camera = new window.Camera(videoRef.current, {
      onFrame: async () => {
        if (videoRef.current) {
          await poseInstanceRef.current.send({ image: videoRef.current });
        }
      },
      width: 640,
      height: 480,
    });
    camera.start()
      .then(() => {
        cameraInstanceRef.current = camera;
        setFsmState((prev: TrackerOutput) => ({ ...prev, statusText: 'Locking onto form...' }));
      })
      .catch((err: any) => {
        console.error('Camera failed to start:', err);
        setFsmState((prev: TrackerOutput) => ({ ...prev, statusText: 'Camera access denied.' }));
        setIsCameraActive(false);
      });
  }, [isCameraActive]);

  // Callback when pose result is computed
  const onPoseResults = async (results: any) => {
    if (!canvasRef.current || !videoRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!results.poseLandmarks) {
      setFsmState((prev: TrackerOutput) => ({ ...prev, statusText: 'Looking for a body...' }));
      return;
    }
    const rawLandmarks = results.poseLandmarks;
    const smoothedLandmarks = rawLandmarks.map((lm: any, idx: number) => {
      const pt: Point2D = { x: lm.x, y: lm.y, visibility: lm.visibility };
      const smoothed = smootherRef.current.filter(idx, pt);
      return { x: smoothed.x, y: smoothed.y, z: lm.z, visibility: smoothed.visibility };
    });
    const output = trackerRef.current.update(smoothedLandmarks);
    setFsmState(output);
    if (output.error !== 'NONE') {
      groqRef.current.getCoachingCue(output.error, output.reps).then((cue: string) => {
        setCoachCue(cue);
      });
    }
    drawSkeleton(ctx, smoothedLandmarks, output.error);
  };

  const drawSkeleton = (ctx: CanvasRenderingContext2D, landmarks: any[], error: string) => {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const bad = error !== 'NONE' && error !== 'LOW_CONFIDENCE';
    const pc = bad ? '#f97316' : 'rgba(255,255,255,0.75)';
    const sc = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    const g = (i: number) => ({ x: landmarks[i].x * W, y: landmarks[i].y * H, v: landmarks[i].visibility ?? 0 });
    const dl = (a: number, b: number, c: string) => {
      const f = g(a), t = g(b);
      if (f.v > 0.35 && t.v > 0.35) { ctx.beginPath(); ctx.strokeStyle = c; ctx.moveTo(f.x, f.y); ctx.lineTo(t.x, t.y); ctx.stroke(); }
    };
    dl(11,12,sc); dl(11,23,pc); dl(12,24,pc); dl(23,24,sc);
    dl(11,13,pc); dl(13,15,pc); dl(12,14,pc); dl(14,16,pc);
    dl(23,25,sc); dl(25,27,sc); dl(24,26,sc); dl(26,28,sc);
    [11,12,13,14,15,16,23,24,25,26].forEach(i => {
      const j = g(i);
      if (j.v > 0.35) {
        let c = '#ffffff';
        if (j.v < 0.45) c = '#ef4444';
        else if (j.v < 0.65) c = '#eab308';
        else if (bad && (i === 11 || i === 12 || i === 23 || i === 24)) c = '#f97316';
        ctx.beginPath(); ctx.fillStyle = c; ctx.arc(j.x, j.y, 5, 0, 2*Math.PI); ctx.fill();
        ctx.beginPath(); ctx.fillStyle = '#0f111a'; ctx.arc(j.x, j.y, 1.5, 0, 2*Math.PI); ctx.fill();
      }
    });
  };

  const handleReset = () => {
    trackerRef.current.resetReps();
    smootherRef.current.reset();
    const info = getExerciseInfo(activeExerciseId);
    setCoachCue(`Form tracker reset. Ready for ${info?.name ?? 'the next set'}.`);
    setFsmState({ state: 'IDLE', reps: 0, error: 'NONE', statusText: 'System ready. Lock onto form.' });
  };

  const activeExerciseInfo = getExerciseInfo(activeExerciseId);

  return (
    <div className="coach-container">
      <div className="sidebar-panel">
        <div className="header-section">
          <h1>EchoDrop <span className="highlight">Fitness</span></h1>
          <p className="subtitle">Motion Analytics</p>
        </div>

        <div className="exercise-selector">
          <span className="rep-label">EXERCISE</span>
          <div className="exercise-grid">
            {EXERCISE_LIST.map((ex) => (
              <button
                key={ex.id}
                className={`exercise-chip ${activeExerciseId === ex.id ? 'active' : ''}`}
                onClick={() => handleExerciseChange(ex.id)}
                style={{
                  borderColor: activeExerciseId === ex.id ? ex.color : 'transparent',
                  background: activeExerciseId === ex.id ? `${ex.color}22` : 'transparent',
                }}
              >
                <span className="chip-icon">{ex.icon}</span>
                <span className="chip-name">{ex.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rep-display">
          <span className="rep-label">{activeExerciseInfo ? activeExerciseInfo.name.toUpperCase() : ''} REPS</span>
          <h2 className="rep-number">{fsmState.reps}</h2>
        </div>

        <div className="metrics-box">
          <div className="metric-row">
            <span>Tracking State:</span>
            <span className={`badge state-${fsmState.state.toLowerCase()}`}>{fsmState.state}</span>
          </div>
          <div className="metric-row">
            <span>Posture Status:</span>
            <span className={`badge error-${fsmState.error.toLowerCase()}`}>
              {fsmState.error === 'NONE' ? 'OPTIMAL' : fsmState.error}
            </span>
          </div>
        </div>

        <div className="button-group">
          <button
            onClick={() => setIsCameraActive(!isCameraActive)}
            disabled={!isMediaPipeLoaded}
            className={`btn btn-primary ${isCameraActive ? 'btn-active' : ''}`}
          >
            {isCameraActive ? 'Stop Stream' : 'Start Stream'}
          </button>
          <button onClick={handleReset} className="btn btn-secondary">Reset Data</button>
        </div>

        <div className="coach-bubble-container">
          <div className="coach-avatar">
            <span className="avatar-name">Biomechanical Feedback</span>
          </div>
          <div className="speech-bubble">
            <p>"{coachCue}"</p>
          </div>
        </div>
      </div>

      <div className="viewport-panel">
        <div className="video-wrapper">
          <video
            ref={videoRef}
            className="camera-video"
            playsInline
            muted
            style={{ display: isCameraActive ? 'block' : 'none' }}
          />
          <canvas
            ref={canvasRef}
            className="overlay-canvas"
            style={{ display: isCameraActive ? 'block' : 'none' }}
          />

          {!isCameraActive && (
            <div className="camera-placeholder">
              <div className="placeholder-content">
                <h3>{activeExerciseInfo?.icon ?? '🎯'} {activeExerciseInfo?.name ?? 'Exercise'} Ready</h3>
                <p>Select an exercise above, then start the stream.</p>
              </div>
            </div>
          )}

          {isCameraActive && (
            <div className={`status-banner banner-${fsmState.error.toLowerCase()}`}>
              <div className="pulse-dot"></div>
              <span>{fsmState.statusText}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};