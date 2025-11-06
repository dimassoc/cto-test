import { Router } from 'express';
import { z } from 'zod';
import { DataAccessLayer } from '../dal/index.js';

const createNotebookSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255)
});

const updateNotebookSchema = createNotebookSchema;

export function createNotebookRouter(dal: DataAccessLayer): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const notebooks = dal.listNotebooks();
    res.json({ notebooks });
  });

  router.post('/', (req, res, next) => {
    const parsed = createNotebookSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const notebook = dal.createNotebook(parsed.data);
      res.status(201).json({ notebook });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', (req, res) => {
    const notebook = dal.getNotebook(req.params.id);
    if (!notebook) {
      return res.status(404).json({ error: 'Notebook not found' });
    }

    res.json({ notebook });
  });

  router.put('/:id', (req, res, next) => {
    const parsed = updateNotebookSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const notebook = dal.updateNotebook(req.params.id, parsed.data);
      if (!notebook) {
        return res.status(404).json({ error: 'Notebook not found' });
      }

      res.json({ notebook });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', (req, res) => {
    const deleted = dal.deleteNotebook(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Notebook not found' });
    }

    res.status(204).send();
  });

  return router;
}
