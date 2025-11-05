import express from 'express';
import cors from 'cors';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { config, validateAndCreatePaths } from './config';
import { initDatabase, getDatabase, closeDatabase } from './database';
import { processingQueue } from './queue';
import { getThumbnailPath, thumbnailExists } from './thumbnails';

const app = express();

app.use(cors());
app.use(express.json());

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.attachmentsRoot);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxAttachmentMB * 1024 * 1024,
  },
});

app.get('/healthz', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/notes', (req, res) => {
  const db = getDatabase();
  const query = req.query.q as string;

  let notes;
  if (query) {
    const stmt = db.prepare(`
      SELECT n.id, n.title, n.content, n.created_at, n.updated_at
      FROM notes n
      JOIN notes_fts ON n.id = notes_fts.rowid
      WHERE notes_fts MATCH ?
      ORDER BY n.updated_at DESC
    `);
    notes = stmt.all(query);
  } else {
    const stmt = db.prepare(`
      SELECT id, title, content, created_at, updated_at
      FROM notes
      ORDER BY updated_at DESC
    `);
    notes = stmt.all();
  }

  res.json(notes);
});

app.get('/api/notes/:id', (req, res) => {
  const db = getDatabase();
  const noteId = parseInt(req.params.id, 10);

  const noteStmt = db.prepare('SELECT * FROM notes WHERE id = ?');
  const note = noteStmt.get(noteId);

  if (!note) {
    return res.status(404).json({ error: 'Note not found' });
  }

  const attachmentsStmt = db.prepare('SELECT * FROM attachments WHERE note_id = ?');
  const attachments = attachmentsStmt.all(noteId);

  res.json({ ...note, attachments });
});

app.post('/api/notes', (req, res) => {
  const db = getDatabase();
  const { title, content } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required' });
  }

  const stmt = db.prepare(`
    INSERT INTO notes (title, content)
    VALUES (?, ?)
  `);

  const result = stmt.run(title, content);
  const noteStmt = db.prepare('SELECT * FROM notes WHERE id = ?');
  const note = noteStmt.get(result.lastInsertRowid);

  res.status(201).json(note);
});

app.put('/api/notes/:id', (req, res) => {
  const db = getDatabase();
  const noteId = parseInt(req.params.id, 10);
  const { title, content } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required' });
  }

  const stmt = db.prepare(`
    UPDATE notes
    SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  const result = stmt.run(title, content, noteId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Note not found' });
  }

  const noteStmt = db.prepare('SELECT * FROM notes WHERE id = ?');
  const note = noteStmt.get(noteId);

  res.json(note);
});

app.delete('/api/notes/:id', (req, res) => {
  const db = getDatabase();
  const noteId = parseInt(req.params.id, 10);

  const attachmentsStmt = db.prepare('SELECT filename FROM attachments WHERE note_id = ?');
  const attachments = attachmentsStmt.all(noteId) as Array<{ filename: string }>;

  attachments.forEach((att) => {
    const filePath = path.join(config.attachmentsRoot, att.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    const thumbnailPath = getThumbnailPath(att.filename);
    if (fs.existsSync(thumbnailPath)) {
      fs.unlinkSync(thumbnailPath);
    }
  });

  const stmt = db.prepare('DELETE FROM notes WHERE id = ?');
  const result = stmt.run(noteId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Note not found' });
  }

  res.status(204).send();
});

app.post('/api/notes/:id/attachments', upload.single('file'), (req, res) => {
  const db = getDatabase();
  const noteId = parseInt(req.params.id, 10);

  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const noteStmt = db.prepare('SELECT id FROM notes WHERE id = ?');
  const note = noteStmt.get(noteId);

  if (!note) {
    fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: 'Note not found' });
  }

  const stmt = db.prepare(`
    INSERT INTO attachments (note_id, filename, original_name, mime_type, size)
    VALUES (?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    noteId,
    req.file.filename,
    req.file.originalname,
    req.file.mimetype,
    req.file.size
  );

  processingQueue.enqueue({
    attachmentId: result.lastInsertRowid as number,
    filePath: req.file.path,
    filename: req.file.filename,
    mimeType: req.file.mimetype,
  });

  const attachmentStmt = db.prepare('SELECT * FROM attachments WHERE id = ?');
  const attachment = attachmentStmt.get(result.lastInsertRowid);

  res.status(201).json(attachment);
});

app.get('/api/attachments/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(config.attachmentsRoot, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.sendFile(filePath);
});

app.get('/api/attachments/:filename/thumbnail', (req, res) => {
  const filename = req.params.filename;
  const thumbnailPath = getThumbnailPath(filename);

  if (!thumbnailExists(filename)) {
    return res.status(404).json({ error: 'Thumbnail not found' });
  }

  res.sendFile(thumbnailPath);
});

app.delete('/api/attachments/:id', (req, res) => {
  const db = getDatabase();
  const attachmentId = parseInt(req.params.id, 10);

  const stmt = db.prepare('SELECT filename FROM attachments WHERE id = ?');
  const attachment = stmt.get(attachmentId) as { filename: string } | undefined;

  if (!attachment) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  const filePath = path.join(config.attachmentsRoot, attachment.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  const thumbnailPath = getThumbnailPath(attachment.filename);
  if (fs.existsSync(thumbnailPath)) {
    fs.unlinkSync(thumbnailPath);
  }

  const deleteStmt = db.prepare('DELETE FROM attachments WHERE id = ?');
  deleteStmt.run(attachmentId);

  res.status(204).send();
});

app.get('/api/queue/status', (req, res) => {
  const status = processingQueue.getStatus();
  res.json(status);
});

function start() {
  try {
    console.log('Starting Notes Server...');
    
    validateAndCreatePaths(config);
    
    initDatabase();
    
    app.listen(config.port, config.bindAddress, () => {
      console.log(`Server listening on ${config.bindAddress}:${config.port}`);
      console.log(`Health check: http://${config.bindAddress}:${config.port}/healthz`);
    });

    process.on('SIGTERM', () => {
      console.log('SIGTERM received, shutting down gracefully...');
      closeDatabase();
      process.exit(0);
    });

    process.on('SIGINT', () => {
      console.log('SIGINT received, shutting down gracefully...');
      closeDatabase();
      process.exit(0);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
