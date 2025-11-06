import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { SQLiteDatabase, connectToDatabase } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

type MigrationSource = SQLiteDatabase | string | undefined;

export async function runMigrations(source?: MigrationSource, migrationsDir: string = DEFAULT_MIGRATIONS_DIR): Promise<void> {
  let db: SQLiteDatabase;
  let shouldClose = false;

  if (source instanceof SQLiteDatabase) {
    db = source;
  } else {
    db = connectToDatabase(source);
    shouldClose = true;
  }

  try {
    await ensureDirectory(migrationsDir);
    const files = (await fs.readdir(migrationsDir))
      .filter((file) => file.endsWith('.sql'))
      .sort();

    db.run(
      `CREATE TABLE IF NOT EXISTS migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )`
    );

    for (const file of files) {
      const id = file;
      const alreadyApplied = db.get<{ id: string }>(
        'SELECT id FROM migrations WHERE id = ? LIMIT 1',
        [id]
      );

      if (alreadyApplied) {
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');

      db.transaction(() => {
        db.exec(sql);
        db.run('INSERT INTO migrations (id, applied_at) VALUES (?, ?)', [id, new Date().toISOString()]);
      });
    }
  } finally {
    if (shouldClose) {
      db.close();
    }
  }
}

async function ensureDirectory(dirPath: string): Promise<void> {
  try {
    await fs.access(dirPath);
  } catch {
    await fs.mkdir(dirPath, { recursive: true });
  }
}

if (import.meta.url === process.argv[1] || import.meta.url === `file://${process.argv[1]}`) {
  runMigrations().then(() => {
    console.log('Migrations applied');
  }).catch((error) => {
    console.error('Failed to apply migrations');
    console.error(error);
    process.exit(1);
  });
}
