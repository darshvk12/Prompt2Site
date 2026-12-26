import express from 'express';
import { createUserProject, getQuestions, getUserCredits, getUserProject, getUserProjects, purchaseCredits, togglePublish } from '../controllers/UserController';
import { uploadPhoto } from '../services/photos';
import { protect } from '../middlewares/auth';

const userRouter = express.Router();

userRouter.use(protect);
userRouter.get('/credits', getUserCredits);
userRouter.post('/questions', getQuestions);
userRouter.post('/photo', express.raw({ type: 'image/*', limit: '2mb' }), uploadPhoto);
userRouter.post('/project', createUserProject);
userRouter.get('/project/:projectId', getUserProject);
userRouter.get('/projects', getUserProjects);
userRouter.post('/publish-toggle/:projectId', togglePublish);
userRouter.post('/purchase-credits', purchaseCredits);

export default userRouter;
