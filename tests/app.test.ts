import request from 'supertest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import type { SQLiteDatabase } from '../src/db/connection.js';

describe('Notes backend integration', () => {
  let app: Express;
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-app-'));
    const dbPath = path.join(tempDir, 'test.db');
    app = await createApp({ databasePath: dbPath });
  });

  afterEach(async () => {
    const db: SQLiteDatabase | undefined = app?.locals?.db as SQLiteDatabase | undefined;
    if (db) {
      db.close();
    }

    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  test('notebook CRUD operations', async () => {
    const created = await request(app)
      .post('/notebooks')
      .send({ name: 'Work' })
      .expect(201);

    expect(created.body.notebook.name).toBe('Work');
    const notebookId = created.body.notebook.id;

    const list = await request(app).get('/notebooks').expect(200);
    expect(list.body.notebooks).toHaveLength(1);

    const updated = await request(app)
      .put(`/notebooks/${notebookId}`)
      .send({ name: 'Personal' })
      .expect(200);
    expect(updated.body.notebook.name).toBe('Personal');

    await request(app).delete(`/notebooks/${notebookId}`).expect(204);
    await request(app).get(`/notebooks/${notebookId}`).expect(404);
  });

  test('notes lifecycle with soft delete and tag dedupe', async () => {
    const notebookRes = await request(app)
      .post('/notebooks')
      .send({ name: 'Journal' })
      .expect(201);

    const notebookId = notebookRes.body.notebook.id;

    const noteRes = await request(app)
      .post('/notes')
      .send({
        notebookId,
        title: 'Daily Log',
        markdown: 'Today I wrote some code.',
        tags: ['Work', 'work', 'Focus']
      })
      .expect(201);

    const noteId = noteRes.body.note.id;
    expect(noteRes.body.note.tags).toHaveLength(2);

    const listRes = await request(app).get('/notes').expect(200);
    expect(listRes.body.notes).toHaveLength(1);
    expect(listRes.body.notes[0].tags.map((t: any) => t.name).sort()).toEqual(['Focus', 'Work']);

    const updateRes = await request(app)
      .put(`/notes/${noteId}`)
      .send({ title: 'Updated Log', tags: ['Focus'] })
      .expect(200);
    expect(updateRes.body.note.title).toBe('Updated Log');
    expect(updateRes.body.note.tags).toHaveLength(1);

    await request(app).delete(`/notes/${noteId}`).expect(204);

    const listAfterDelete = await request(app).get('/notes').expect(200);
    expect(listAfterDelete.body.notes).toHaveLength(0);

    const noteAfterDelete = await request(app).get(`/notes/${noteId}`).expect(200);
    expect(noteAfterDelete.body.note.deletedAt).not.toBeNull();

    const restoreRes = await request(app)
      .put(`/notes/${noteId}`)
      .send({ deleted: false })
      .expect(200);
    expect(restoreRes.body.note.deletedAt).toBeNull();
  });

  test('tag management and FTS search', async () => {
    const notebookRes = await request(app)
      .post('/notebooks')
      .send({ name: 'Research' })
      .expect(201);

    const notebookId = notebookRes.body.notebook.id;

    const noteRes = await request(app)
      .post('/notes')
      .send({
        notebookId,
        title: 'FTS exploration',
        markdown: 'Understanding SQLite FTS5 indexing with tags.',
        tags: ['Search', 'SQLite']
      })
      .expect(201);

    const noteId = noteRes.body.note.id;
    const tags = noteRes.body.note.tags;
    expect(tags).toHaveLength(2);

    const firstTagId = tags[0].id;

    const duplicateTagRes = await request(app)
      .post('/tags')
      .send({ name: 'search' })
      .expect(201);

    const searchTag = tags.find((t: any) => t.normalizedName === 'search');
    expect(searchTag).toBeDefined();
    expect(duplicateTagRes.body.tag.id).toBe(searchTag.id);

    await request(app)
      .put(`/tags/${firstTagId}`)
      .send({ name: 'Discovery' })
      .expect(200);

    const byTitle = await request(app).get('/notes/search').query({ query: 'exploration' }).expect(200);
    expect(byTitle.body.notes).toHaveLength(1);
    expect(byTitle.body.notes[0].id).toBe(noteId);

    const byBody = await request(app).get('/notes/search').query({ query: 'indexing' }).expect(200);
    expect(byBody.body.notes).toHaveLength(1);

    const byTag = await request(app).get('/notes/search').query({ query: 'Discovery' }).expect(200);
    expect(byTag.body.notes).toHaveLength(1);

    await request(app).delete(`/notes/${noteId}`).expect(204);
    const emptySearch = await request(app).get('/notes/search').query({ query: 'exploration' }).expect(200);
    expect(emptySearch.body.notes).toHaveLength(0);
  });
});
