import test from "node:test";
import assert from "node:assert/strict";
import { calculateEAR, createBlinkController, isBlinking } from "../src/app/heatmap/blinkDetection.mjs";

function landmarks(closed = false) {
  const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const h = closed ? 0.05 : 0.2;
  const eye = [{ x: 0, y: 0 }, { x: 0.2, y: h }, { x: 0.8, y: h },
    { x: 1, y: 0 }, { x: 0.8, y: -h }, { x: 0.2, y: -h }];
  for (const indices of [[33, 160, 158, 133, 153, 144], [362, 385, 387, 263, 373, 380]]) {
    indices.forEach((index, i) => { points[index] = eye[i]; });
  }
  return points;
}

test("the original main EAR formula separates open and closed eyes", () => {
  assert.equal(isBlinking(landmarks()), false);
  assert.equal(isBlinking(landmarks(true)), true);
  assert.equal(calculateEAR([]), null);
});

test("heatmap return navigation requires a complete blink on the target", () => {
  const controller = createBlinkController();
  controller.update(landmarks(), 0, "keyboard");
  assert.equal(controller.update(landmarks(true), 100, "keyboard").activated, false);
  assert.equal(controller.update(landmarks(true), 2000, "keyboard").activated, false);
  assert.equal(controller.update(landmarks(), 2100, "keyboard").target, "keyboard");
  assert.equal(controller.update(landmarks(), 2200, "keyboard").activated, false);
});

test("looking away or tracking loss prevents accidental return navigation", () => {
  const controller = createBlinkController();
  controller.update(landmarks(), 0, "keyboard");
  controller.update(landmarks(true), 100, "keyboard");
  assert.equal(controller.update(landmarks(), 200, null).activated, false);
  controller.update(landmarks(true), 300, "keyboard");
  controller.update([], 400, null);
  assert.equal(controller.update(landmarks(), 500, "keyboard").activated, false);
});
