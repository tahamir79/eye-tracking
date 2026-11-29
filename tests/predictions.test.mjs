import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localSuggestions, cleanSuggestions, createSuggestionService, MAX_CONTEXT_LENGTH,
} from '../src/app/lib/predictions.mjs';

test('local predictions are three lowercase words, including empty and unknown passages', () => {
  for (const text of ['', 'Hello ', 'I would like to ', 'Professor ', '???', 'zzzz']) {
    const result = localSuggestions(text);
    assert.equal(result.length, 3);
    assert.equal(new Set(result).size, 3);
    assert.ok(result.every((word) => /^[a-z]+(?:'[a-z]+)*$/.test(word)));
  }
  assert.deepEqual(localSuggestions('Professor '), ['zong', 'is', 'can']);
  assert.equal(localSuggestions('I am interested in hu')[0], 'human');
});

test('provider output is lowercased, sanitized, deduplicated and bounded', () => {
  assert.deepEqual(cleanSuggestions('Hello, THERE, hello, world, extra'), ['hello', 'there', 'world']);
  assert.deepEqual(cleanSuggestions('<script>, 123, and'), ['and']);
});

test('missing provider works entirely locally', async () => {
  const result = await createSuggestionService().suggest('hello ');
  assert.equal(result.source, 'local');
  assert.equal(result.reason, 'not_configured');
  assert.deepEqual(result.suggestions, ['there', 'professor', 'world']);
});

test('successful predictions are cached and context is bounded', async () => {
  let calls = 0;
  const service = createSuggestionService({ predict: async (text) => {
    calls++;
    assert.ok(text.length <= MAX_CONTEXT_LENGTH);
    return 'Keyboard, SCREEN, control';
  } });
  const text = `${'long passage '.repeat(200)}hello `;
  const first = await service.suggest(text);
  assert.equal(first.source, 'openai');
  assert.deepEqual(first.suggestions, ['keyboard', 'screen', 'control']);
  assert.deepEqual(await service.suggest(text), first);
  assert.equal(calls, 1);
});

test('quota exhaustion falls back and opens a fifteen-minute circuit', async () => {
  let clock = 0;
  let calls = 0;
  const service = createSuggestionService({ now: () => clock, predict: async () => {
    calls++;
    throw Object.assign(new Error('not exposed'), { code: 'insufficient_quota' });
  } });
  const result = await service.suggest('hello ');
  assert.equal(result.source, 'local');
  assert.equal(result.reason, 'api_quota');
  clock += 5 * 60_000;
  assert.equal((await service.suggest('professor ')).reason, 'api_quota');
  assert.equal(calls, 1);
  clock += 11 * 60_000;
  await service.suggest('professor ');
  assert.equal(calls, 2);
});

test('temporary provider failure recovers after the cooldown', async () => {
  let clock = 0;
  let calls = 0;
  const service = createSuggestionService({ now: () => clock, predict: async () => {
    if (++calls === 1) throw new Error('network unavailable');
    return 'one,two,three';
  } });
  assert.equal((await service.suggest('hello ')).source, 'local');
  clock = 61_000;
  assert.equal((await service.suggest('hello ')).source, 'openai');
});

test('parallel identical requests share one provider call', async () => {
  let calls = 0;
  const service = createSuggestionService({ predict: async () => {
    calls++;
    return 'one,two,three';
  } });
  const results = await Promise.all([service.suggest('hello '), service.suggest('hello ')]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(calls, 1);
});

test('rapid distinct requests fall back without additional provider spend', async () => {
  let calls = 0;
  const service = createSuggestionService({ now: () => 1000, predict: async () => {
    calls++;
    return 'one,two,three';
  } });
  await service.suggest('hello ');
  assert.equal((await service.suggest('different ')).reason, 'rate_limited');
  assert.equal(calls, 1);
});
