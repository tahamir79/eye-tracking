export const GAZE_TOLERANCE_PX = 24;
export const GAZE_ACQUIRE_MS = 250;
export const GAZE_GUIDANCE_DELAY_MS = 1500;
export const GAZE_STARTUP_GRACE_MS = 2500;

function classify(point, bounds) {
  if (!point || !bounds || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      !['left', 'right', 'top', 'bottom'].every((edge) => Number.isFinite(bounds[edge])) ||
      bounds.left >= bounds.right || bounds.top >= bounds.bottom) return 'missing';
  return point.x >= bounds.left - GAZE_TOLERANCE_PX &&
    point.x <= bounds.right + GAZE_TOLERANCE_PX &&
    point.y >= bounds.top - GAZE_TOLERANCE_PX &&
    point.y <= bounds.bottom + GAZE_TOLERANCE_PX ? 'inside' : 'away';
}

// Use raw, pre-clamp gaze coordinates. A visually steady guidance message does
// not imply input is armed: any outside/missing sample immediately disables it.
export function createGazeGuidance() {
  let startedAt;
  let lastNow;
  let lastFrameAt;
  let insideSince;
  let unavailableSince;
  let currentKind;
  let hasBeenReady;
  let status;
  let canSelect;

  const result = () => ({ status, canSelect });

  function reset() {
    startedAt = null;
    lastNow = null;
    lastFrameAt = null;
    insideSince = null;
    unavailableSince = null;
    currentKind = 'none';
    hasBeenReady = false;
    status = 'waiting';
    canSelect = false;
    return result();
  }

  function timestamp(now) {
    // performance.now() is monotonic in normal use. Do not advance timers from
    // invalid input or rewind them if a caller supplies an older timestamp.
    const time = Number.isFinite(now) ? Math.max(lastNow ?? now, now) : (lastNow ?? 0);
    if (startedAt === null) startedAt = time;
    lastNow = time;
    return time;
  }

  function showUnavailableIfDue(now) {
    const graceFinished = hasBeenReady || now - startedAt >= GAZE_STARTUP_GRACE_MS;
    if (graceFinished && unavailableSince !== null && now - unavailableSince >= GAZE_GUIDANCE_DELAY_MS) {
      status = currentKind === 'away' ? 'away' : 'missing';
    }
  }

  function update(point, bounds, now) {
    const time = timestamp(now);
    // The UI timer may itself have been throttled while the tab was inactive.
    // A newly resumed frame must not inherit acquisition from an old frame.
    if (lastFrameAt !== null && time - lastFrameAt >= GAZE_GUIDANCE_DELAY_MS) {
      canSelect = false;
      insideSince = null;
      currentKind = 'missing';
      unavailableSince = unavailableSince === null ? lastFrameAt : Math.min(unavailableSince, lastFrameAt);
      showUnavailableIfDue(time);
    }
    lastFrameAt = time;
    currentKind = Number.isFinite(now) ? classify(point, bounds) : 'missing';
    if (currentKind === 'inside') {
      unavailableSince = null;
      if (insideSince === null) insideSince = time;
      canSelect = time - insideSince >= GAZE_ACQUIRE_MS;
      if (canSelect) {
        hasBeenReady = true;
        status = 'ready';
      }
    } else {
      canSelect = false;
      insideSince = null;
      // Away and missing share a continuous unavailable interval so alternating
      // face misses and off-target gaze cannot postpone guidance indefinitely.
      if (unavailableSince === null) unavailableSince = time;
      showUnavailableIfDue(time);
    }
    return result();
  }

  function tick(now) {
    const time = timestamp(now);
    if (lastFrameAt === null || time - lastFrameAt >= GAZE_GUIDANCE_DELAY_MS) {
      canSelect = false;
      insideSince = null;
      currentKind = 'missing';
      const missingSince = lastFrameAt ?? startedAt;
      unavailableSince = unavailableSince === null ? missingSince : Math.min(unavailableSince, missingSince);
      showUnavailableIfDue(time);
    } else if (currentKind !== 'inside') {
      showUnavailableIfDue(time);
    }
    // A timer alone never arms input; acquisition requires a fresh inside frame.
    return result();
  }

  reset();
  return { update, tick, reset };
}
