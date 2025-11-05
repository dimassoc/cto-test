import { config } from './config';
import { getDatabase } from './database';
import { performOCR, isOCRSupported } from './ocr';
import { generateThumbnail } from './thumbnails';
import * as path from 'path';

interface QueueTask {
  attachmentId: number;
  filePath: string;
  filename: string;
  mimeType: string;
}

class ProcessingQueue {
  private queue: QueueTask[] = [];
  private processing = 0;
  private maxConcurrency: number;

  constructor(maxConcurrency: number) {
    this.maxConcurrency = maxConcurrency;
  }

  enqueue(task: QueueTask): void {
    this.queue.push(task);
    this.processNext();
  }

  private async processNext(): Promise<void> {
    if (this.processing >= this.maxConcurrency || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift();
    if (!task) return;

    this.processing++;

    try {
      await this.processTask(task);
    } catch (error) {
      console.error(`Failed to process task for attachment ${task.attachmentId}:`, error);
    } finally {
      this.processing--;
      this.processNext();
    }
  }

  private async processTask(task: QueueTask): Promise<void> {
    const db = getDatabase();
    let hasThumbnail = false;
    let ocrText: string | null = null;

    try {
      hasThumbnail = await generateThumbnail(task.filePath, task.filename, task.mimeType);
    } catch (error) {
      console.error(`Thumbnail generation failed for ${task.filename}:`, error);
    }

    if (isOCRSupported(task.mimeType)) {
      try {
        ocrText = await performOCR(task.filePath);
      } catch (error) {
        console.error(`OCR failed for ${task.filename}:`, error);
      }
    }

    const updateStmt = db.prepare(`
      UPDATE attachments
      SET has_thumbnail = ?, ocr_text = ?
      WHERE id = ?
    `);

    updateStmt.run(hasThumbnail ? 1 : 0, ocrText, task.attachmentId);

    console.log(`Processed attachment ${task.attachmentId}: thumbnail=${hasThumbnail}, ocr=${ocrText ? 'yes' : 'no'}`);
  }

  getStatus(): { queueLength: number; processing: number } {
    return {
      queueLength: this.queue.length,
      processing: this.processing,
    };
  }
}

export const processingQueue = new ProcessingQueue(config.queueConcurrency);
