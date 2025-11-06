import Database, { type Database as DatabaseInstance, type RunResult } from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { resolveDatabasePath } from '../config.js';

export type QueryParameters = Record<string, unknown> | unknown[];

export class SQLiteDatabase {
  private readonly db: DatabaseInstance;
  readonly filePath: string;

  constructor(databasePath?: string) {
    const resolvedPath = resolveDatabasePath(databasePath);
    this.filePath = resolvedPath;
    this.ensureDirectory(resolvedPath);
    this.db = new Database(resolvedPath, {
      fileMustExist: false,
      timeout: 5000
    });
    this.applyPragmas();
  }

  private ensureDirectory(resolvedPath: string) {
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private applyPragmas() {
    const pragmas = [
      "journal_mode = WAL",
      "synchronous = NORMAL",
      "foreign_keys = ON",
      "busy_timeout = 5000",
      "cache_size = -16000"
    ];

    for (const pragma of pragmas) {
      this.db.pragma(pragma);
    }
  }

  run(sql: string, params?: QueryParameters): RunResult {
    return this.db.prepare(sql).run(this.normalizeParams(params));
  }

  get<T = unknown>(sql: string, params?: QueryParameters): T | undefined {
    return this.db.prepare(sql).get(this.normalizeParams(params)) as T | undefined;
  }

  all<T = unknown>(sql: string, params?: QueryParameters): T[] {
    return this.db.prepare(sql).all(this.normalizeParams(params)) as T[];
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  transaction<T>(fn: () => T): T {
    const wrapped = this.db.transaction(fn);
    return wrapped();
  }

  close(): void {
    this.db.close();
  }

  private normalizeParams(params?: QueryParameters): QueryParameters {
    if (!params) {
      return {};
    }

    if (Array.isArray(params)) {
      return params;
    }

    return params;
  }
}

export function connectToDatabase(databasePath?: string): SQLiteDatabase {
  return new SQLiteDatabase(databasePath);
}
