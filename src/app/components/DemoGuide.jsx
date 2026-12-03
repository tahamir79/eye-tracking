"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./DemoGuide.module.css";

export default function DemoGuide({ onStart }) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const firstButtonRef = useRef(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    mounted.current = true;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstButtonRef.current?.focus();
    return () => {
      mounted.current = false;
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  async function enterFullscreen() {
    if (pending.current) return;
    if (document.fullscreenElement) {
      onStart();
      return;
    }
    if (typeof document.documentElement.requestFullscreen !== "function") {
      setMessage("Full screen is not available in this browser. Try F11 on desktop, or start without fullscreen.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      // This must remain directly inside the real button/keyboard action.
      await document.documentElement.requestFullscreen();
      if (mounted.current) onStart();
    } catch {
      if (mounted.current) {
        setMessage("Your browser could not open full screen. Press F11 on desktop, or start without fullscreen.");
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      onStart();
      return;
    }
    if (event.key !== "Tab") return;
    const buttons = [...dialogRef.current.querySelectorAll("button:not(:disabled)")];
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && (document.activeElement === first || !buttons.includes(document.activeElement))) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div className={styles.backdrop}>
      <section
        ref={dialogRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy}
        onKeyDown={handleKeyDown}
      >
        <div className={styles.eyebrow}>
          <span className={styles.dot} aria-hidden="true" />
          Before you begin
        </div>
        <h1 id={titleId} className={styles.title}>Welcome to the gaze keyboard</h1>
        <p id={descriptionId} className={styles.introduction}>A few tips for the best demo experience.</p>

        <ol className={styles.steps}>
          <li className={styles.step}>
            <span className={styles.number} aria-hidden="true">1</span>
            <div>
              <h2 className={styles.stepTitle}>Make it full screen</h2>
              <p className={styles.stepText}>Use full screen for the best experience. Press <kbd className={styles.key}>F11</kbd> on desktop, or use the button below.</p>
            </div>
          </li>
          <li className={styles.step}>
            <span className={styles.number} aria-hidden="true">2</span>
            <div>
              <h2 className={styles.stepTitle}>Look, then blink</h2>
              <p className={styles.stepText}>Look at a letter and blink to select it. The same action selects suggestions and other keyboard keys.</p>
            </div>
          </li>
          <li className={styles.step}>
            <span className={styles.number} aria-hidden="true">3</span>
            <div>
              <h2 className={styles.stepTitle}>Bring your gaze back</h2>
              <p className={styles.stepText}>If you look away, bring your gaze back to the keyboard area. Gaze typing pauses until you return.</p>
            </div>
          </li>
        </ol>

        {message && <p className={styles.message} role="status">{message}</p>}

        <div className={styles.actions}>
          <button ref={firstButtonRef} type="button" className={styles.primaryButton} onClick={enterFullscreen} disabled={busy}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7 3H3v4m10-4h4v4M3 13v4h4m10-4v4h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Enter fullscreen &amp; start
          </button>
          <button type="button" className={styles.secondaryButton} onClick={onStart}>Start without fullscreen</button>
        </div>
        <p className={styles.note}>Full screen is optional. Allow camera access when the demo starts.</p>
      </section>
    </div>
  );
}
