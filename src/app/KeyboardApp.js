"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { FaceMesh } from "@mediapipe/face_mesh";
import { Camera } from "@mediapipe/camera_utils";
import TextBox from "./components/TextBox.tsx";
import { keyText, insertSuggestion } from "./lib/keyboardInput.mjs";
import { localSuggestions, MAX_CONTEXT_LENGTH } from "./lib/predictions.mjs";
import styles from "./KeyboardApp.module.css";
import DemoGuide from "./components/DemoGuide";
import { createGazeGuidance } from "./lib/gazeGuidance.mjs";

/*  ========  CONSTANTS  ========  */
const EAR_THRESHOLD = 0.25;
const GAZE_SCALE = 5.0;
const SUGGEST_BAR_HEIGHT = 80; // px -– space above the first key row that suggestions occupy

/*  ─────────────────────────────── */
export default function Home() {
  /* webcam refs */
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const layoutRef = useRef(null);
  const [guideComplete, setGuideComplete] = useState(() => {
    try { return sessionStorage.getItem("gaze-keyboard-guide-v1") === "complete"; }
    catch { return false; }
  });
  const guideCompleteRef = useRef(guideComplete);
  const guidanceController = useRef(null);
  if (!guidanceController.current) guidanceController.current = createGazeGuidance();
  const gazeCanSelect = useRef(false);
  const gazeStatusRef = useRef("waiting");
  const [gazeStatus, setGazeStatus] = useState("waiting");
  const blinkWasClosed = useRef(false);
  const sawOpenEyes = useRef(false);

  const completeGuide = useCallback(() => {
    guideCompleteRef.current = true;
    try { sessionStorage.setItem("gaze-keyboard-guide-v1", "complete"); }
    catch { /* The guide still works when storage is unavailable. */ }
    setGuideComplete(true);
  }, []);

  const publishGuidance = useCallback((result) => {
    gazeCanSelect.current = result.canSelect;
    if (gazeStatusRef.current !== result.status) {
      gazeStatusRef.current = result.status;
      setGazeStatus(result.status);
    }
  }, []);

  /* typing state */
  const [typedText, setTypedText] = useState(() => {
    try { return sessionStorage.getItem("gaze-keyboard-draft-v1") || ""; }
    catch { return ""; }
  });
  const [isShift, setIsShift] = useState(false);
  const isShiftRef = useRef(false);

  /* suggestions (filled by /api/suggest) */
  const [suggestions, setSuggestions] = useState(["the", "i", "in"]);
  const suggestionsRef = useRef(suggestions);
  const [predictionSource, setPredictionSource] = useState("local");
  const [cameraError, setCameraError] = useState("");

  /* gaze / hover */
  const [hovered, setHovered] = useState(null);
  const prevCursor = useRef({ x: 0, y: 0 });
  const cooldownRef = useRef(false);
  const cooldownTimer = useRef(null);

  // The render state and the camera callback must always agree about Shift.
  const setShiftActive = useCallback((active) => {
    isShiftRef.current = active;
    setIsShift(active);
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("gaze-keyboard-draft-v1", typedText); }
    catch { /* Storage restrictions must not interrupt typing. */ }
  }, [typedText]);

  useEffect(() => () => clearTimeout(cooldownTimer.current), []);

  /* refs for every selectable element   */
  const keyRefs = useRef({});
  const edgeRefs = useRef({ top: [], left: [], right: [], bottom: [] });
  const bounds = useRef({ left: 0, right: 0, top: 0, bottom: 0 });

  /* helper – create / fetch a ref & register edge membership */
  const getRef = (id, isTop = false, isLeft = false, isRight = false, isBottom = false) => {
    if (!keyRefs.current[id]) {
      keyRefs.current[id] = React.createRef();
      if (isTop) edgeRefs.current.top.push(keyRefs.current[id]);
      if (isLeft) edgeRefs.current.left.push(keyRefs.current[id]);
      if (isRight) edgeRefs.current.right.push(keyRefs.current[id]);
      if (isBottom) edgeRefs.current.bottom.push(keyRefs.current[id]);
    }
    return keyRefs.current[id];
  };

  /* ────────────────────────────────────────────── */
  /* 1.   update word suggestions (400 ms debounce) */
  /* ────────────────────────────────────────────── */
  useEffect(() => {
    const controller = new AbortController();
    const update = (words, source = "local") => {
      suggestionsRef.current = words;
      setSuggestions(words);
      setPredictionSource(source);
    };
    if (!typedText.trim()) {
      update(["the", "i", "in"]);
      return;
    }
    update(localSuggestions(typedText));
    const h = setTimeout(() => {
      fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: typedText.slice(-MAX_CONTEXT_LENGTH) }),
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw new Error("Prediction unavailable");
          return r.json();
        })
        .then((d) => {
          if (controller.signal.aborted) return;
          update(
            Array.isArray(d.suggestions) && d.suggestions.length
              ? d.suggestions.slice(0, 3).map((word) => String(word).toLowerCase())
              : ["the", "and", "to"],
            d.source === "openai" ? "openai" : "local"
          );
        })
        .catch(() => {
          if (!controller.signal.aborted) update(localSuggestions(typedText));
        });
    }, 400);
    return () => { clearTimeout(h); controller.abort(); };
  }, [typedText]);

  /* ────────────────────────────────────────────── */
  /* 2.   keyboard / suggestion bounding box calc   */
  /* ────────────────────────────────────────────── */
  useEffect(() => {
    const recalc = () => {
      let l = window.innerWidth,
        r = 0,
        t = window.innerHeight,
        b = 0;
      const { top, left, right, bottom } = edgeRefs.current;
      [...top, ...left, ...right, ...bottom].forEach((ref) => {
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        l = Math.min(l, rect.left);
        r = Math.max(r, rect.right);
        t = Math.min(t, rect.top);
        b = Math.max(b, rect.bottom);
      });
      bounds.current = { left: l, right: r, top: t, bottom: b };
    };
    recalc();
    window.addEventListener("resize", recalc);
    const observer = new ResizeObserver(recalc);
    if (layoutRef.current) {
      [...layoutRef.current.children, ...layoutRef.current.querySelectorAll("textarea")]
        .forEach((element) => observer.observe(element));
    }
    return () => {
      window.removeEventListener("resize", recalc);
      observer.disconnect();
    };
  }, [cameraError, guideComplete]);

  /* ────────────────────────────────────────────── */
  /* 3.   EAR & blink detection helpers            */
  /* ────────────────────────────────────────────── */
  const ear = (eye) => {
    const p2p6 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    const p3p5 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    const p1p4 = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    return (p2p6 + p3p5) / (2.0 * p1p4);
  };
  const blinked = useCallback((lm) => {
    const leftIdx = [33, 160, 158, 133, 153, 144];
    const rightIdx = [362, 385, 387, 263, 373, 380];
    const L = leftIdx.map((i) => lm[i]);
    const R = rightIdx.map((i) => lm[i]);
    return ear(L) < EAR_THRESHOLD || ear(R) < EAR_THRESHOLD;
  }, []);

  /* ────────────────────────────────────────────── */
  /* 4.   blink → “click” handler                  */
  /* ────────────────────────────────────────────── */
  const activateKey = useCallback((val) => {
    if (!val || !guideCompleteRef.current) return;
    if (val === "Shift") {
      setShiftActive(!isShiftRef.current);
      return;
    } else if (val === "Heatmap") {
      window.location.assign("/heatmap");
      return;
    } else if (val.startsWith("SUG")) {
      const word = suggestionsRef.current[Number(val.slice(3))];
      if (!word) return;
      const shifted = isShiftRef.current;
      setTypedText((p) => insertSuggestion(p, word, shifted));
    } else if (val === "Backspace") {
      setTypedText((p) => p.slice(0, -1));
    } else if (val === "Space") {
      setTypedText((p) => p + " ");
    } else if (val === "Enter") {
      setTypedText((p) => p + "\n");
    } else {
      const char = keyText(val, isShiftRef.current);
      setTypedText((p) => p + char);
    }
    setShiftActive(false);
  }, [setShiftActive]);

  const clickCurrent = useCallback((x, y) => {
    if (!guideCompleteRef.current || !gazeCanSelect.current || cooldownRef.current) return;
    const val = document.elementFromPoint(x, y)?.closest("[data-value]")?.dataset.value;
    if (!val) return;
    activateKey(val);
    cooldownRef.current = true;
    cooldownTimer.current = setTimeout(() => (cooldownRef.current = false), 800);
  }, [activateKey]);

  /* ────────────────────────────────────────────── */
  /* 5.   start MediaPipe FaceMesh                 */
  /* ────────────────────────────────────────────── */
  useEffect(() => {
    if (!guideComplete) return;
    let stopped = false;
    let cameraStarted = false;
    const controller = guidanceController.current;
    publishGuidance(controller.reset());
    blinkWasClosed.current = false;
    sawOpenEyes.current = false;
    const fm = new FaceMesh({
      locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}`,
    });
    fm.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    fm.onResults((res) => {
      if (stopped || document.hidden) return;
      // A valid results callback means a transient processing failure recovered.
      setCameraError("");
      const now = performance.now();
      const lm = res.multiFaceLandmarks?.[0];
      if (!lm) {
        publishGuidance(controller.update(null, bounds.current, now));
        blinkWasClosed.current = false;
        sawOpenEyes.current = false;
        setHovered(null);
        return;
      }

      const eyesClosed = blinked(lm);
      const blinkStarted = sawOpenEyes.current && eyesClosed && !blinkWasClosed.current;
      if (!eyesClosed) sawOpenEyes.current = true;
      blinkWasClosed.current = eyesClosed;

      /* gaze point */
      const le = { x: (lm[33].x + lm[133].x) / 2, y: (lm[33].y + lm[133].y) / 2 };
      const re = { x: (lm[362].x + lm[263].x) / 2, y: (lm[362].y + lm[263].y) / 2 };
      const g = { x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 };

      let sx = (1 - (0.5 + GAZE_SCALE * (g.x - 0.5))) * window.innerWidth;
      let sy = (0.5 + GAZE_SCALE * (g.y - 0.5)) * window.innerHeight;

      /* clamp to keyboard & suggestion bar */
      const kb = bounds.current;
      // Evaluate the real, unclamped estimate. The old edge clamp can otherwise
      // make a look-away appear to be a valid key at the keyboard's edge.
      const guidance = controller.update({ x: sx, y: sy }, kb, now);
      publishGuidance(guidance);
      sx = Math.max(kb.left, Math.min(sx, kb.right));
      sy = Math.max(kb.top - SUGGEST_BAR_HEIGHT, Math.min(sy, kb.bottom));
      if (!guidance.canSelect) {
        setHovered(null);
        prevCursor.current = { x: sx, y: sy };
        return;
      }

      const α = 0.2;
      const smX = α * sx + (1 - α) * prevCursor.current.x;
      const smY = α * sy + (1 - α) * prevCursor.current.y;
      prevCursor.current = { x: smX, y: smY };

      setHovered(document.elementFromPoint(smX, smY)?.closest("[data-value]")?.dataset.value || null);
      if (blinkStarted) clickCurrent(smX, smY);
    });

    const pauseTracking = () => {
      controller.reset();
      publishGuidance(controller.tick(performance.now()));
      sawOpenEyes.current = false;
      blinkWasClosed.current = false;
      setHovered(null);
    };
    document.addEventListener("visibilitychange", pauseTracking);
    const watchdog = setInterval(() => {
      if (cameraStarted && !stopped && !document.hidden) {
        const result = controller.tick(performance.now());
        publishGuidance(result);
        if (!result.canSelect) setHovered(null);
      }
    }, 100);

    if (typeof window === "undefined") return;
    const video = videoRef.current;
    const cam = new Camera(video, {
      onFrame: async () => {
        if (stopped) return;
        try { await fm.send({ image: video }); }
        catch {
          if (!stopped) {
            publishGuidance(controller.update(null, bounds.current, performance.now()));
            setCameraError("Gaze tracking is unavailable. You can still use the keys with a mouse or touch.");
          }
        }
      },
      width: 640,
      height: 480,
    });
    const stopCamera = () => {
      cam.stop();
      video.srcObject?.getTracks().forEach((track) => track.stop());
    };
    cam.start().then(() => {
      if (stopped) stopCamera();
      else {
        cameraStarted = true;
        publishGuidance(controller.reset());
        publishGuidance(controller.tick(performance.now()));
      }
    }).catch(() => {
      if (!stopped) setCameraError("Camera unavailable. Allow camera access for gaze typing, or use the keys with a mouse or touch.");
    });
    return () => {
      stopped = true;
      clearInterval(watchdog);
      document.removeEventListener("visibilitychange", pauseTracking);
      controller.reset();
      gazeCanSelect.current = false;
      stopCamera();
      void fm.close().catch(() => {});
    };
  }, [blinked, clickCurrent, guideComplete, publishGuidance]);

  /* ────────────────────────────────────────────── */
  /* 6.  render                                    */
  /* ────────────────────────────────────────────── */
  return (
    <>
    {!guideComplete && <DemoGuide onStart={completeGuide} />}
    <div ref={layoutRef} inert={guideComplete ? undefined : ""} aria-hidden={guideComplete ? undefined : true}
      style={{ minHeight: "100vh", fontSize: "115%" }}>
      <video ref={videoRef} style={{ display: "none" }} />
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {/* -------- TEXT BOX + SUGGEST BAR -------- */}
      <TextBox
        typedText={typedText}
        setTypedText={setTypedText}
        suggestions={suggestions}
        hoveredKey={hovered}
        getKeyRef={(id) => getRef(id, true)} // suggestions live on top edge
        isShiftActive={isShift}
        onChooseSuggestion={(index) => activateKey(`SUG${index}`)}
        predictionSource={predictionSource}
      />
      {cameraError && <p role="status" style={{ margin: "8px 16px", fontSize: 13, color: "#624509" }}>{cameraError}</p>}

      {/* -------- KEYBOARD -------- */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(14, 1fr)",
          gridGap: 0,
          maxWidth: 1400,
          margin: "4px auto 0",
        }}
      >
        {/* 1st row */}
        {"1234567890-=".split("").map((k) => (
          <Key k={k} hovered={hovered} shifted={isShift} onActivate={activateKey} ref={getRef(k, true)} key={k} />
        ))}
        <Key k="Backspace" hovered={hovered} onActivate={activateKey} ref={getRef("Backspace", true, false, true)} />
        <Key k="Heatmap" hovered={hovered} onActivate={activateKey} ref={getRef("Heatmap", true, false, true)} />

        {/* 2nd row */}
        <Spacer />
        {"qwertyuiop[]\\".split("").map((k) => (
          <Key k={k} hovered={hovered} shifted={isShift} onActivate={activateKey} ref={getRef(k, false, false, k === "\\")} key={k} />
        ))}

        {/* 3rd row */}
        <Spacer />
        {'asdfghjkl;\'"'.split("").map((k) => (
          <Key k={k} hovered={hovered} shifted={isShift} onActivate={activateKey} ref={getRef(k)} key={k} />
        ))}
        <Key k="Enter" hovered={hovered} onActivate={activateKey} ref={getRef("Enter", false, false, true)} />

        {/* 4th row */}
        <Key k="Shift" hovered={hovered} shifted={isShift} onActivate={activateKey} ref={getRef("Shift", false, true)} />
        {"zxcvbnm,./".split("").map((k) => (
          <Key k={k} hovered={hovered} shifted={isShift} onActivate={activateKey} ref={getRef(k, false, true)} key={k} />
        ))}
      </div>

      {/* SPACE BAR */}
      <button
        type="button"
        data-value="Space"
        onClick={() => activateKey("Space")}
        ref={getRef("Space", false, false, false, true)}
        style={{
          gridColumn: "span 14",
          textAlign: "center",
          margin: "30px auto 0",
          padding: 20,
          color: "#171717",
          border: "1px solid #d0d0d0",
          fontSize: 24,
          borderRadius: 5,
          background: hovered === "Space" ? "#d3d3d3" : "#fff",
          width: "80%",
        }}
      >
        Space
      </button>
      <p style={{ margin: "12px 16px", color: "#5c6470", fontSize: 13 }}>
        Look at a key and blink to select it. If you look away, bring your gaze back to the keyboard.
        {" "}Shift capitalizes the next entry. The green key opens the original heatmap.
      </p>
    </div>
    {guideComplete && !cameraError && (gazeStatus === "away" || gazeStatus === "missing") && (
      <div className={styles.guidanceToast} role="status" aria-live="polite" aria-atomic="true">
        <span className={styles.guidanceIcon} aria-hidden="true">↘</span>
        <div>
          <strong>{gazeStatus === "missing" ? "Face not detected" : "Bring your gaze back to the keyboard"}</strong>
          <p>{gazeStatus === "missing"
            ? "Bring your face into the camera view, then look at the keyboard."
            : "Blink selection is paused until your gaze returns. Look at a key, then blink to select it."}</p>
        </div>
      </div>
    )}
    </>
  );
}
Home.displayName = 'Home';


/* KEY helper component */
const Key = React.forwardRef(({ k, hovered, shifted = false, onActivate }, ref) => (
  <button
    type="button"
    data-value={k}
    aria-label={k === "Heatmap" ? "Open original heatmap" : k === "Shift" ? "Shift" : k.length === 1 ? keyText(k, shifted) : k}
    title={k === "Heatmap" ? "Open original heatmap" : k}
    aria-pressed={k === "Shift" ? shifted : undefined}
    onClick={() => onActivate(k)}
    ref={ref}
    style={{
      fontSize: k.length > 1 ? "clamp(10px, 1.15vw, 18px)" : "clamp(16px, 2.5vw, 36px)",
      padding: "clamp(8px, 1.4vw, 20px) 2px",
      margin: 0,
      minWidth: 0,
      overflowWrap: "anywhere",
      minHeight: 58,
      color: k === "Heatmap" ? "#fff" : "#171717",
      border: "1px solid #dedede",
      borderRadius: 4,
      background: k === "Heatmap" ? (hovered === k ? "#065f46" : "#12805a")
        : (k === "Shift" && shifted ? "#bedaff" : (hovered === k ? "#d3d3d3" : "#f0f0f0")),
      textAlign: "center",
      userSelect: "none",
    }}
  >
    {k === "Heatmap" ? <span style={{ pointerEvents: "none", display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 4, maxWidth: "100%", lineHeight: 1.1 }}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".4"/><rect x="9" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".65"/><rect x="1" y="9" width="5" height="5" rx="1" fill="currentColor" opacity=".8"/><rect x="9" y="9" width="5" height="5" rx="1" fill="currentColor"/></svg>
      <span className={styles.controlLabel}>Heatmap</span>
    </span> : k.length === 1 ? keyText(k, shifted) : <>
      <span className={styles.controlLabel}>{k}</span>
      <span className={styles.compactIcon} aria-hidden="true">{k === "Backspace" ? "⌫" : k === "Enter" ? "↵" : "⇧"}</span>
    </>}
  </button>
));
Key.displayName = "Key";
const Spacer = () => <div style={{ gridColumn: "span 1" }} />;
