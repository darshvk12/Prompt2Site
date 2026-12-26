import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http';

const MAX_PER_USER = 60;

// The deployed database was not set up with `prisma migrate`, so running migrations there could
// refuse to start the server. This is the same statement as the migration and safe to repeat.
export const preparePhotoTable = () => prisma.$executeRawUnsafe(`
CREATE TABLE IF NOT EXISTS "Photo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);

// Judged by content. A name or header can claim anything, and these are served to the public.
const imageType = (data: Buffer) => {
    if (data.length < 16) return null;
    if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
    if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return null;
};

const address = (req: Request, id: string) => `${req.protocol}://${req.get('host')}/photo/${id}`;

export const uploadPhoto = async (req: Request, res: Response) => {
    const type = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
    if (!type) throw new HttpError(400, 'That file is not a JPG, PNG or WebP picture.');
    if (await prisma.photo.count({ where: { userId: req.userId! } }) >= MAX_PER_USER) {
        throw new HttpError(403, `You can keep up to ${MAX_PER_USER} photos.`);
    }
    const photo = await prisma.photo.create({
        data: { id: randomUUID(), type, data: new Uint8Array(req.body), userId: req.userId! },
        select: { id: true },
    });
    res.status(201).json({ id: photo.id, url: address(req, photo.id) });
};

export const servePhoto = async (req: Request, res: Response) => {
    const photo = await prisma.photo.findUnique({ where: { id: req.params.photoId as string } });
    if (!photo) return res.sendStatus(404);
    res.set({
        'Content-Type': photo.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.send(Buffer.from(photo.data));
};

export interface ClientPhoto {
    url: string;
    caption: string;
}

// Only photos this user uploaded, in the order they gave them
export const pickPhotos = async (req: Request, given: unknown): Promise<ClientPhoto[]> => {
    if (!Array.isArray(given)) return [];
    const wanted = given
        .filter((item) => typeof item?.id === 'string')
        .slice(0, 6)
        .map((item) => ({ id: item.id as string, caption: typeof item.caption === 'string' ? item.caption.replace(/\s+/g, ' ').trim().slice(0, 120) : '' }));
    if (!wanted.length) return [];
    const owned = new Set((await prisma.photo.findMany({
        where: { userId: req.userId!, id: { in: wanted.map((item) => item.id) } },
        select: { id: true },
    })).map((photo) => photo.id));
    return wanted.filter((item) => owned.has(item.id)).map((item) => ({ url: address(req, item.id), caption: item.caption }));
};
