import 'dotenv/config';
import OpenAI from 'openai';

const apiKey = process.env.GROQ_API_KEY || process.env.AI_API_KEY;
const baseURL = process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1';

if (!apiKey) {
    // Keep the rest of the site up; generation reports the problem itself.
    console.warn('GROQ_API_KEY is not set: website generation will fail until it is.');
}

export const aiConfigured = Boolean(apiKey);

// Tried in order. The next one takes over when a model is missing, overloaded or over its limit.
export const models = (process.env.AI_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean);

const openai = new OpenAI({
    apiKey: apiKey || 'missing',
    baseURL,
    maxRetries: 0, // retries are handled in services/ai.ts, which knows about model fallback
    timeout: 5 * 60 * 1000,
});

export default openai;
