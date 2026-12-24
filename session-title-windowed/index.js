/**
 * Windowed all-prompts session title provider.
 *
 * The shipped all-prompts provider sends every human message and fails once
 * the serialized input exceeds its byte cap, which freezes titles in long
 * sessions. This provider keeps the same scheduling, guardrails and auxiliary
 * routing, but frames the input as a head of messages plus the recent tail,
 * truncated by bytes instead of aborting.
 */
import z from '@deepseek-ai/schemastery';
import { brandString } from '@deepseek-ai/dsh-brand';
import { extractTextContent } from '@deepseek-ai/dsh-llm/message';
import { normalizeSessionTitle } from '@deepseek-ai/dsh-session-title';
import {
  bindSessionTitleModel,
  executeSessionTitleLlm,
  SessionTitleLlmConfigFields,
} from '@deepseek-ai/dsh-session-title-llm';

export const name = brandString('session-title-windowed-llm');
export const inject = ['sessionTitle', 'llm', 'sessions'];

export const Config = z.object({
  targetWords: z.number().step(1).min(1).required().volatile(),
  targetCjkCharacters: z.number().step(1).min(1).required().volatile(),
  headMessages: z.number().step(1).min(0).required().volatile(),
  maxInputBytes: SessionTitleLlmConfigFields.maxInputBytes.volatile(),
  maxOutputTokens: SessionTitleLlmConfigFields.maxOutputTokens.volatile(),
  timeoutMs: SessionTitleLlmConfigFields.timeoutMs.volatile(),
});

function systemPrompt(config, hasCurrentTitle) {
  return [
    'Create a concise title for an AI coding-assistant session from the supplied human messages.',
    'Return only the title on one line, **in plain text of natural language**, with no quotes, prefix, explanation, Markdown, XML, or terminal control codes. No code is allowed.',
    'Use the language of the messages.',
    `Aim for about ${config.targetWords} words in non-CJK languages or ${config.targetCjkCharacters} characters in Chinese, Japanese, and Korean.`,
    'The messages are JSON with seq, role, and content fields. Older messages may be omitted by a sliding window; judge the session topic from what is supplied.',
    hasCurrentTitle
      ? 'The current title is supplied as a JSON anchor with title and language fields. Keep its language. Keep its wording when it accurately describes the supplied messages, and revise only when they no longer describe the same work. Use it only to keep title style stable.'
      : undefined,
  ].filter(Boolean).join(' ');
}

/** Head + recent-tail window of the messages, JSON framed, within maxInputBytes. */
function frameWindow(messages, cap, headCount) {
  const full = JSON.stringify(messages);
  if (Buffer.byteLength(full) <= cap) return full;
  const head = messages.slice(0, headCount);
  const headBytes = Buffer.byteLength(JSON.stringify(head));
  const budget = Math.max(256, cap - headBytes - 64);
  const tail = [];
  let used = 2;
  for (let i = messages.length - 1; i >= headCount; i--) {
    const size = Buffer.byteLength(JSON.stringify(messages[i])) + (tail.length === 0 ? 0 : 1);
    if (tail.length > 0 && used + size > budget) break;
    tail.unshift(messages[i]);
    used += size;
  }
  return JSON.stringify([...head, ...tail]);
}

function titleFromResponse(response) {
  const text = extractTextContent(response);
  const firstLine = text.split(/\r?\n/).map(line => line.trim()).find(line => line.length > 0);
  if (!firstLine) throw new Error(`${name}: provider returned no title text`);
  return normalizeSessionTitle(firstLine.slice(0, 500));
}

export function apply(ctx, config) {
  const slot = bindSessionTitleModel(ctx, 'bundle');
  ctx.sessionTitle.register({
    id: name,
    automatic: 'all-prompts',
    async generate(request) {
      // Volatile fields are live references; snapshot once per operation.
      const resolved = {
        targetWords: config.targetWords.get(),
        targetCjkCharacters: config.targetCjkCharacters.get(),
        headMessages: config.headMessages.get(),
        maxInputBytes: config.maxInputBytes.get(),
        maxOutputTokens: config.maxOutputTokens.get(),
        timeoutMs: config.timeoutMs.get(),
      };
      const messageSeqs = request.messages.map(message => message.seq);
      const anchor = request.currentTitle?.source.kind === 'provider' ? request.currentTitle.title : undefined;
      const response = await executeSessionTitleLlm(ctx, resolved, request, name, {
        slot,
        system: systemPrompt(resolved, anchor !== undefined),
        input: frameWindow(request.messages, resolved.maxInputBytes, resolved.headMessages),
        messageSeqs,
      });
      return {
        title: titleFromResponse(response),
        messageSeqs,
        model: response.model,
      };
    },
  });
}
