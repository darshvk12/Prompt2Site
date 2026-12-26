import express from 'express';
import {
    cancelGeneration, deleteProject, getProjectById, getProjectPreview, getPublishedProjects, getStatus,
    makeRevision, remixProject, renameProject, retryGeneration, rollbackToVersion, saveProjectCode,
} from '../controllers/projectController';
import { protect } from '../middlewares/auth';

const projectRouter = express.Router();

projectRouter.get('/published', getPublishedProjects);
projectRouter.get('/published/:projectId', getProjectById);

projectRouter.use(protect);
projectRouter.post('/revision/:projectId', makeRevision);
projectRouter.post('/retry/:projectId', retryGeneration);
projectRouter.post('/cancel/:projectId', cancelGeneration);
projectRouter.post('/remix/:projectId', remixProject);
projectRouter.get('/status/:projectId', getStatus);
projectRouter.put('/save/:projectId', saveProjectCode);
projectRouter.post('/rollback/:projectId/:versionId', rollbackToVersion);
projectRouter.get('/preview/:projectId', getProjectPreview);
projectRouter.get('/preview/:projectId/:versionId', getProjectPreview);
projectRouter.patch('/:projectId', renameProject);
projectRouter.delete('/:projectId', deleteProject);

export default projectRouter;
