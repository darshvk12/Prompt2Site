import type OpenAI from 'openai';
import { aiConfigured, tiers, type Tier } from '../configs/openai';
import { HttpError, TooLargeError } from '../lib/http';
import { applyEdits, applyWhatFits, extractHtml, finalizeHtml, isCompleteHtml, parseEdits } from '../lib/html';
import { findDesign, offerDesigns, type Design } from './designs';
import { inspect } from './inspect';
import { briefPrompt, EDIT_PROMPT, GENERATE_PROMPT, POLISH_PROMPT, QUESTIONS_PROMPT, REWRITE_PROMPT } from './prompts';

type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

interface StreamOptions {
    signal: AbortSignal;
    maxTokens: number;
    onText?: (delta: string) => void;
    // Called when an attempt died part way and its text must be thrown away.
    onRestart?: () => void;
    json?: boolean;
    tier?: Tier;
    models?: string[];
    // Let the model think before writing, when there is room for it.
    think?: boolean;
}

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
    const tier = options.tier || tiers.standard;
    if (tier === tiers.standard && !aiConfigured) throw new HttpError(503, 'The AI service is not configured on the server.');
    let lastError: any;

    for (const model of options.models || tier.models) {
        let maxTokens = options.maxTokens;
        let think = Boolean(options.think);
        for (let attempt = 0; attempt < 4; attempt++) {
            let text = '';
            try {
                const stream = await tier.client.chat.completions.create({
                    model,
                    messages,
                    stream: true,
                    max_completion_tokens: maxTokens,
                    ...(options.json ? { response_format: { type: 'json_object' as const } } : {}),
                    // Reasoning is billed against the reply's budget. With a small budget it uses
                    // most of it up and the page comes back cut in half.
                    ...(model.includes('gpt-oss') ? { reasoning_effort: think && maxTokens >= 12000 ? 'medium' as const : 'low' as const, include_reasoning: false } : {}),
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
                if (!text.trim()) {
                    think = false;
                    throw new Error('The model sent an empty reply');
                }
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
    if (lastError?.status === 413) throw new TooLargeError(503, 'This page is too large for the current AI plan. Try a smaller change.');
    throw new HttpError(503, 'The AI service did not respond. Please try again.');
};

export interface Progress {
    signal: AbortSignal;
    onPhase: (phase: 'planning' | 'writing' | 'editing' | 'polishing' | 'finishing') => void;
    onText: (delta: string) => void;
    onReset: (text: string) => void;
}

const excerpt = (html: string) => {
    const ids = [...html.matchAll(/<(?:section|main|footer|header)\b[^>]*\sid="([^"]+)"/g)].map((match) => match[1]);
    return `You already wrote most of the page and were cut off. It starts like this:
${html.slice(0, 2200)}
[...]
Sections already written: ${ids.join(', ') || 'the opening ones'}. It ends like this:
${html.slice(-2600)}
`;
};

// Streams a full page, asking the model to carry on whenever it runs out of room.
const writePage = async (messages: Message[], progress: Progress, tier: Tier = tiers.standard) => {
    let html = '';
    let brief = false;
    for (let round = 0; round <= MAX_CONTINUATIONS; round++) {
        const kept = html;
        const request: Message[] = round === 0 ? messages : [
            ...messages,
            ...(brief ? [] : [{ role: 'assistant' as const, content: html }]),
            { role: 'user', content: `${brief ? excerpt(html) : 'You were cut off.'} Continue from the exact character where you stopped. Do not repeat anything, do not restart, no commentary. End with </html>.` },
        ];
        let reply: { text: string; truncated: boolean };
        try {
            reply = await complete(request, {
                signal: progress.signal,
                maxTokens: tier.maxTokens,
                tier,
                think: round === 0,
                onText: progress.onText,
                onRestart: () => progress.onReset(kept),
            });
        } catch (error) {
            // Small plans cannot take the whole page back in. Its head and its last lines are
            // enough to carry on in the same style.
            if (!(error instanceof TooLargeError) || round === 0 || brief || html.length < 6000) throw error;
            brief = true;
            round--;
            continue;
        }
        const { text, truncated } = reply;
        const piece = round === 0 ? text : text.replace(/^\s*```(?:html)?\n/i, '');
        // Some models start over instead of continuing.
        html = round > 0 && /^\s*<!doctype html/i.test(piece) ? piece : kept + piece;
        if (isCompleteHtml(html) || !truncated) break;
    }
    progress.onPhase('finishing');
    return finalizeHtml(html);
};

const readJson = (text: string) => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

const line = (value: unknown, length: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, length) : '');

export interface Question {
    label: string;
    hint: string;
}

const usualQuestions: Question[] = [
    { label: 'What is it called?', hint: 'The name to show at the top of the site' },
    { label: 'What do you offer, and for how much?', hint: 'A few items or services with their prices' },
    { label: 'Where are you, and when are you open?', hint: 'City or address, and your hours' },
    { label: 'How should people reach you?', hint: 'Phone, WhatsApp, email or Instagram' },
];

// Someone is waiting on this one, so it uses the quickest model and gives up early.
export const askQuestions = async (prompt: string): Promise<Question[]> => {
    try {
        const { text } = await complete([
            { role: 'system', content: QUESTIONS_PROMPT },
            { role: 'user', content: prompt },
        ], { signal: AbortSignal.timeout(9000), maxTokens: 1200, json: true, models: [...tiers.standard.models].reverse() });
        const { questions } = readJson(text);
        const usable = (Array.isArray(questions) ? questions : [])
            .map((question: any) => ({ label: line(question?.label, 90), hint: line(question?.hint, 140) }))
            .filter((question) => question.label)
            .slice(0, 4);
        return usable.length ? usable : usualQuestions;
    } catch {
        return usualQuestions;
    }
};

export const writeBrief = async (prompt: string, signal: AbortSignal, tier: Tier = tiers.standard) => {
    const offered = offerDesigns();
    try {
        const { text } = await complete([
            { role: 'system', content: briefPrompt(offered) },
            { role: 'user', content: prompt },
        ], { signal, maxTokens: 2000, json: true, tier });
        const parsed = readJson(text);
        return {
            name: typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 60) : '',
            brief: typeof parsed.brief === 'string' ? parsed.brief.trim() : '',
            design: findDesign(parsed.design) || offered[0],
        };
    } catch (error) {
        // The brief only improves the result, so carry on with the request as written.
        if (signal.aborted || (error instanceof HttpError && /API key|configured/.test(error.message))) throw error;
        return { name: '', brief: '', design: offered[0] };
    }
};

// A second look at the finished page. It can only make things better: whatever goes wrong here,
// the page that was already written is kept.
const polish = async (html: string, brief: string, photos: string[], progress: Progress, tier: Tier) => {
    progress.onPhase('polishing');
    const before = inspect(html, photos);
    try {
        const { text } = await complete([
            { role: 'system', content: POLISH_PROMPT },
            { role: 'user', content: `Design brief:\n${brief || 'None'}\n\nProblems found:\n${before.map((problem) => `- ${problem}`).join('\n') || '- None found automatically'}\n\nCurrent HTML:\n${html}` },
        ], {
            signal: AbortSignal.any([progress.signal, AbortSignal.timeout(100_000)]),
            maxTokens: Math.min(tier.maxTokens, 10000),
            tier,
        });
        const page = finalizeHtml(applyWhatFits(html, parseEdits(text)));
        if (!page || page.length < html.length * 0.75) return html;
        return inspect(page, photos).length <= before.length ? page : html;
    } catch (error: any) {
        if (progress.signal.aborted) throw error;
        console.warn('[ai] review skipped:', error?.message);
        return html;
    }
};

export interface SitePlan {
    prompt: string;
    brief: string;
    design: Design;
    photos: string[];
    tier: Tier;
}

export const generateSite = async ({ prompt, brief, design, photos, tier }: SitePlan, progress: Progress) => {
    progress.onPhase('writing');
    const messages: Message[] = [
        { role: 'system', content: GENERATE_PROMPT },
        { role: 'user', content: `Client request:\n${prompt}${brief ? `\n\nDesign brief:\n${brief}` : ''}\n\nComposition:\n${design.recipe}` },
    ];
    for (let attempt = 0; attempt < 2; attempt++) {
        const html = await writePage(messages, progress, tier);
        if (html) return polish(html, brief, photos, progress, tier);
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
        maxTokens: Math.min(tiers.standard.maxTokens, 8000),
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
