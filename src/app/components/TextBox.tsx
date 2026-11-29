"use client";
import React, { useRef } from "react";

export default function TextBox({
  typedText,
  setTypedText,
  suggestions,
  hoveredKey,
  getKeyRef,
  isShiftActive,
  onChooseSuggestion,
  predictionSource,
}) {
  const taRef = useRef(null);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "16px 0 8px" }}>
      {/* textarea */}
      <textarea
        ref={taRef}
        value={typedText}
        onChange={(e) => setTypedText(e.target.value)}
        className="w-1/2 min-h-[120px] p-2 border rounded-md"
        placeholder="Start typing…"
        aria-label="Typed text"
        style={{ boxSizing: "border-box", width: "min(90vw, 900px)", minHeight: 120, padding: 12, border: "1px solid #b7bec8", borderRadius: 8, fontSize: 24, color: "#171717", background: "#fff" }}
      />

      {/* suggestion bar */}
      <div aria-label="Word predictions" style={{ display: "flex", gap: 8, width: "min(90vw, 900px)", padding: 8, boxSizing: "border-box", borderRadius: 8, background: "#1c2533" }}>
        {suggestions.map((w, i) => (
          <button
            key={i}
            type="button"
            data-value={`SUG${i}`}
            ref={getKeyRef(`SUG${i}`)}     /* register as edge-top */
            onClick={() => onChooseSuggestion(i)}
            style={{
              color: "#fff",
              padding: "8px clamp(4px, 1.5vw, 24px)",
              fontSize: "clamp(13px, 2vw, 20px)",
              flex: 1,
              minWidth: 0,
              overflowWrap: "anywhere",
              margin: 0,
              border: "none",
              background: hoveredKey === `SUG${i}` ? "#52657e" : "transparent",
              userSelect: "none",
              cursor: "pointer",
            }}
          >
            {isShiftActive ? w.charAt(0).toUpperCase() + w.slice(1) : w}
          </button>
        ))}
      </div>

      <div aria-live="polite" style={{ minHeight: 18, fontSize: 12, color: "#5c6470" }}>
        {isShiftActive ? "Shift on — next entry capitalized" : predictionSource === "openai" ? "AI word predictions" : "Local word predictions — no API credits needed"}
      </div>
    </div>
  );
}
