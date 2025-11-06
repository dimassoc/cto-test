import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { connectToDatabase, SQLiteDatabase } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { DataAccessLayer } from './dal/index.js';
import { createNotebookRouter } from './routes/notebooks.js';
import { createNoteRouter } from './routes/notes.js';
import { createTagRouter } from './routes/tags.js';

export interface CreateAppOptions {
  databasePath?: string;
  dbInstance?: SQLiteDatabase;
}

function isLanOrigin(origin: string): boolean {
  const patterns = [
    /^https?:\/\/localhost(?::\d+)?$/i,
    /^https?:\/\/127(?:\.\d+){3}(?::\d+)?$/i,
    /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
    /^https?:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
    /^https?:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
    /^https?:\/\/0\.0\.0\.0(?::\d+)?$/i,
    /^https?:\/\/\[::1\](?::\d+)?$/i
  ];

  return patterns.some((pattern) => pattern.test(origin));
}

export async function createApp(options: CreateAppOptions = {}) {
  const db = options.dbInstance ?? connectToDatabase(options.databasePath);
  await runMigrations(db);
  const dal = new DataAccessLayer(db);

  const app = express();

  app.locals.db = db;
  app.locals.dal = dal;

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        if (isLanOrigin(origin)) {
          return callback(null, true);
        }

        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true
    })
  );

  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/notebooks', createNotebookRouter(dal));
  app.use('/notes', createNoteRouter(dal));
  app.use('/tags', createTagRouter(dal));

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: err.errors.map((e) => ({
          path: e.path,
          message: e.message
        }))
      });
    }

    if (err instanceof Error && err.message === 'Not allowed by CORS') {
      return res.status(403).json({ error: 'Origin not allowed' });
    }

    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  };

  app.use(errorHandler);

  return app;
}
