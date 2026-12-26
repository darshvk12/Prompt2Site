import { randomUUID } from 'node:crypto';
import prisma from '../lib/prisma';
import { tierFor, tiers, type Quality } from '../configs/openai';
import { HttpError } from '../lib/http';
import { photosIn } from './request';
import { generateSite, Progress, reviseSite, writeBrief } from './ai';

type Phase = 'planning' | 'writing' | 'editing' | 'polishing' | 'finishing' | 'done' | 'failed';

interface Job {
    id: string;
    userId: string;
    kind: 'create' | 'revise';
    phase: Phase;
    text: string;
    // Goes up whenever the text is replaced, so a reader knows its offset is stale.
    epoch: number;
    error: string;
    startedAt: number;
    quality: Quality;
    abort: AbortController;
}

// Jobs live in this process. If it restarts they are gone, and because credits are only
// taken on success, nobody pays for a site they did not get.
const jobs = new Map<string, Job>();

const isActive = (job?: Job) => Boolean(job && job.phase !== 'done' && job.phase !== 'failed');

export const assertCanStart = async (userId: string, quality: Quality = 'standard') => {
    const { cost } = tierFor(quality);
    for (const job of jobs.values()) {
        if (job.userId === userId && isActive(job)) {
            throw new HttpError(409, 'One of your sites is still being made. Wait for it to finish or stop it first.');
        }
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { credits: true } });
    if (!user || user.credits < cost) {
        throw new HttpError(403, `You need ${cost} credits for this. Add credits to continue.`);
    }
};

export const jobStatus = (projectId: string, userId: string, epoch: number, from: number) => {
    const job = jobs.get(projectId);
    if (!job || job.userId !== userId) return { active: false, phase: null, error: '', epoch: 0, received: 0, chunk: '' };
    const start = epoch === job.epoch ? Math.max(0, from) : 0;
    return {
        id: job.id,
        active: isActive(job),
        kind: job.kind,
        phase: job.phase,
        error: job.error,
        epoch: job.epoch,
        received: job.text.length,
        chunk: job.text.slice(start),
        elapsed: Date.now() - job.startedAt,
    };
};

export const cancelJob = (projectId: string, userId: string) => {
    const job = jobs.get(projectId);
    if (!job || job.userId !== userId || !isActive(job)) return false;
    job.abort.abort();
    return true;
};

const say = (projectId: string, content: string) =>
    prisma.conversation.create({ data: { role: 'assistant', content, projectId } });

const run = (projectId: string, userId: string, kind: Job['kind'], work: (progress: Progress) => Promise<string>, description: string, reply: string, quality: Quality = 'standard') => {
    const { cost } = tierFor(quality);
    const job: Job = {
        id: randomUUID(), userId, kind, phase: kind === 'create' ? 'planning' : 'editing',
        text: '', epoch: 1, error: '', startedAt: Date.now(), quality, abort: new AbortController(),
    };
    jobs.set(projectId, job);

    const progress: Progress = {
        signal: job.abort.signal,
        onPhase: (phase) => { job.phase = phase; },
        onText: (delta) => { job.text += delta; },
        onReset: (text) => { job.text = text; job.epoch++; },
    };

    (async () => {
        try {
            const code = await work(progress);
            if (job.abort.signal.aborted) throw new HttpError(499, 'Generation stopped.');
            job.phase = 'finishing';
            await prisma.$transaction(async (tx) => {
                const paid = await tx.user.updateMany({
                    where: { id: userId, credits: { gte: cost } },
                    data: {
                        credits: { decrement: cost },
                        ...(kind === 'create' ? { totalCreation: { increment: 1 } } : {}),
                    },
                });
                if (!paid.count) throw new HttpError(403, 'You ran out of credits before this finished.');
                const version = await tx.version.create({ data: { code, description, projectId } });
                await tx.websiteProject.update({
                    where: { id: projectId },
                    data: { current_code: code, current_version_index: version.id },
                });
                await tx.conversation.create({ data: { role: 'assistant', content: reply, projectId } });
            });
            job.phase = 'done';
        } catch (error: any) {
            if (!(error instanceof HttpError)) console.error(error);
            const message = error instanceof HttpError ? error.message : 'Something went wrong while making this.';
            await say(projectId, `${message} No credits were used.`).catch(() => { /* project was deleted meanwhile */ });
            job.error = message;
            job.phase = 'failed';
        } finally {
            setTimeout(() => { if (jobs.get(projectId) === job) jobs.delete(projectId); }, 10 * 60 * 1000).unref();
        }
    })();
};

// A retry should aim for what was asked the first time
export const lastQuality = (projectId: string): Quality => {
    const quality = jobs.get(projectId)?.quality;
    return quality === 'best' && tiers.best ? 'best' : 'standard';
};

export const startGeneration = (projectId: string, userId: string, prompt: string, quality: Quality = 'standard') =>
    run(projectId, userId, 'create', async (progress) => {
        const tier = tierFor(quality);
        const { name, brief, design } = await writeBrief(prompt, progress.signal, tier);
        if (name) await prisma.websiteProject.update({ where: { id: projectId }, data: { name } });
        if (brief) await say(projectId, brief);
        return generateSite({ prompt, brief, design, photos: photosIn(prompt), tier }, progress);
    }, 'First version', 'Your site is ready. Click anything on the page to edit it, or tell me what to change.', quality);

export const startRevision = (projectId: string, userId: string, html: string, request: string, target: string) =>
    run(projectId, userId, 'revise', (progress) => reviseSite(html, request, target, progress),
        request.length > 80 ? `${request.slice(0, 77)}...` : request, 'Done. Have a look, and roll back if you liked it better before.');
