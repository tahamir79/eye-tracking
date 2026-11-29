// Extracted from main:src/app/page.js. Keep the existing EAR formula,
// eye-landmark ordering, either-eye rule, threshold and click cooldown.
export const EAR_THRESHOLD = 0.25;
export const BLINK_COOLDOWN_MS = 800;
const LEFT_EYE = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE = [362, 385, 387, 263, 373, 380];

export function calculateEAR(eye) {
  if (!Array.isArray(eye) || eye.length !== 6 || [0, 1, 2, 3, 4, 5].some((index) =>
    !eye[index] || !Number.isFinite(eye[index].x) || !Number.isFinite(eye[index].y))) return null;
  const p2p6 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
  const p3p5 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
  const p1p4 = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
  if (!Number.isFinite(p1p4) || p1p4 <= 0) return null;
  const ratio = (p2p6 + p3p5) / (2.0 * p1p4);
  return Number.isFinite(ratio) ? ratio : null;
}

function readEyes(landmarks) {
  if (!Array.isArray(landmarks)) return null;
  const left = calculateEAR(LEFT_EYE.map((index) => landmarks[index]));
  const right = calculateEAR(RIGHT_EYE.map((index) => landmarks[index]));
  return left === null || right === null ? null : { left, right };
}

export function isBlinking(landmarks) {
  const eyes = readEyes(landmarks);
  return eyes !== null && (eyes.left < EAR_THRESHOLD || eyes.right < EAR_THRESHOLD);
}

// This adapter changes only when a blink is dispatched, not how EAR is measured.
// Reopening is required so one held closure cannot activate play and then sound.
export function createBlinkController() {
  let sawOpen = false;
  let wasClosed = false;
  let latchedTarget = null;
  let lastActivation = -Infinity;

  function reset() {
    sawOpen = false;
    wasClosed = false;
    latchedTarget = null;
    // Keep the cooldown across tracking loss or a hidden tab.
  }

  function update(landmarks, now, target) {
    const eyes = readEyes(landmarks);
    if (!eyes || !Number.isFinite(now)) {
      reset();
      return { closed: false, activated: false, target: null };
    }
    const closed = eyes.left < EAR_THRESHOLD || eyes.right < EAR_THRESHOLD;
    if (closed) {
      if (!wasClosed) latchedTarget = sawOpen ? (target ?? null) : null;
      wasClosed = true;
      return { closed: true, activated: false, target: latchedTarget };
    }

    const activated = wasClosed && latchedTarget !== null &&
      target === latchedTarget && now - lastActivation >= BLINK_COOLDOWN_MS;
    const activatedTarget = activated ? latchedTarget : null;
    if (activated) lastActivation = now;
    sawOpen = true;
    wasClosed = false;
    latchedTarget = null;
    return { closed: false, activated, target: activatedTarget };
  }

  return { update, reset };
}
