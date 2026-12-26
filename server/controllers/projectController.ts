import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http';
import { insertInHead, STORAGE_SHIM } from '../lib/html';
import { publicPart } from '../services/request';
import { assertCanStart, cancelJob, jobStatus, lastQuality, startGeneration, startRevision } from '../services/jobs';

const MAX_CODE = 2_000_000;

const ownProject = async (req: Request) => {
    const project = await prisma.websiteProject.findFirst({
        where: { id: req.params.projectId as string, userId: req.userId! },
    });
    if (!project) throw new HttpError(404, 'Project not found');
    return project;
};

// Ask the AI to change the current page
export const makeRevision = async (req: Request, res: Response) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const target = typeof req.body?.target === 'string' ? req.body.target.slice(0, 3000) : '';
    if (!message) throw new HttpError(400, 'Say what you would like to change.');
    if (message.length > 4000) throw new HttpError(400, 'Keep the request under 4000 characters.');

    const project = await ownProject(req);
    if (!project.current_code) throw new HttpError(400, 'This site has not been generated yet.');
    await assertCanStart(req.userId!);

    await prisma.conversation.create({ data: { role: 'user', content: message, projectId: project.id } });
    startRevision(project.id, req.userId!, project.current_code, message, target);
    res.status(202).json({ message: 'Working on it' });
};

// Start a first generation again after it failed or was stopped
export const retryGeneration = async (req: Request, res: Response) => {
    const project = await ownProject(req);
    if (project.current_code) throw new HttpError(400, 'This site already exists.');
    const quality = lastQuality(project.id);
    await assertCanStart(req.userId!, quality);
    startGeneration(project.id, req.userId!, project.initial_prompt, quality);
    res.status(202).json({ message: 'Trying again' });
};

// Progress of the running job, plus whatever text arrived since the caller last asked
export const getStatus = async (req: Request, res: Response) => {
    res.json(jobStatus(
        req.params.projectId as string, req.userId!,
        Number(req.query.epoch) || 0, Number(req.query.from) || 0,
    ));
};

export const cancelGeneration = async (req: Request, res: Response) => {
    if (!cancelJob(req.params.projectId as string, req.userId!)) throw new HttpError(404, 'Nothing is running for this site.');
    res.json({ message: 'Stopped' });
};

// Go back to an earlier version
export const rollbackToVersion = async (req: Request, res: Response) => {
    const project = await ownProject(req);
    const version = await prisma.version.findFirst({
        where: { id: req.params.versionId as string, projectId: project.id },
    });
    if (!version) throw new HttpError(404, 'Version not found');

    await prisma.$transaction([
        prisma.websiteProject.update({
            where: { id: project.id },
            data: { current_code: version.code, current_version_index: version.id },
        }),
        prisma.conversation.create({
            data: { role: 'assistant', content: `Rolled back to "${version.description || 'an earlier version'}".`, projectId: project.id },
        }),
    ]);
    res.json({ message: 'Rolled back' });
};

export const renameProject = async (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    if (!name) throw new HttpError(400, 'Give the site a name.');
    const project = await ownProject(req);
    await prisma.websiteProject.update({ where: { id: project.id }, data: { name } });
    res.json({ name });
};

export const deleteProject = async (req: Request, res: Response) => {
    const project = await ownProject(req);
    cancelJob(project.id, req.userId!);
    await prisma.websiteProject.delete({ where: { id: project.id } });
    res.json({ message: 'Site deleted' });
};

// Code of the user's own site, or of one of its versions
export const getProjectPreview = async (req: Request, res: Response) => {
    const project = await ownProject(req);
    const versionId = req.params.versionId as string | undefined;
    if (!versionId) return res.json({ name: project.name, code: project.current_code });

    const version = await prisma.version.findFirst({ where: { id: versionId, projectId: project.id } });
    if (!version) throw new HttpError(404, 'Version not found');
    res.json({ name: project.name, code: version.code });
};

// Sites shown in the community. Only public fields: never the owner's email or credits.
export const getPublishedProjects = async (_req: Request, res: Response) => {
    const projects = await prisma.websiteProject.findMany({
        where: { isPublished: true, current_code: { not: null } },
        orderBy: { updatedAt: 'desc' },
        take: 60,
        select: { id: true, name: true, initial_prompt: true, createdAt: true, user: { select: { name: true } } },
    });
    res.json({ projects: projects.map((project) => ({ ...project, initial_prompt: publicPart(project.initial_prompt) })) });
};

const publishedProject = async (projectId: string) => {
    const project = await prisma.websiteProject.findFirst({
        where: { id: projectId, isPublished: true, current_code: { not: null } },
        include: { user: { select: { name: true } } },
    });
    if (!project) throw new HttpError(404, 'This site is not published.');
    return project;
};

export const getProjectById = async (req: Request, res: Response) => {
    const project = await publishedProject(req.params.projectId as string);
    res.json({ code: project.current_code, name: project.name, author: project.user.name });
};

// The published page itself. The sandbox gives it an origin of its own, so a page someone
// generated can never act as the person who is visiting it.
export const servePublishedSite = async (req: Request, res: Response) => {
    const project = await prisma.websiteProject.findFirst({
        where: { id: req.params.projectId as string, isPublished: true },
        select: { current_code: true },
    });
    res.set('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals');
    res.type('html');
    if (!project?.current_code) {
        return res.status(404).send('<!DOCTYPE html><title>Not published</title><body style="font:18px system-ui;display:grid;place-items:center;min-height:90vh"><p>This site is not published.</p>');
    }
    res.send(insertInHead(project.current_code, STORAGE_SHIM));
};

// Copy a published site, or one of your own, into a new project
export const remixProject = async (req: Request, res: Response) => {
    const userId = req.userId!;
    const source = await prisma.websiteProject.findFirst({
        where: {
            id: req.params.projectId as string,
            current_code: { not: null },
            OR: [{ isPublished: true }, { userId }],
        },
    });
    if (!source?.current_code) throw new HttpError(404, 'This site is not available to remix.');
    const code = source.current_code;

    const project = await prisma.$transaction(async (tx) => {
        const created = await tx.websiteProject.create({
            data: {
                name: `${source.name.slice(0, 70)} (remix)`,
                initial_prompt: publicPart(source.initial_prompt),
                current_code: code,
                userId,
                conversation: { create: { role: 'assistant', content: `This is your own copy of "${source.name}". Change anything you like.` } },
            },
        });
        const version = await tx.version.create({ data: { code, description: 'Copied', projectId: created.id } });
        return tx.websiteProject.update({ where: { id: created.id }, data: { current_version_index: version.id } });
    });
    res.json({ projectId: project.id });
};

// Save edits made by hand as a new version, so they can be rolled back like any other
export const saveProjectCode = async (req: Request, res: Response) => {
    const code = req.body?.code;
    if (typeof code !== 'string' || !code.trim()) throw new HttpError(400, 'Code is required');
    if (code.length > MAX_CODE) throw new HttpError(413, 'That page is too large to save.');
    const project = await ownProject(req);
    if (jobStatus(project.id, req.userId!, 0, 0).active) throw new HttpError(409, 'Wait for the current change to finish before saving.');

    const version = await prisma.$transaction(async (tx) => {
        const created = await tx.version.create({ data: { code, description: 'Edited by hand', projectId: project.id } });
        await tx.websiteProject.update({
            where: { id: project.id },
            data: { current_code: code, current_version_index: created.id },
        });
        return created;
    });
    res.json({
        message: 'Saved',
        version: { id: version.id, description: version.description, timestamp: version.timestamp },
    });
};
