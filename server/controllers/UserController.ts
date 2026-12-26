import { Request, Response } from 'express';
import Stripe from 'stripe';
import prisma from '../lib/prisma';
import { trustedOrigins } from '../lib/env';
import { HttpError } from '../lib/http';
import { tiers, type Quality } from '../configs/openai';
import { askQuestions } from '../services/ai';
import { pickPhotos } from '../services/photos';
import { describe, readDetails } from '../services/request';
import { assertCanStart, startGeneration } from '../services/jobs';

const MAX_PROMPT = 4000;

// Get user credits
export const getUserCredits = async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { credits: true } });
    res.json({ credits: user?.credits ?? 0 });
};

// Questions cost an AI call each time, so nobody gets to ask in a loop
const asked = new Map<string, number[]>();
const HOUR = 60 * 60 * 1000;

// What the AI would like to know before it starts. Free, and never blocks building.
export const getQuestions = async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, MAX_PROMPT) : '';
    if (!prompt) throw new HttpError(400, 'Describe the website you want first.');
    const recent = (asked.get(req.userId!) || []).filter((time) => Date.now() - time < HOUR);
    if (recent.length >= 30) throw new HttpError(429, 'That is a lot of questions for one hour. You can still build without them.');
    asked.set(req.userId!, [...recent, Date.now()]);
    res.json({ questions: await askQuestions(prompt), bestCost: tiers.best?.cost ?? null });
};

// Create a project and start generating it. Progress is read from /api/project/status/:projectId.
export const createUserProject = async (req: Request, res: Response) => {
    const userId = req.userId!;
    const prompt = typeof req.body?.initial_prompt === 'string' ? req.body.initial_prompt.trim() : '';
    if (!prompt) throw new HttpError(400, 'Describe the website you want first.');
    if (prompt.length > MAX_PROMPT) throw new HttpError(400, `Keep the description under ${MAX_PROMPT} characters.`);
    const quality: Quality = req.body?.quality === 'best' && tiers.best ? 'best' : 'standard';
    await assertCanStart(userId, quality);
    const request = describe(prompt, readDetails(req.body?.details), await pickPhotos(req, req.body?.photos));

    const project = await prisma.websiteProject.create({
        data: {
            name: prompt.length > 50 ? `${prompt.slice(0, 47)}...` : prompt,
            initial_prompt: request.full,
            userId,
            conversation: { create: { role: 'user', content: request.chat } },
        },
    });
    startGeneration(project.id, userId, request.full, quality);
    res.json({ projectId: project.id });
};

// Get a single project of the user, with its chat and version list
export const getUserProject = async (req: Request, res: Response) => {
    const project = await prisma.websiteProject.findFirst({
        where: { id: req.params.projectId as string, userId: req.userId! },
        include: {
            conversation: { orderBy: { timestamp: 'asc' } },
            // Version code is large and only needed when one is opened.
            versions: {
                orderBy: { timestamp: 'asc' },
                select: { id: true, description: true, timestamp: true },
            },
        },
    });
    if (!project) throw new HttpError(404, 'Project not found');
    res.json({ project });
};

// Get all projects of the user
export const getUserProjects = async (req: Request, res: Response) => {
    const projects = await prisma.websiteProject.findMany({
        where: { userId: req.userId! },
        orderBy: { updatedAt: 'desc' },
        omit: { current_code: true },
    });
    const ready = await prisma.websiteProject.findMany({
        where: { userId: req.userId!, current_code: { not: null } },
        select: { id: true },
    });
    const readyIds = new Set(ready.map((project) => project.id));
    res.json({ projects: projects.map((project) => ({ ...project, hasCode: readyIds.has(project.id) })) });
};

// Publish or unpublish a project
export const togglePublish = async (req: Request, res: Response) => {
    const project = await prisma.websiteProject.findFirst({
        where: { id: req.params.projectId as string, userId: req.userId! },
    });
    if (!project) throw new HttpError(404, 'Project not found');
    if (!project.isPublished && !project.current_code) throw new HttpError(400, 'This site has nothing to publish yet.');

    const { isPublished } = await prisma.websiteProject.update({
        where: { id: project.id },
        data: { isPublished: !project.isPublished },
    });
    res.json({ isPublished, message: isPublished ? 'Your site is live' : 'Your site is private again' });
};

const plans = {
    basic: { credits: 100, amount: 5 },
    pro: { credits: 400, amount: 19 },
    enterprise: { credits: 1000, amount: 49 },
};

// Start a Stripe checkout for credits
export const purchaseCredits = async (req: Request, res: Response) => {
    const planId = req.body?.planId;
    if (typeof planId !== 'string' || !Object.hasOwn(plans, planId)) throw new HttpError(404, 'Plan not found');
    const plan = plans[planId as keyof typeof plans];
    if (!process.env.STRIPE_SECRET_KEY) throw new HttpError(503, 'Payments are not set up yet.');

    const requested = req.headers.origin;
    const origin = requested && trustedOrigins.includes(requested) ? requested : trustedOrigins[0];
    if (!origin) throw new HttpError(400, 'Unknown origin');

    const transaction = await prisma.transaction.create({
        data: { userId: req.userId!, planId, amount: plan.amount, credits: plan.credits },
    });
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.create({
        success_url: `${origin}/loading`,
        cancel_url: `${origin}/pricing`,
        line_items: [{
            price_data: {
                currency: 'usd',
                product_data: { name: `Prompt2Site - ${plan.credits} credits` },
                unit_amount: Math.round(plan.amount * 100),
            },
            quantity: 1,
        }],
        mode: 'payment',
        // appId is what the webhook looks for; changing it would drop payments already in progress.
        metadata: { transactionId: transaction.id, appId: 'SiteBuilder' },
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    });
    res.json({ payment_link: session.url });
};
