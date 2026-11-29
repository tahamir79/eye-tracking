/* ===========================================================
   page.js  – gaze keyboard + heat-map + on-screen coordinates
   =========================================================== */
"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { FaceMesh } from "@mediapipe/face_mesh";
import { Camera   } from "@mediapipe/camera_utils";
import { PaneGrid, defaultPanes, COLS, ROWS } from "./PaneGrid";

import { createBlinkController, isBlinking } from "./blinkDetection.mjs";

/* ---------- constants ------------------------------------ */
const GAZE_SCALE     = 5.0;          // sensitivity
const LOG_EVERY_MS   = 500;          // half-second logging cadence

/* ==========  MAIN COMPONENT  ============================== */
export default function OriginalHeatmap() {
  const videoRef   = useRef(null);
  const backRef = useRef(null);
  const blinkController = useRef(createBlinkController());
  const lastOpenNavigation = useRef(null);
  const [overBack, setOverBack] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const faceMesh   = useRef(null);
  const lastT      = useRef(performance.now());

  /* gaze & dwell */
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [panes,     setPanes    ] = useState(defaultPanes);
  const currentPane = useRef(null);

  /* on-screen coordinate log */
  const [logs, setLogs]   = useState([]);          // array of strings
  const lastLogT          = useRef(performance.now());

  /* --------------------------------------------------------
     REF HELPER so PaneGrid can store DOM nodes for hit-test
     ------------------------------------------------------ */
  const paneRefs = useRef({});
  const getPaneRef = (id, el) => { if (el) paneRefs.current[id] = el; };

  /* ---------- init MediaPipe FaceMesh -------------------- */
  useEffect(() => {
    faceMesh.current = new FaceMesh({
      locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}`,
    });
    faceMesh.current.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }, []);

  /* ---------- main vision loop --------------------------- */
  useEffect(() => {
    if (!faceMesh.current) return;
    let active = true;
    const mesh = faceMesh.current;

    faceMesh.current.onResults(({ multiFaceLandmarks }) => {
      if (!active) return;
      const now  = performance.now();
      const dt   = now - lastT.current;      /* ms since prev frame */
      lastT.current = now;

      /* accumulate dwell time on current tile */
      if (currentPane.current !== null) {
        setPanes((p) =>
          p.map((tile) =>
            tile.id === currentPane.current
              ? { ...tile, dwellMs: tile.dwellMs + dt }
              : tile
          )
        );
      }

      /* ---- gaze & hit-test -------------------------------- */
      if (multiFaceLandmarks?.length) {
        const lm = multiFaceLandmarks[0];

        /* simple iris centre average → (x,y) 0-1 */
        const gx = ( (lm[33].x + lm[263].x) / 2 );
        const gy = ( (lm[159].y + lm[386].y) / 2 );
        const screenX = (1 - (0.5 + GAZE_SCALE * (gx - 0.5))) * innerWidth;
        const screenY = (0.5 + GAZE_SCALE * (gy - 0.5)) * innerHeight;

        // Only the navigation action uses EAR. Painting retains the original gaze math.
        if (!isBlinking(lm)) {
          const rect = backRef.current?.getBoundingClientRect();
          lastOpenNavigation.current = rect && screenX >= rect.left && screenX <= rect.right &&
            screenY >= rect.top && screenY <= rect.bottom ? "keyboard" : null;
          setOverBack(lastOpenNavigation.current !== null);
        }
        const navigation = blinkController.current.update(lm, now, lastOpenNavigation.current);
        if (navigation.activated) window.location.assign("/");
        setCursorPos({ x: screenX, y: screenY });

        const hit = document.elementFromPoint(screenX, screenY);
        const id  = hit?.dataset?.paneId ? parseInt(hit.dataset.paneId, 10) : null;
        currentPane.current = id;

        /* ---- coordinate log every LOG_EVERY_MS ------------ */
        if (id !== null && now - lastLogT.current >= LOG_EVERY_MS) {
          const col = id % COLS;                       // 0 → left
          const rowTop = Math.floor(id / COLS);        // 0 → top
          const row = ROWS - 1 - rowTop;               // 0 → bottom
          const stamp = new Date().toLocaleTimeString();
          const line  = `(${col}, ${row}) @ ${stamp}`;
          setLogs((prev) => [...prev.slice(-29), line]); // keep last 30
          lastLogT.current = now;
        }
      }
    });

    /* camera start ---------------------------------------- */
    const video = videoRef.current;
    const cam = new Camera(video, {
      onFrame: async () => {
        if (!active) return;
        try { await mesh.send({ image: video }); }
        catch { if (active) setCameraError("Gaze tracking is unavailable. Please reload and check camera access."); }
      },
      width: 640,
      height: 480,
    });
    const stopCamera = () => {
      cam.stop();
      video.srcObject?.getTracks().forEach((track) => track.stop());
    };
    cam.start().then(() => { if (!active) stopCamera(); }).catch(() => {
      if (active) setCameraError("Allow camera access to paint with your gaze. The Back to keyboard button also works with a mouse or touch.");
    });
    return () => {
      active = false;
      stopCamera();
      void mesh.close().catch(() => {});
    };
  }, []);

  /* ------------------  UI  ------------------------------- */
  return (
    <div style={{ height: "100vh", overflow: "hidden", position: "relative" }}>
      <a href="/" ref={backRef} data-value="BackToKeyboard"
        style={{ position: "fixed", top: 12, left: 12, zIndex: 5, padding: "16px 20px",
          borderRadius: 8, background: overBack ? "#065f46" : "#12805a", color: "#fff",
          textDecoration: "none", fontSize: 16, boxShadow: "0 2px 10px #0002" }}>
        ← Back to keyboard
      </a>
      <div style={{ position: "fixed", bottom: 12, left: 12, zIndex: 5, fontSize: 12,
        padding: "8px 12px", borderRadius: 6, background: "#fffffff0", color: "#334155",
        pointerEvents: "none", maxWidth: "min(520px, 85vw)" }}>
        Original heatmap · Press F11 for full screen. Look at Back to keyboard and blink to return.
        {cameraError && <div role="status" style={{ marginTop: 6 }}>{cameraError}</div>}
      </div>
      {/* hidden webcam */}
      <video ref={videoRef} style={{ display: "none" }} />

      {/* full-screen heat-map grid */}
      <PaneGrid panes={panes} getPaneRef={getPaneRef} />

      {/* gaze cursor */}
      <div
        style={{
          position: "fixed",
          left: cursorPos.x - 6,
          top:  cursorPos.y - 6,
          width: 12,
          height: 12,
          borderRadius: "50%",
          background: "rgba(0,0,0,0.75)",
          pointerEvents: "none",
          zIndex: 3,
        }}
      />

      {/* coordinate log (top-right) */}
      <div
        style={{
          position: "fixed",
          right: 6,
          top:   6,
          fontSize: 12,
          lineHeight: "1.3em",
          color: "#000",
          textAlign: "left",
          zIndex: 4,
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        {logs.map((ln, i) => (
          <div key={i}>{ln}</div>
        ))}
      </div>
    </div>
  );
}
