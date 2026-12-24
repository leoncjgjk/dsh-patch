# Windowed session titles

Replaces the experimental all-prompts title provider, which sends every human
message and aborts the whole update once the serialized input exceeds its byte
cap (4096 by default), freezing titles in long sessions.

This provider keeps the same scheduling (every new user message), guardrails
(64 output tokens, 60 s deadline, auxiliary model slot) and failure behavior
(a failed update only logs a warning), but frames the input as a head of
messages (`headMessages`, default 2) plus the recent tail, truncated by
`maxInputBytes` (default 16384) instead of aborting.

Configuration lives on the `session-title-windowed` row: `targetWords`,
`targetCjkCharacters`, `headMessages`, `maxInputBytes`, `maxOutputTokens`,
`timeoutMs`. The shipped `optional-session-title-all-prompts` row is disabled
by this bundle so only one all-prompts provider is registered.

All six fields are volatile: edit them on the Settings (or Plugins) page and
the change applies to the next title generation without a restart, and is
persisted back to the profile patch.
