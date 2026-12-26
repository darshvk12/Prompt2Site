import { NextFunction, Request, Response } from 'express';

// An error whose message is safe to show to the user.
export class HttpError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

// The request does not fit the AI plan's limit, however short the reply.
export class TooLargeError extends HttpError {}

export const errorHandler = (error: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) {
        return res.status(error.status).json({ message: error.message });
    }
    if (error?.type === 'entity.too.large') {
        return res.status(413).json({ message: 'That is too large to save.' });
    }
    if (error?.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Invalid request body.' });
    }
    console.error(error);
    res.status(500).json({ message: 'Something went wrong on our side. Please try again.' });
};
