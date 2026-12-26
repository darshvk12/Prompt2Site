import type OpenAI from 'openai';
import openai, { aiConfigured, models } from '../configs/openai';
import { HttpError } from '../lib/http';
import { applyEdits, extractHtml, finalizeHtml, isCompleteHtml, parseEdits } from '../lib/html';
import { BRIEF_PROMPT, EDIT_PROMPT, GENERATE_PROMPT, REWRITE_PROMPT } from './prompts';

type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

interface StreamOptions {
    signal: AbortSignal;
    maxTokens: number;
    onText?: (delta: string) => void;
    // Called when an attempt died part way and its text must be thrown away.
    onRestart?: () => void;
    json?: boolean;
}

const MAX_TOKENS = Number(process.env.AI_MAX_TOKENS) || 16000;
const MIN_TOKENS = 3000;
const MAX_WAIT_SECONDS = 65;
const MAX_CONTINUATIONS = 4;

const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
        const abort = () => {
            clearTimeout(timer);
            reject(new HttpError(499, 'Generation stopped.'));
        };
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', abort);
            resolve();
        }, ms);
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
    });

const retryAfter = (error: any) => {
    const header = Number(error?.headers?.get?.('retry-after') ?? error?.headers?.['retry-after']);
    return Number.isFinite(header) && header > 0 ? header : 0;
};

// One model reply, surviving rate limits, oversized requests, dropped connections and retired models.
const complete = async (messages: Message[], options: StreamOptions) => {
    if (!aiConfigured) throw new HttpError(503, 'The AI service is not configured on the server.');
    let lastError: any;

    for (const model of models) {
        let maxTokens = options.maxTokens;
        for (let attempt = 0; attempt < 4; attempt++) {
            let text = '';
            try {
                const stream = await openai.chat.completions.create({
                    model,
                    messages,
                    stream: true,
                    max_completion_tokens: maxTokens,
                    ...(options.json ? { response_format: { type: 'json_object' as const } } : {}),
                    // Reasoning is billed against the reply's budget. Left at the default it used
                    // most of it up, which is why pages came back cut in half.
                    ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' as const, include_reasoning: false } : {}),
                }, { signal: options.signal });

                let finish: string | null = null;
                for await (const chunk of stream) {
                    const delta = chunk.choices[0]?.delta?.content || '';
                    if (delta) {
                        text += delta;
                        options.onText?.(delta);
                    }
                    finish = chunk.choices[0]?.finish_reason || finish;
                }
                if (!finish) throw new Error('The connection to the model closed early');
                if (!text.trim() && finish !== 'length') throw new Error('The model sent an empty reply');
                return { text, truncated: finish === 'length' };
            } catch (error: any) {
                if (options.signal.aborted) throw new HttpError(499, 'Generation stopped.');
                lastError = error;
                if (text) options.onRestart?.();
                console.warn(`[ai] ${model} attempt ${attempt + 1}: ${error?.status || ''} ${error?.message}`);

                if (error?.status === 401 || error?.status === 403) {
                    throw new HttpError(503, 'The AI service rejected the server\'s API key.');
                }
                // Asking for more tokens than the plan allows at once: ask for fewer.
                if (error?.status === 413 || (error?.status === 400 && /max_(completion_)?tokens/i.test(error?.message))) {
                    if (maxTokens <= MIN_TOKENS) break;
                    maxTokens = Math.max(MIN_TOKENS, Math.floor(maxTokens / 2));
                    continue;
                }
                if (error?.status === 429) {
                    const wait = retryAfter(error) || 5 * (attempt + 1);
                    if (wait > MAX_WAIT_SECONDS) break;
                    await sleep(wait * 1000 + 300, options.signal);
                    continue;
                }
                // Unknown or retired model, or a request it will never accept.
                if (error?.status >= 400 && error?.status < 500) break;
                await sleep(1000 * (attempt + 1), options.signal);
            }
        }
    }

    console.error('[ai] every model failed:', lastError?.message);
    if (lastError?.status === 429) throw new HttpError(503, 'The AI service is at its limit right now. Try again in a few minutes.');
    if (lastError?.status === 413) throw new HttpError(503, 'This page is too large for the current AI plan. Try a smaller change.');
    throw new HttpError(503, 'The AI service did not respond. Please try again.');
};

