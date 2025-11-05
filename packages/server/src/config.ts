import * as path from 'path';
import * as fs from 'fs';

export interface Config {
  bindAddress: string;
  port: number;
  attachmentsRoot: string;
  dbPath: string;
  maxAttachmentMB: number;
  ocrLangs: string;
  queueConcurrency: number;
}

function loadConfig(): Config {
  const config: Config = {
    bindAddress: process.env.BIND_ADDRESS || '0.0.0.0',
    port: parseInt(process.env.PORT || '8080', 10),
    attachmentsRoot: process.env.ATTACHMENTS_ROOT || path.join(process.cwd(), 'attachments'),
    dbPath: process.env.DB_PATH || path.join(process.cwd(), 'data', 'notes.db'),
    maxAttachmentMB: parseInt(process.env.MAX_ATTACHMENT_MB || '50', 10),
    ocrLangs: process.env.OCR_LANGS || 'chi_sim+eng',
    queueConcurrency: parseInt(process.env.QUEUE_CONCURRENCY || '2', 10),
  };

  return config;
}

export function validateAndCreatePaths(config: Config): void {
  const dbDir = path.dirname(config.dbPath);
  if (!fs.existsSync(dbDir)) {
    console.log(`Creating database directory: ${dbDir}`);
    fs.mkdirSync(dbDir, { recursive: true });
  }

  if (!fs.existsSync(config.attachmentsRoot)) {
    console.log(`Creating attachments directory: ${config.attachmentsRoot}`);
    fs.mkdirSync(config.attachmentsRoot, { recursive: true });
  }

  const thumbnailsDir = path.join(config.attachmentsRoot, '.thumbnails');
  if (!fs.existsSync(thumbnailsDir)) {
    console.log(`Creating thumbnails directory: ${thumbnailsDir}`);
    fs.mkdirSync(thumbnailsDir, { recursive: true });
  }

  console.log('Configuration validated:');
  console.log(`  - Bind Address: ${config.bindAddress}`);
  console.log(`  - Port: ${config.port}`);
  console.log(`  - Database: ${config.dbPath}`);
  console.log(`  - Attachments: ${config.attachmentsRoot}`);
  console.log(`  - Thumbnails: ${thumbnailsDir}`);
  console.log(`  - Max Attachment Size: ${config.maxAttachmentMB}MB`);
  console.log(`  - OCR Languages: ${config.ocrLangs}`);
  console.log(`  - Queue Concurrency: ${config.queueConcurrency}`);
}

export const config = loadConfig();
