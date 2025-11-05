import { spawn } from 'child_process';
import { config } from './config';
import * as path from 'path';
import * as fs from 'fs';

export async function performOCR(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const outputBase = path.join(path.dirname(filePath), `ocr_${Date.now()}`);
    const outputFile = `${outputBase}.txt`;

    const tesseract = spawn('tesseract', [
      filePath,
      outputBase,
      '-l',
      config.ocrLangs,
      'txt'
    ]);

    let stderr = '';

    tesseract.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    tesseract.on('close', (code) => {
      if (code === 0) {
        try {
          if (fs.existsSync(outputFile)) {
            const text = fs.readFileSync(outputFile, 'utf-8');
            fs.unlinkSync(outputFile);
            resolve(text.trim());
          } else {
            resolve('');
          }
        } catch (error) {
          reject(error);
        }
      } else {
        reject(new Error(`Tesseract failed with code ${code}: ${stderr}`));
      }
    });

    tesseract.on('error', (error) => {
      reject(error);
    });
  });
}

export function isOCRSupported(mimeType: string): boolean {
  const ocrMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/tiff',
    'image/bmp',
    'image/webp',
    'application/pdf'
  ];
  return ocrMimeTypes.includes(mimeType);
}

export async function convertPDFToImage(pdfPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const pdftoppm = spawn('pdftoppm', [
      pdfPath,
      outputPath,
      '-png',
      '-f',
      '1',
      '-l',
      '1',
      '-singlefile'
    ]);

    let stderr = '';

    pdftoppm.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    pdftoppm.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`pdftoppm failed with code ${code}: ${stderr}`));
      }
    });

    pdftoppm.on('error', (error) => {
      reject(error);
    });
  });
}
