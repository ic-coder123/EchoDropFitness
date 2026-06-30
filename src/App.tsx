import { useState, useRef } from 'react';
import { FitnessCoach } from './components/FitnessCoach';

const EXERCISES = [
  { name: 'Pushups',       tagline: 'Chest, shoulders, triceps' },
  { name: 'Squats',        tagline: 'Lower-body strength' },
  { name: 'Bicep Curls',   tagline: 'Arm definition' },
  { name: 'Hammer Curls',  tagline: 'Forearms & brachialis' },
  { name: 'Overhead Press',tagline: 'Shoulder power' },
  { name: 'Crunches',      tagline: 'Core engagement' },
  { name: 'Jumping Jacks', tagline: 'Cardio conditioning' },
  { name: 'Lunges',        tagline: 'Unilateral leg work' },
];

const FEATURES = [
  { heading: 'Computer-vision tracking', detail: 'MediaPipe Pose feeds a custom biomechanical state machine that counts reps — no wearables, no phone tap, no honesty required.' },
  { heading: 'Real-time coaching',       detail: 'A Groq LLM watches your form and gives a single, sharp cue between sets — occasionally brutal, always useful.' },
  { heading: 'Persistent metrics',       detail: 'Every rep, error and rep quality log is tracked per-session so you can see whether you\'re actually improving or just sweating.' },
  { heading: 'Works with any webcam',   detail: 'No sensors, no subscriptions for hardware. A laptop camera and a browser are enough.' },
];

export default function App() {
  const [showTracker, setShowTracker] = useState(false);
  const trackerRef = useRef<HTMLDivElement>(null);

  const scrollToTracker = () => {
    setShowTracker(true);
    setTimeout(() => {
      trackerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  return (
    <div className="app">

      {/* Navigation */}
      <nav className="navbar">
        <div className="nav-inner">
          <a href="#" className="nav-brand"
            onClick={(e) => { e.preventDefault(); setShowTracker(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="brand-icon">⬡</span>
            <span className="brand-text">EchoDrop</span>
          </a>
          <div className="nav-links">
            <a href="#features" onClick={(e) => { e.preventDefault(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }}>How it works</a>
            <a href="#exercises" onClick={(e) => { e.preventDefault(); document.getElementById('exercises')?.scrollIntoView({ behavior: 'smooth' }); }}>Exercises</a>
          </div>
          <div className="nav-actions">
            <button className="btn-primary nav-btn" onClick={scrollToTracker}>Start a session</button>
          </div>
        </div>
      </nav>

      {/* Landing */}
      {!showTracker && (
        <>
          {/* Hero */}
          <section className="hero">
            <div className="hero-content">
              <h1 className="hero-title">
                Fitness tracking<br />that doesn't lie.
              </h1>
              <p className="hero-lead">
                A camera watches your form, a biomechanical engine counts every rep, and a coaching model tells you what to fix — without you touching a screen.
              </p>
              <div className="hero-cta-group">
                <button className="btn-primary hero-btn" onClick={scrollToTracker}>
                  Open the tracker <span className="btn-arrow">→</span>
                </button>
              </div>
            </div>
          </section>

          {/* Features */}
          <section id="features" className="features-section">
            <div className="section-header">
              <span className="section-label">How it works</span>
              <h2 className="section-title">What the system actually does</h2>
              <p className="section-sub">No marketing. Four concrete things.</p>
            </div>
            <div className="features-grid">
              {FEATURES.map((f, i) => (
                <div key={i} className="feature-card">
                  <h3 className="feature-heading">{f.heading}</h3>
                  <p className="feature-detail">{f.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Exercises */}
          <section id="exercises" className="exercises-section">
            <div className="section-header">
              <span className="section-label">Supported movements</span>
              <h2 className="section-title">Built-in exercise library</h2>
            </div>
            <div className="exercises-grid">
              {EXERCISES.map((ex, i) => (
                <div key={i} className="exercise-card">
                  <span className="exercise-card-name">{ex.name}</span>
                  <span className="exercise-card-tag">{ex.tagline}</span>
                </div>
              ))}
            </div>
          </section>

          {/* CTA */}
          <section className="cta-section">
            <div className="cta-card">
              <h2 className="cta-title">Ready to start?</h2>
              <p className="cta-sub">Open the tracker, position yourself in frame, and start your first set.</p>
              <button className="btn-primary cta-btn" onClick={scrollToTracker}>
                Open the tracker <span className="btn-arrow">→</span>
              </button>
            </div>
          </section>

          {/* Footer */}
          <footer className="footer">
            <div className="footer-inner">
              <div className="footer-brand">
                <span className="brand-icon">⬡</span>
                <span className="brand-text">EchoDrop</span>
                <p className="footer-tagline">A camera, a state machine, and an LLM walk into a workout.</p>
              </div>
              <div className="footer-links-group">
                <div className="footer-col">
                  <h4>Product</h4>
                  <a href="#features">How it works</a>
                  <a href="#exercises">Exercises</a>
                </div>
                <div className="footer-col">
                  <h4>Support</h4>
                  <a href="#">Help</a>
                  <a href="#">Contact</a>
                </div>
                <div className="footer-col">
                  <h4>Legal</h4>
                  <a href="#">Privacy</a>
                  <a href="#">Terms</a>
                </div>
              </div>
            </div>
            <div className="footer-bottom">
              <span>© 2026 EchoDrop. All rights reserved.</span>
            </div>
          </footer>
        </>
      )}

      {/* ═══════════════ TRACKER SECTION ═══════════════ */}
      {showTracker && (
        <div ref={trackerRef} className="tracker-section">
          <div className="tracker-header-bar">
            <button className="btn-back" onClick={() => setShowTracker(false)}>
              <span className="back-arrow">←</span> Back to Home
            </button>
            <span className="tracker-badge">⚡ LIVE SESSION</span>
          </div>
          <FitnessCoach />
        </div>
      )}
    </div>
  );
}
