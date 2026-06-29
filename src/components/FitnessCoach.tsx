import React, { useEffect, useRef, useState } from 'react';
import { EMASmoother, Point2D } from '../utils/mathUtils';
import { PushUpFSM, FSMOutput } from '../logic/PushUpFSM';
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
  
  const [fsmState, setFsmState] = useState<FSMOutput>({
    state: 'IDLE',
    reps: 0,
    error: 'NONE',
    statusText: 'Initializing MediaPipe...'
  });
  
  const [coachCue, setCoachCue] = useState<string>('Hey! Get down and give me some reps. I am watching.');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isMediaPipeLoaded, setIsMediaPipeLoaded] = useState<boolean>(false);

  // Core singletons kept in refs
  const smootherRef = useRef<EMASmoother>(new EMASmoother(0.25));
  const fsmRef = useRef<PushUpFSM>(new PushUpFSM());
  const groqRef = useRef<GroqService>(new GroqService());
  const cameraInstanceRef = useRef<any>(null);
  const poseInstanceRef = useRef<any>(null);

  // Initialize MediaPipe Pose
  useEffect(() => {
    if (!window.Pose) {
      setFsmState((prev: FSMOutput) => ({ ...prev, statusText: 'Failed to load MediaPipe CDN. Check connection.' }));
      return;
    }

    const pose = new window.Pose({
      locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
    });

    pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      enableSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    pose.onResults(onPoseResults);
    poseInstanceRef.current = pose;
    setIsMediaPipeLoaded(true);
    setFsmState((prev: FSMOutput) => ({ ...prev, statusText: 'Camera is off. Click "Start Session" to begin.' }));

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
      height: 480
    });

    camera.start()
      .then(() => {
        cameraInstanceRef.current = camera;
        setFsmState((prev: FSMOutput) => ({ ...prev, statusText: 'Locking onto form...' }));
      })
      .catch((err: any) => {
        console.error('Camera failed to start:', err);
        setFsmState((prev: FSMOutput) => ({ ...prev, statusText: 'Camera access denied.' }));
        setIsCameraActive(false);
      });
  }, [isCameraActive]);

  // Callback when pose result is computed
  const onPoseResults = async (results: any) => {
    if (!canvasRef.current || !videoRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sync canvas size to display size
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!results.poseLandmarks) {
      setFsmState((prev: FSMOutput) => ({ ...prev, statusText: 'Looking for a body...' }));
      return;
    }

    // Apply temporal smoothing to each landmark coordinate
    const rawLandmarks = results.poseLandmarks;
    const smoothedLandmarks = rawLandmarks.map((lm: any, idx: number) => {
      const pt: Point2D = { x: lm.x, y: lm.y, visibility: lm.visibility };
      const smoothed = smootherRef.current.filter(idx, pt);
      return {
        x: smoothed.x,
        y: smoothed.y,
        z: lm.z, // Keep original Z
        visibility: smoothed.visibility
      };
    });

    // Update FSM state with smoothed landmarks
    const output = fsmRef.current.update(smoothedLandmarks);
    setFsmState(output);

    // Call Groq API in the background if error is detected
    if (output.error !== 'NONE') {
      groqRef.current.getCoachingCue(output.error, output.reps).then((cue: string) => {
        setCoachCue(cue);
      });
    }

    // Render skeleton onto canvas
    drawSkeleton(ctx, smoothedLandmarks, output.error);
  };

  // Draw customized skeleton overlay
  const drawSkeleton = (ctx: CanvasRenderingContext2D, landmarks: any[], error: string) => {
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;

    // Styles based on form state
    const isFault = error !== 'NONE' && error !== 'LOW_CONFIDENCE';
    const primaryColor = isFault ? '#f97316' : 'rgba(255, 255, 255, 0.75)'; // Orange warning vs Solid white
    const secondaryColor = 'rgba(255, 255, 255, 0.35)'; // Muted white for secondary bones

    ctx.lineWidth = 3;

    // Helper to project landmark coordinates
    const getCoords = (idx: number) => ({
      x: landmarks[idx].x * width,
      y: landmarks[idx].y * height,
      vis: landmarks[idx].visibility ?? 0
    });

    // Draw connection lines
    const drawLine = (fromIdx: number, toIdx: number, color: string) => {
      const from = getCoords(fromIdx);
      const to = getCoords(toIdx);

      if (from.vis > 0.35 && to.vis > 0.35) {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    };

    // Draw main body connections
    // Torso/Back
    drawLine(11, 12, secondaryColor); // Shoulder to Shoulder
    drawLine(11, 23, primaryColor);   // Left Shoulder to Hip
    drawLine(12, 24, primaryColor);   // Right Shoulder to Hip
    drawLine(23, 24, secondaryColor); // Hip to Hip

    // Left Arm
    drawLine(11, 13, primaryColor);   // Shoulder to Elbow
    drawLine(13, 15, primaryColor);   // Elbow to Wrist

    // Right Arm
    drawLine(12, 14, primaryColor);   // Shoulder to Elbow
    drawLine(14, 16, primaryColor);   // Elbow to Wrist

    // Legs
    drawLine(23, 25, secondaryColor); // Hip to Knee
    drawLine(25, 27, secondaryColor); // Knee to Ankle
    drawLine(24, 26, secondaryColor); // Hip to Knee
    drawLine(26, 28, secondaryColor); // Knee to Ankle

    // Draw key joint landmarks
    const keyJoints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26];
    keyJoints.forEach(idx => {
      const joint = getCoords(idx);
      if (joint.vis > 0.35) {
        ctx.beginPath();
        let color = '#ffffff'; // High visibility: pure white
        if (joint.vis < 0.45) {
          color = '#ef4444'; // Red warning
        } else if (joint.vis < 0.65) {
          color = '#eab308'; // Yellow caution
        } else if (isFault && (idx === 11 || idx === 12 || idx === 23 || idx === 24 || idx === 25 || idx === 26)) {
          // Highlight back alignment joints in orange during a fault
          color = '#f97316';
        }
        
        ctx.fillStyle = color;
        ctx.arc(joint.x, joint.y, 5, 0, 2 * Math.PI);
        ctx.fill();

        // High-end inner core dot
        ctx.beginPath();
        ctx.fillStyle = '#0f111a';
        ctx.arc(joint.x, joint.y, 1.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    });
  };

  const handleReset = () => {
    fsmRef.current.resetReps();
    smootherRef.current.reset();
    setCoachCue('Form tracker reset. Stand in frame to begin.');
    setFsmState({
      state: 'IDLE',
      reps: 0,
      error: 'NONE',
      statusText: 'System ready. Lock onto form.'
    });
  };

  return (
    <div className="coach-container">
      {/* Sidebar Control Panel */}
      <div className="sidebar-panel">
        <div className="header-section">
          <h1>EchoDrop <span className="highlight">Fitness</span></h1>
          <p className="subtitle">Motion Analytics</p>
        </div>

        <div className="rep-display">
          <span className="rep-label">REPETITIONS</span>
          <h2 className="rep-number">{fsmState.reps}</h2>
        </div>

        <div className="metrics-box">
          <div className="metric-row">
            <span>Tracking State:</span>
            <span className={`badge state-${fsmState.state.toLowerCase()}`}>
              {fsmState.state}
            </span>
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
          <button onClick={handleReset} className="btn btn-secondary">
            Reset Data
          </button>
        </div>

        {/* AI Coach speech bubble */}
        <div className="coach-bubble-container">
          <div className="coach-avatar">
            <span className="avatar-name">Biomechanical Feedback</span>
          </div>
          <div className="speech-bubble">
            <p>"{coachCue}"</p>
          </div>
        </div>
      </div>

      {/* Main Video viewport */}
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
                <h3>Video Feed Inactive</h3>
                <p>Start the video stream to begin real-time posture analysis.</p>
              </div>
            </div>
          )}

          {/* Real-time Status Overlay banner */}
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
