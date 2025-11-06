import { Router } from 'express';
import { z } from 'zod';
import { DataAccessLayer } from '../dal/index.js';

const createNoteSchema = z.object({
  notebookId: z.string().trim().min(1, 'notebookId is required'),
  title: z.string().trim().min(1, 'title is required'),
  markdown: z.string(),
  tags: z.array(z.string().trim().min(1)).optional()
});

const updateNoteSchema = z
  .object({
    notebookId: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1).optional(),
    markdown: z.string().optional(),
    tags: z.array(z.string().trim().min(1)).optional(),
    deleted: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

const searchSchema = z.object({
  query: z.string().trim().min(1, 'query is required')
});

function isForeignKeyError(error: unknown): boolean {
  return error instanceof Error && /FOREIGN KEY constraint failed/i.test(error.message);
}

export function createNoteRouter(dal: DataAccessLayer): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const notebookId = typeof req.query.notebookId === 'string' ? req.query.notebookId : undefined;
    const includeDeleted = req.query.includeDeleted === 'true';

    const notes = dal.listNotes({ notebookId, includeDeleted });
    res.json({ notes });
  });

  router.get('/search', (req, res, next) => {
    const parsed = searchSchema.safeParse({ query: req.query.query });
    if (!parsed.success) {
      return next(parsed.error);
    }

    const notes = dal.searchNotes(parsed.data.query);
    res.json({ notes });
  });

  router.post('/', (req, res, next) => {
    const parsed = createNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const note = dal.createNote(parsed.data);
      res.status(201).json({ note });
    } catch (error) {
      if (isForeignKeyError(error)) {
        return res.status(400).json({ error: 'Notebook not found' });
      }
      next(error);
    }
  });

  router.get('/:id', (req, res) => {
    const note = dal.getNote(req.params.id, { includeDeleted: true });
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.json({ note });
  });

  router.put('/:id', (req, res, next) => {
    const parsed = updateNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const note = dal.updateNote(req.params.id, parsed.data);
      if (!note) {
        return res.status(404).json({ error: 'Note not found' });
      }

      res.json({ note });
    } catch (error) {
      if (isForeignKeyError(error)) {
        return res.status(400).json({ error: 'Notebook not found' });
      }
      next(error);
    }
  });

  router.delete('/:id', (req, res) => {
    const deleted = dal.deleteNote(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.status(204).send();
  });

  return router;
}
