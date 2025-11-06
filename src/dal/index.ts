import { randomUUID } from 'crypto';
import { SQLiteDatabase } from '../db/connection.js';
import type { Attachment, Notebook, Note, NoteWithTags, Tag } from './types.js';

interface CreateNotebookInput {
  name: string;
}

interface UpdateNotebookInput {
  name: string;
}

interface CreateNoteInput {
  notebookId: string;
  title: string;
  markdown: string;
  tags?: string[];
}

interface UpdateNoteInput {
  notebookId?: string;
  title?: string;
  markdown?: string;
  tags?: string[];
  deleted?: boolean;
}

interface CreateAttachmentInput {
  noteId: string;
  filename: string;
  mimeType: string;
  size: number;
}

interface UpdateTagInput {
  name: string;
}

type NotebookRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type NoteRow = {
  id: string;
  notebook_id: string;
  title: string;
  markdown: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type TagRow = {
  id: string;
  name: string;
  normalized_name: string;
  created_at: string;
  updated_at: string;
};

type AttachmentRow = {
  id: string;
  note_id: string;
  filename: string;
  mime_type: string;
  size: number;
  created_at: string;
};

type NoteTagJoinRow = TagRow & { note_id: string };

function now(): string {
  return new Date().toISOString();
}

function normalizeTagName(name: string): { display: string; normalized: string } {
  const trimmed = name.trim();
  const normalized = trimmed.toLocaleLowerCase('en-US');
  return { display: trimmed, normalized };
}

export class DataAccessLayer {
  constructor(private readonly db: SQLiteDatabase) {}

  listNotebooks(): Notebook[] {
    const rows = this.db.all<NotebookRow>('SELECT * FROM notebooks ORDER BY created_at ASC');
    return rows.map((row) => this.mapNotebook(row));
  }

  getNotebook(id: string): Notebook | null {
    const row = this.db.get<NotebookRow>('SELECT * FROM notebooks WHERE id = ?', [id]);
    return row ? this.mapNotebook(row) : null;
  }

  createNotebook(input: CreateNotebookInput): Notebook {
    const id = randomUUID();
    const timestamp = now();

    this.db.run(
      'INSERT INTO notebooks (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [id, input.name.trim(), timestamp, timestamp]
    );

    return {
      id,
      name: input.name.trim(),
      createdAt: timestamp,
      updatedAt: timestamp
    };
  }

  updateNotebook(id: string, input: UpdateNotebookInput): Notebook | null {
    const existing = this.db.get<NotebookRow>('SELECT * FROM notebooks WHERE id = ?', [id]);
    if (!existing) {
      return null;
    }

    const timestamp = now();
    const name = input.name.trim();

    this.db.run('UPDATE notebooks SET name = ?, updated_at = ? WHERE id = ?', [name, timestamp, id]);

    return this.mapNotebook({ ...existing, name, updated_at: timestamp });
  }

  deleteNotebook(id: string): boolean {
    const noteRows = this.db.all<Pick<NoteRow, 'id'>>('SELECT id FROM notes WHERE notebook_id = ?', [id]);

    const result = this.db.run('DELETE FROM notebooks WHERE id = ?', [id]);

    if (result.changes > 0) {
      for (const note of noteRows) {
        this.removeFromSearchIndex(note.id);
      }
      return true;
    }

    return false;
  }

  listNotes(options: { notebookId?: string; includeDeleted?: boolean } = {}): NoteWithTags[] {
    const { notebookId, includeDeleted = false } = options;
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (notebookId) {
      conditions.push('notebook_id = ?');
      params.push(notebookId);
    }

    if (!includeDeleted) {
      conditions.push('deleted_at IS NULL');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = this.db.all<NoteRow>(
      `SELECT * FROM notes ${whereClause} ORDER BY updated_at DESC`,
      params
    );

    return this.attachTags(rows.map((row) => this.mapNote(row)));
  }

  getNote(id: string, options: { includeDeleted?: boolean } = {}): NoteWithTags | null {
    const row = this.db.get<NoteRow>('SELECT * FROM notes WHERE id = ?', [id]);
    if (!row) {
      return null;
    }

    if (!options.includeDeleted && row.deleted_at) {
      return null;
    }

    return this.attachTags([this.mapNote(row)])[0] ?? null;
  }

  createNote(input: CreateNoteInput): NoteWithTags {
    const id = randomUUID();
    const timestamp = now();

    this.db.transaction(() => {
      this.db.run(
        'INSERT INTO notes (id, notebook_id, title, markdown, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
        [id, input.notebookId, input.title.trim(), input.markdown, timestamp, timestamp]
      );

      const tags = this.ensureTags(input.tags ?? [], timestamp);
      this.setTagsForNote(id, tags, timestamp);
      this.updateSearchIndexForNote(id);
    });

    const created = this.getNote(id);
    if (!created) {
      throw new Error('Failed to create note');
    }
    return created;
  }

  updateNote(id: string, input: UpdateNoteInput): NoteWithTags | null {
    const existing = this.db.get<NoteRow>('SELECT * FROM notes WHERE id = ?', [id]);
    if (!existing) {
      return null;
    }

    const timestamp = now();

    this.db.transaction(() => {
      const notebookId = input.notebookId ?? existing.notebook_id;
      const title = input.title?.trim() ?? existing.title;
      const markdown = input.markdown ?? existing.markdown;
      const deletedAt = input.deleted === true ? timestamp : input.deleted === false ? null : existing.deleted_at;

      this.db.run(
        'UPDATE notes SET notebook_id = ?, title = ?, markdown = ?, updated_at = ?, deleted_at = ? WHERE id = ?',
        [notebookId, title, markdown, timestamp, deletedAt, id]
      );

      if (input.tags) {
        const tags = this.ensureTags(input.tags, timestamp);
        this.setTagsForNote(id, tags, timestamp, { replace: true });
      }

      this.updateSearchIndexForNote(id);
    });

    return this.getNote(id, { includeDeleted: true });
  }

  deleteNote(id: string): boolean {
    const existing = this.db.get<NoteRow>('SELECT * FROM notes WHERE id = ?', [id]);
    if (!existing || existing.deleted_at) {
      return false;
    }

    const timestamp = now();
    this.db.run('UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?', [timestamp, timestamp, id]);
    this.removeFromSearchIndex(id);
    return true;
  }

  restoreNote(id: string): NoteWithTags | null {
    const existing = this.db.get<NoteRow>('SELECT * FROM notes WHERE id = ?', [id]);
    if (!existing || !existing.deleted_at) {
      return null;
    }

    const timestamp = now();
    this.db.run('UPDATE notes SET deleted_at = NULL, updated_at = ? WHERE id = ?', [timestamp, id]);
    this.updateSearchIndexForNote(id);
    return this.getNote(id);
  }

  listTags(): Tag[] {
    const rows = this.db.all<TagRow>('SELECT * FROM tags ORDER BY name ASC');
    return rows.map((row) => this.mapTag(row));
  }

  getTagById(id: string): Tag | null {
    const row = this.db.get<TagRow>('SELECT * FROM tags WHERE id = ?', [id]);
    return row ? this.mapTag(row) : null;
  }

  getTagByName(name: string): Tag | null {
    const { normalized } = normalizeTagName(name);
    const row = this.db.get<TagRow>('SELECT * FROM tags WHERE normalized_name = ?', [normalized]);
    return row ? this.mapTag(row) : null;
  }

  createTag(name: string): Tag {
    const timestamp = now();
    const { display, normalized } = normalizeTagName(name);

    const existing = this.db.get<TagRow>('SELECT * FROM tags WHERE normalized_name = ?', [normalized]);
    if (existing) {
      return this.mapTag(existing);
    }

    const id = randomUUID();
    this.db.run(
      'INSERT INTO tags (id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, display, normalized, timestamp, timestamp]
    );

    return {
      id,
      name: display,
      normalizedName: normalized,
      createdAt: timestamp,
      updatedAt: timestamp
    };
  }

  updateTag(id: string, input: UpdateTagInput): Tag | null {
    const existing = this.db.get<TagRow>('SELECT * FROM tags WHERE id = ?', [id]);
    if (!existing) {
      return null;
    }

    const timestamp = now();
    const { display, normalized } = normalizeTagName(input.name);

    const conflict = this.db.get<TagRow>(
      'SELECT * FROM tags WHERE normalized_name = ? AND id <> ?',
      [normalized, id]
    );

    if (conflict) {
      return this.mapTag(conflict);
    }

    this.db.transaction(() => {
      this.db.run(
        'UPDATE tags SET name = ?, normalized_name = ?, updated_at = ? WHERE id = ?',
        [display, normalized, timestamp, id]
      );

      const noteIds = this.db.all<{ note_id: string }>('SELECT note_id FROM note_tags WHERE tag_id = ?', [id]);
      for (const note of noteIds) {
        this.updateSearchIndexForNote(note.note_id);
      }
    });

    return this.getTagById(id);
  }

  deleteTag(id: string): boolean {
    const noteIds = this.db.all<{ note_id: string }>('SELECT note_id FROM note_tags WHERE tag_id = ?', [id]);
    const result = this.db.run('DELETE FROM tags WHERE id = ?', [id]);
    if (result.changes === 0) {
      return false;
    }

    for (const note of noteIds) {
      this.updateSearchIndexForNote(note.note_id);
    }

    return true;
  }

  createAttachment(input: CreateAttachmentInput): Attachment {
    const id = randomUUID();
    const timestamp = now();

    this.db.run(
      'INSERT INTO attachments (id, note_id, filename, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, input.noteId, input.filename, input.mimeType, input.size, timestamp]
    );

    return {
      id,
      noteId: input.noteId,
      filename: input.filename,
      mimeType: input.mimeType,
      size: input.size,
      createdAt: timestamp
    };
  }

  listAttachmentsForNote(noteId: string): Attachment[] {
    const rows = this.db.all<AttachmentRow>('SELECT * FROM attachments WHERE note_id = ? ORDER BY created_at ASC', [noteId]);
    return rows.map((row) => this.mapAttachment(row));
  }

  deleteAttachment(id: string): boolean {
    const result = this.db.run('DELETE FROM attachments WHERE id = ?', [id]);
    return result.changes > 0;
  }

  searchNotes(query: string): NoteWithTags[] {
    const ftsQuery = this.buildFtsQuery(query);
    if (!ftsQuery) {
      return [];
    }

    const rows = this.db.all<NoteRow>(
      `SELECT n.* FROM search_index si
       JOIN notes n ON n.id = si.note_id
       WHERE si MATCH ? AND n.deleted_at IS NULL
       ORDER BY n.updated_at DESC`,
      [ftsQuery]
    );

    return this.attachTags(rows.map((row) => this.mapNote(row)));
  }

  private setTagsForNote(noteId: string, tags: Tag[], timestamp: string, options: { replace?: boolean } = {}) {
    const tagIds = tags.map((tag) => tag.id);

    if (options.replace) {
      if (tagIds.length === 0) {
        this.db.run('DELETE FROM note_tags WHERE note_id = ?', [noteId]);
      } else {
        const placeholders = tagIds.map(() => '?').join(', ');
        this.db.run(
          `DELETE FROM note_tags WHERE note_id = ? AND tag_id NOT IN (${placeholders})`,
          [noteId, ...tagIds]
        );
      }
    }

    for (const tag of tags) {
      this.db.run(
        'INSERT OR IGNORE INTO note_tags (note_id, tag_id, created_at) VALUES (?, ?, ?)',
        [noteId, tag.id, timestamp]
      );
    }
  }

  private ensureTags(tagNames: string[], timestamp: string): Tag[] {
    const normalizedUnique = Array.from(
      new Map(
        tagNames
          .map(normalizeTagName)
          .filter((item) => item.display.length > 0)
          .map((item) => [item.normalized, item])
      ).values()
    );

    if (normalizedUnique.length === 0) {
      return [];
    }

    const placeholders = normalizedUnique.map(() => '?').join(', ');
    const existingRows = this.db.all<TagRow>(
      `SELECT * FROM tags WHERE normalized_name IN (${placeholders})`,
      normalizedUnique.map((item) => item.normalized)
    );

    const existingMap = new Map(existingRows.map((row) => [row.normalized_name, row] as const));
    const results: Tag[] = [];

    for (const tag of normalizedUnique) {
      const existing = existingMap.get(tag.normalized);
      if (existing) {
        results.push(this.mapTag(existing));
        continue;
      }

      const id = randomUUID();
      this.db.run(
        'INSERT INTO tags (id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [id, tag.display, tag.normalized, timestamp, timestamp]
      );
      results.push({
        id,
        name: tag.display,
        normalizedName: tag.normalized,
        createdAt: timestamp,
        updatedAt: timestamp
      });
    }

    return results;
  }

  private updateSearchIndexForNote(noteId: string) {
    const noteRow = this.db.get<NoteRow>('SELECT * FROM notes WHERE id = ?', [noteId]);
    if (!noteRow || noteRow.deleted_at) {
      this.removeFromSearchIndex(noteId);
      return;
    }

    const tags = this.getTagsForNoteIds([noteId]).get(noteId) ?? [];
    const tagsText = tags.map((tag) => tag.name).join(' ');

    this.db.run('DELETE FROM search_index WHERE note_id = ?', [noteId]);
    this.db.run(
      'INSERT INTO search_index (note_id, title, markdown, tags) VALUES (?, ?, ?, ?)',
      [noteId, noteRow.title, noteRow.markdown, tagsText]
    );
  }

  private removeFromSearchIndex(noteId: string) {
    this.db.run('DELETE FROM search_index WHERE note_id = ?', [noteId]);
  }

  private buildFtsQuery(query: string): string {
    const tokens = query
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 0);

    if (tokens.length === 0) {
      return '';
    }

    return tokens
      .map((token) => `${this.escapeFtsToken(token)}*`)
      .join(' ');
  }

  private escapeFtsToken(token: string): string {
    return token.replace(/["']/g, '');
  }

  private attachTags(notes: Note[]): NoteWithTags[] {
    if (notes.length === 0) {
      return [];
    }

    const noteIds = notes.map((note) => note.id);
    const tagsByNote = this.getTagsForNoteIds(noteIds);

    return notes.map((note) => ({
      ...note,
      tags: tagsByNote.get(note.id) ?? []
    }));
  }

  private getTagsForNoteIds(noteIds: string[]): Map<string, Tag[]> {
    if (noteIds.length === 0) {
      return new Map();
    }

    const placeholders = noteIds.map(() => '?').join(', ');
    const rows = this.db.all<NoteTagJoinRow>(
      `SELECT nt.note_id, t.id, t.name, t.normalized_name, t.created_at, t.updated_at
       FROM note_tags nt
       JOIN tags t ON t.id = nt.tag_id
       WHERE nt.note_id IN (${placeholders})
       ORDER BY t.name ASC`,
      noteIds
    );

    const map = new Map<string, Tag[]>();
    for (const row of rows) {
      const tag = this.mapTag(row);
      const existing = map.get(row.note_id);
      if (!existing) {
        map.set(row.note_id, [tag]);
      } else {
        existing.push(tag);
      }
    }

    return map;
  }

  private mapNotebook(row: NotebookRow): Notebook {
    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  private mapNote(row: NoteRow): Note {
    return {
      id: row.id,
      notebookId: row.notebook_id,
      title: row.title,
      markdown: row.markdown,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    };
  }

  private mapTag(row: TagRow): Tag {
    return {
      id: row.id,
      name: row.name,
      normalizedName: row.normalized_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  private mapAttachment(row: AttachmentRow): Attachment {
    return {
      id: row.id,
      noteId: row.note_id,
      filename: row.filename,
      mimeType: row.mime_type,
      size: row.size,
      createdAt: row.created_at
    };
  }
}

export type {
  CreateAttachmentInput,
  CreateNoteInput,
  CreateNotebookInput,
  UpdateNoteInput,
  UpdateNotebookInput,
  UpdateTagInput
};
