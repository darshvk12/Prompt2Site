import 'dotenv/config';
import OpenAI from 'openai';

export interface Tier {
    client: OpenAI;
    // Tried in order. The next one takes over when a model is missing, overloaded or over its limit.
    models: string[];
    maxTokens: number;
    cost: number;
}

export type Quality = 'standard' | 'best';

const list = (value: string) => value.split(',').map((model) => model.trim()).filter(Boolean);

const connect = (apiKey: string, baseURL: string) => new OpenAI({
    apiKey,
    baseURL,
    maxRetries: 0, // retries are handled in services/ai.ts, which knows about model fallback
    timeout: 5 * 60 * 1000,
});

const apiKey = process.env.GROQ_API_KEY || process.env.AI_API_KEY;
if (!apiKey) {
    // Keep the rest of the site up; generation reports the problem itself.
    console.warn('GROQ_API_KEY is not set: website generation will fail until it is.');
}
export const aiConfigured = Boolean(apiKey);

const standard: Tier = {
    client: connect(apiKey || 'missing', process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1'),
    models: list(process.env.AI_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b'),
    maxTokens: Number(process.env.AI_MAX_TOKENS) || 16000,
    cost: 5,
};

// Optional second provider for people who want the strongest model. Anything that speaks the
// OpenAI chat format works. The choice only shows in the app when all three are set.
const { AI_BEST_API_KEY, AI_BEST_API_URL, AI_BEST_MODELS } = process.env;
const best: Tier | null = AI_BEST_API_KEY && AI_BEST_API_URL && AI_BEST_MODELS ? {
    client: connect(AI_BEST_API_KEY, AI_BEST_API_URL),
    models: list(AI_BEST_MODELS),
    maxTokens: Number(process.env.AI_BEST_MAX_TOKENS) || 32000,
    cost: Number(process.env.AI_BEST_COST) || 15,
} : null;

export const tiers = { standard, best };
export const tierFor = (quality: Quality) => (quality === 'best' && best) || standard;
