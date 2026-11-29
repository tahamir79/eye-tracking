import test from "node:test";
import assert from "node:assert/strict";
import { keyText, insertSuggestion } from "../src/app/lib/keyboardInput.mjs";

test("letters are lowercase by default and uppercase only when shifted", () => {
  assert.equal(keyText("A"), "a");
  assert.equal(keyText("a", true), "A");
  assert.equal(keyText("a", false), "a");
  assert.equal(keyText("1", true), "1");
});

test("suggestions have no leading space and complete partial words", () => {
  assert.equal(insertSuggestion("", "the"), "the ");
  assert.equal(insertSuggestion("he", "hello"), "hello ");
  assert.equal(insertSuggestion("say he", "hello"), "say hello ");
  assert.equal(insertSuggestion("hello ", "world"), "hello world ");
  assert.equal(insertSuggestion("hello", "world"), "hello world ");
  assert.equal(insertSuggestion("hello\n", "world"), "hello\nworld ");
});

test("Shift capitalizes the selected suggestion consistently", () => {
  assert.equal(insertSuggestion("", "hello", true), "Hello ");
  assert.equal(insertSuggestion("he", "hello", true), "Hello ");
  assert.equal(insertSuggestion("", "THE", false), "the ");
});
