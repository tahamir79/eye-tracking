// Deterministic English demo vocabulary, not an LLM. No passage is transmitted
// while local mode is active.
export const MAX_INPUT_LENGTH = 10_000;
export const MAX_CONTEXT_LENGTH = 1_000;
const DEFAULTS = ['the', 'and', 'to'];
const STARTERS = ['hello', 'i', 'the'];
const NEXT_WORDS = {
  hello: ['there', 'professor', 'world'],
  hi: ['professor', 'there', 'everyone'],
  i: ['am', 'would', 'can'],
  am: ['using', 'a', 'interested'],
  would: ['like', 'you', 'be'],
  like: ['to', 'this', 'the'],
  can: ['you', 'use', 'help'],
  could: ['you', 'we', 'use'],
  you: ['can', 'are', 'have'],
  we: ['can', 'are', 'have'],
  are: ['you', 'using', 'the'],
  the: ['keyboard', 'user', 'screen'],
  this: ['is', 'keyboard', 'demo'],
  is: ['a', 'the', 'working'],
  a: ['keyboard', 'demo', 'new'],
  an: ['accessible', 'eye', 'interactive'],
  my: ['name', 'research', 'project'],
  name: ['is', 'and', 'for'],
  professor: ['zong', 'is', 'can'],
  zong: ['can', 'is', 'thank'],
  thank: ['you', 'everyone', 'professor'],
  thanks: ['for', 'to', 'everyone'],
  for: ['your', 'the', 'helping'],
  your: ['time', 'help', 'feedback'],
  human: ['computer', 'interaction', 'centered'],
  computer: ['interaction', 'access', 'science'],
  interaction: ['design', 'research', 'and'],
  eye: ['tracking', 'gaze', 'movement'],
  gaze: ['tracking', 'keyboard', 'interaction'],
  tracking: ['keyboard', 'system', 'and'],
  keyboard: ['is', 'and', 'uses'],
  use: ['the', 'my', 'this'],
  using: ['the', 'my', 'eye'],
  research: ['in', 'on', 'and'],
  interested: ['in', 'to', 'and'],
  in: ['human', 'accessibility', 'the'],
  to: ['use', 'the', 'help'],
  accessibility: ['and', 'research', 'is'],
  how: ['are', 'can', 'does'],
  good: ['morning', 'afternoon', 'evening'],
};
const VOCABULARY = [...new Set([
  ...STARTERS, ...DEFAULTS, ...Object.keys(NEXT_WORDS),
  ...Object.values(NEXT_WORDS).flat(),
  'accessible', 'admissions', 'assistive', 'blink', 'blinking', 'calibration',
  'capital', 'color', 'control', 'cursor', 'demonstration', 'design', 'device',
  'eyes', 'hello', 'help', 'heatmap', 'hci', 'interaction', 'interactive',
  'learning', 'letters', 'look', 'looking', 'painting', 'phd', 'prediction',
  'predictions', 'project', 'shift', 'small', 'speech', 'study', 'technology',
  'testing', 'text', 'typing', 'understand', 'welcome', 'word', 'words',
])];

export function localSuggestions(text) {
  const normalized = text.toLowerCase();
  const words = normalized.match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
  if (!words.length) return [...STARTERS];
  const prefix = /([a-z]+(?:'[a-z]*)?)$/.exec(normalized)?.[1] ?? '';
  const previous = words.at(prefix ? -2 : -1);
  const contextual = NEXT_WORDS[previous] ?? DEFAULTS;
  const completions = prefix
    ? [...contextual, ...VOCABULARY].filter((word) => word.startsWith(prefix))
    : contextual;
  return [...new Set([
    ...completions,
    ...(NEXT_WORDS[words.at(-1)] ?? []),
    ...contextual,
    ...DEFAULTS,
  ])].slice(0, 3);
}

export function cleanSuggestions(raw) {
  const words = Array.isArray(raw) ? raw : String(raw).split(/[,\s]+/);
  return [...new Set(words.map((word) => String(word).trim().toLowerCase())
    .filter((word) => /^[a-z]+(?:'[a-z]+)*$/.test(word)))].slice(0, 3);
}

function classifyFailure(error) {
  const code = error?.code ?? error?.error?.code ?? '';
  return /quota|billing|usage_limit/.test(code) ? 'api_quota' : 'provider_unavailable';
}

/** Warm-instance guardrails; these are not an account-wide billing cap. */
export function createSuggestionService({ predict, now = Date.now } = {}) {
  const cache = new Map();
  const inFlight = new Map();
  let blockedUntil = 0;
  let blockedReason = 'provider_unavailable';
  let calls = [];
  let lastCall = -Infinity;

  const local = (text, reason) => ({
    suggestions: localSuggestions(text), source: 'local', reason,
  });
  const remember = (key, result, ttl = 60_000) => {
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key, { result, expires: now() + ttl });
    return result;
  };

  return {
    async suggest(text) {
      if (!text.trim()) return local(text, 'empty');
      if (!predict) return local(text, 'not_configured');
      const context = text.slice(-MAX_CONTEXT_LENGTH);
      const cached = cache.get(context);
      if (cached && cached.expires > now()) return cached.result;
      if (inFlight.has(context)) return inFlight.get(context);
      if (now() < blockedUntil) return local(text, blockedReason);

      calls = calls.filter((time) => now() - time < 60_000);
      if (calls.length >= 30 || now() - lastCall < 750) return local(text, 'rate_limited');
      calls.push(now());
      lastCall = now();

      const request = (async () => {
        try {
          const candidates = cleanSuggestions(await predict(context));
          if (!candidates.length) throw new Error('No word suggestions');
          const suggestions = [...new Set([...candidates, ...localSuggestions(text)])].slice(0, 3);
          return remember(context, { suggestions, source: 'openai' });
        } catch (error) {
          blockedReason = classifyFailure(error);
          blockedUntil = now() + (blockedReason === 'api_quota' ? 15 * 60_000 : 60_000);
          return remember(context, local(text, blockedReason));
        }
      })();
      inFlight.set(context, request);
      try {
        return await request;
      } finally {
        inFlight.delete(context);
      }
    },
  };
}
