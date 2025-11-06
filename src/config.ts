import path from 'path';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');

export const NODE_ENV = process.env.NODE_ENV ?? 'development';
export const DEFAULT_DATABASE_PATH = process.env.DATABASE_PATH ?? path.join(DEFAULT_DATA_DIR, 'app.db');
export const PORT = Number(process.env.PORT ?? 3000);

export function resolveDatabasePath(dbPath?: string): string {
  return dbPath ?? DEFAULT_DATABASE_PATH;
}
