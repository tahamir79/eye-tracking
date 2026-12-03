# Guided gaze keyboard demo

This version extends `keyboard-shift-heatmap` at `7fdc5f4` on the separate `keyboard-guided-demo` branch. The previous keyboard URL, `version` reference and all heatmap deployments stay unchanged. Use the separate Vercel project `stahmir79gmailcoms-projects/eye-tracking-guided-demo`.

## Opening guide

The first keyboard visit in a browser tab shows three instructions: use fullscreen for the best experience, look at a letter and blink to select it, and bring gaze back to the keyboard when looking away. Camera access starts only after the user starts the demo.

The primary button requests native fullscreen from a real click or keyboard activation, then starts the demo. F11 is also explained. Fullscreen denial or an unsupported browser keeps a friendly fallback message visible; Start without fullscreen and Escape both remain available. The modal traps keyboard focus and the keyboard behind it is inert.

Completion is stored as `gaze-keyboard-guide-v1=complete` in tab session storage so returning from the heatmap does not repeat setup. If storage is unavailable the demo still starts, although a future page visit can show setup again.

## Live gaze guidance

The existing MediaPipe landmarks, gaze mapping, EAR formula, 0.25 threshold, 800ms blink cooldown, keyboard, predictions and original heatmap are reused. No additional camera stream or external API is introduced.

- Test the raw gaze estimate before the old keyboard-edge clamp, using the keyboard/suggestion bounds with a 24px tolerance.
- Pause gaze selection immediately on an outside or missing-face sample. Mouse and touch input remain usable.
- After 1.5 seconds of continuous look-away, show a nonblocking Bring your gaze back to the keyboard reminder. Missing face/tracking frames use a separate Face not detected message.
- Allow 2.5 seconds of initial tracking grace after camera startup, and require 250ms of fresh stable inside samples before selection resumes. A timer alone cannot rearm input.
- Pause/reacquire on tab visibility changes. Watch for missing frames without restarting the camera. Camera errors use the existing permission/failure message rather than an additional gaze reminder.
- Require open eyes followed by a fresh closed-eye transition so one held closure cannot select repeatedly or select immediately on returning from a look-away.

## Verification

`npm test` covers all 23 input, prediction, blink and gaze-guidance tests. Build with `npm run build`; start with `npm start -- --port 3020`.

The browser verification flow is: initial guide → fullscreen or optional skip → one camera start → raw gaze region/landmark callbacks → delayed reminder/selection pause → stable return/blink selection → heatmap and back with draft preserved. Verify desktop, 390px mobile, keyboard focus, denied fullscreen/camera, and local prediction responses. Deterministic landmark fixtures validate application behavior, not real-user gaze accuracy; a webcam trial is still required.

No API credentials or billing changes are required. Predictions remain explicitly labeled local unless an available OpenAI model and key are deliberately configured server-side.
