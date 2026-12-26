import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth';
import { PORT, trustedOrigins } from './lib/env';
import { errorHandler } from './lib/http';
import userRouter from './routes/UserRoutes';
import projectRouter from './routes/projectRoutes';
import { stripeWebhook } from './controllers/stripeWebhook';
import { preparePhotoTable, servePhoto } from './services/photos';
import { servePublishedSite } from './controllers/projectController';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(cors({ origin: trustedOrigins, credentials: true }));

// Needs the raw body to check the signature, so it goes before express.json
app.post('/api/stripe', express.raw({ type: 'application/json' }), stripeWebhook);
app.use('/api/auth', toNodeHandler(auth));

app.use(express.json({ limit: '3mb' }));

app.get('/', (_req: Request, res: Response) => { res.send('Server is Live!'); });
app.get('/photo/:photoId', servePhoto);
app.get('/site/:projectId', servePublishedSite);
app.use('/api/user', userRouter);
app.use('/api/project', projectRouter);
app.use('/api', (_req: Request, res: Response) => { res.status(404).json({ message: 'Not found' }); });
app.use(errorHandler);

preparePhotoTable().catch((error) => console.error('Photo uploads are off, the table could not be created:', error.message));

app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
