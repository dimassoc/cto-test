import { Router } from 'express';
import { z } from 'zod';
import { DataAccessLayer } from '../dal/index.js';

const tagSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(255)
});

export function createTagRouter(dal: DataAccessLayer): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const tags = dal.listTags();
    res.json({ tags });
  });

  router.post('/', (req, res, next) => {
    const parsed = tagSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const tag = dal.createTag(parsed.data.name);
      res.status(201).json({ tag });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', (req, res) => {
    const tag = dal.getTagById(req.params.id);
    if (!tag) {
      return res.status(404).json({ error: 'Tag not found' });
    }

    res.json({ tag });
  });

  router.put('/:id', (req, res, next) => {
    const parsed = tagSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }

    try {
      const tag = dal.updateTag(req.params.id, { name: parsed.data.name });
      if (!tag) {
        return res.status(404).json({ error: 'Tag not found' });
      }

      res.json({ tag });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', (req, res) => {
    const deleted = dal.deleteTag(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Tag not found' });
    }

    res.status(204).send();
  });

  return router;
}