export interface Progress {
    signal: AbortSignal;
    onPhase: (phase: 'planning' | 'writing' | 'editing' | 'finishing') => void;
    onText: (delta: string) => void;
    onReset: (text: string) => void;
}

// Streams a full page, asking the model to carry on whenever it runs out of room.
const writePage = async (messages: Message[], progress: Progress) => {
    let html = '';
    for (let round = 0; round <= MAX_CONTINUATIONS; round++) {
        const kept = html;
        const request: Message[] = round === 0 ? messages : [
            ...messages,
            { role: 'assistant', content: html },
            { role: 'user', content: 'You were cut off. Continue from the exact character where you stopped. Do not repeat anything, do not restart, no commentary. End with </html>.' },
        ];
        const { text, truncated } = await complete(request, {
            signal: progress.signal,
            maxTokens: MAX_TOKENS,
            onText: progress.onText,
            onRestart: () => progress.onReset(kept),
        });
        const piece = round === 0 ? text : text.replace(/^\s*```(?:html)?\n/i, '');
        // Some models start over instead of continuing.
        html = round > 0 && /^\s*<!doctype html/i.test(piece) ? piece : kept + piece;
        if (isCompleteHtml(html) || !truncated) break;
    }
    progress.onPhase('finishing');
    return finalizeHtml(html);
};

export const writeBrief = async (prompt: string, signal: AbortSignal) => {
    try {
        const { text } = await complete([
            { role: 'system', content: BRIEF_PROMPT },
            { role: 'user', content: prompt },
        ], { signal, maxTokens: 1500, json: true });
        const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
        return {
            name: typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 60) : '',
            brief: typeof parsed.brief === 'string' ? parsed.brief.trim() : '',
        };
    } catch (error) {
        // The brief only improves the result, so carry on with the request as written.
        if (signal.aborted || (error instanceof HttpError && /API key|configured/.test(error.message))) throw error;
        return { name: '', brief: '' };
    }
};

export const generateSite = async (prompt: string, brief: string, progress: Progress) => {
    progress.onPhase('writing');
    const messages: Message[] = [
        { role: 'system', content: GENERATE_PROMPT },
        { role: 'user', content: `Client request:\n${prompt}${brief ? `\n\nDesign brief:\n${brief}` : ''}` },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
        const html = await writePage(messages, progress);
        if (html) return html;
        progress.onReset('');
        progress.onPhase('writing');
    }
    throw new HttpError(502, 'The AI did not return a usable page. Please try again.');
};

export const reviseSite = async (html: string, request: string, target: string, progress: Progress) => {
    const messages = (system: string): Message[] => [
        { role: 'system', content: system },
        {
            role: 'user',
            content: `Current HTML:\n${html}\n\nChange request:\n${request}${target ? `\n\nThe client pointed at this element, so apply the request to it:\n${target}` : ''}`,
        },
    ];

    // Small edits first: faster, cheaper, and the rest of the page cannot drift.
    progress.onPhase('editing');
    const { text } = await complete(messages(EDIT_PROMPT), {
        signal: progress.signal,
        maxTokens: Math.min(MAX_TOKENS, 8000),
        onText: progress.onText,
        onRestart: () => progress.onReset(''),
    });
    const edits = parseEdits(text);
    const edited = edits.length ? applyEdits(html, edits) : null;
    const unchanged = html.replace(/\r\n/g, '\n');
    if (edited && edited !== unchanged) {
        const page = finalizeHtml(edited);
        if (page) return page;
    }
    // The model ignored the format and sent the whole page: that is fine too.
    if (!edits.length && isCompleteHtml(text)) {
        const page = finalizeHtml(extractHtml(text));
        if (page) return page;
    }

    progress.onReset('');
    progress.onPhase('writing');
    const page = await writePage(messages(REWRITE_PROMPT), progress);
    if (!page) throw new HttpError(502, 'The AI could not apply that change. Try wording it differently.');
    return page;
};
