# Keyboard and original heatmap

## Preserved reference

- GitHub branch `version` points to `0bb3edce7d4ab192c0c7bb0187042ed187526f5c`, the current remote `main` at the start of this change.
- Reference keyboard: https://eye-tracking-k6sh.vercel.app/
- Neither `main` nor the reference Vercel project is changed by this work.
- Original heatmap deployment remains https://heat-map-integration.vercel.app/.
- Rainbow and soft-brush deployments remain https://heat-map-full-spectrum.vercel.app/ and https://heat-map-soft-brush.vercel.app/.

## New implementation

- Branch: `keyboard-shift-heatmap`.
- Separate Vercel project: `stahmir79gmailcoms-projects/eye-tracking-keyboard`.
- `/` is the main-branch keyboard with lowercase labels/input by default. Shift capitalizes the next entry, then resets both state and the camera callback's ref. Clicking and blinking share the same action handler.
- The green Heatmap key opens `/heatmap`. Back to keyboard supports a native click or gaze plus a complete blink. Typed text is saved only in this tab's session storage and restored on return.
- `/heatmap` reuses `heatmap` at `cee364a`, not the later rainbow or soft brush: 12 by 8 rectangles, original seven white/blue/black dwell levels, 10-second black threshold, original gaze mapping, 500ms coordinate logs and black cursor. `PaneGrid.jsx` is copied unchanged. Only navigation, browser-only loading and camera cleanup/error handling are added.
- The MediaPipe/EAR landmarks, 0.25 threshold and 800ms blink cooldown come from the existing project. No second camera stream is introduced within a page.

## Predictions and billing

The reference deployment's recent Vercel logs showed `404 model_not_found`: `gpt-3.5-turbo` is deprecated. Those logs did not establish exhausted credits. Buying credits would not resolve that model error.

This deployment uses a small deterministic English prediction/completion vocabulary by default. Its UI explicitly labels these as **local**, not AI. It needs no OpenAI key or credits, and a failed request does not interrupt typing.

Optional provider predictions require both server-only `OPENAI_API_KEY` and an explicit available `OPENAI_PREDICTION_MODEL`. No default retired model, credentials, or billing changes are included. Provider requests are debounced in the UI, bounded to 1,000 characters and 20 output tokens, timed out at 3.5 seconds, cached/deduplicated, and fall back on provider or quota errors. Warm-instance guardrails are not an account-wide spending cap; any paid use still needs account-level controls.

ChatGPT and API billing are separate: https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform

## Verification

Run `npm test`, `npm run build`, then `npm start -- --port 3018`.

Node tests cover input case, word completion/spacing, local prediction output, provider parsing, caching, request deduplication, quota/provider cooldowns and blink navigation. Browser checks cover the real mouse and gaze activation paths, one-shot Shift, suggestions, the 96-tile heatmap, return navigation/draft preservation and narrow-screen overflow. Real webcam accuracy remains a user trial.

The deployment uses the latest patched 14.x framework release, 14.2.35, instead of the reference's 14.2.28. This is not a full framework migration or security audit; Next.js 14 is a legacy release line.

## Verified production deployment — 2026-11-28

- Public keyboard: https://eye-tracking-keyboard.vercel.app/
- Original heatmap route: https://eye-tracking-keyboard.vercel.app/heatmap
- Status/target: READY / production.
- Implementation commit: `1dc10cc` on `keyboard-shift-heatmap`.
- Deployment: `dpl_5jpjS3eLPw3X58kLBBzQVRHHpT2b`.
- Immutable URL: https://eye-tracking-keyboard-f0oi2imaz-stahmir79gmailcoms-projects.vercel.app/
- Vercel build: Next.js 14.2.35; 33 seconds; npm lockfile install and successful static/API output.
- Verification: 14 Node tests; local and public production browser checks for lowercase, one-shot Shift, repeated toggles, shared gaze/mouse input, suggestion completion/spacing/case, 96 original heatmap tiles, draft restoration and 390px mobile layout. No uncaught browser runtime errors.
- The real public prediction API returned HTTP 200 with local suggestions and `reason: not_configured`; no OpenAI key/model was copied or enabled. Invalid-input checks returned HTTP 400 locally.
- Public keyboard/heatmap pages and all four prior public deployment URLs returned HTTP 200. The original `PaneGrid.jsx` blob is unchanged (`d83b53417afa668b0b1004cef7095e830e6a8252`).
- Post-deployment error scan: zero error records in the five-minute Vercel runtime log window checked. No ongoing monitoring is configured by this change; real-user webcam accuracy and blink navigation still need a device trial.
- Browser verification artifacts remain locally in the ignored `.tmp-browser/keyboard-heatmap-results` folder of the original checkout.
