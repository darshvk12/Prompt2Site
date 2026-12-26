import 'dotenv/config';

export const trustedOrigins = (process.env.TRUSTED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

export const PORT = Number(process.env.PORT) || 3000;

// Every generation or revision costs this many credits. Nothing is charged until it succeeds.
export const CREDIT_COST = 5;
