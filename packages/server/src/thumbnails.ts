import sharp from 'sharp';
import * as path from 'path';
import * as fs from 'fs';
import { config } from './config';
import { convertPDFToImage } from './ocr';

const THUMBNAIL_SIZE = 300;

export async function generateThumbnail(
  filePath: string,
  filename: string,
  mimeType: string
): Promise<boolean> {
  const thumbnailsDir = path.join(config.attachmentsRoot, '.thumbnails');
  const thumbnailPath = path.join(thumbnailsDir, `${filename}.jpg`);

  try {
    if (mimeType === 'application/pdf') {
      const tempImagePath = path.join(thumbnailsDir, `temp_${filename}`);
      await convertPDFToImage(filePath, tempImagePath);
      
      const convertedImage = `${tempImagePath}.png`;
      if (fs.existsSync(convertedImage)) {
        await sharp(convertedImage)
          .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside' })
          .jpeg({ quality: 80 })
          .toFile(thumbnailPath);
        
        fs.unlinkSync(convertedImage);
        return true;
      }
      return false;
    } else if (mimeType.startsWith('image/')) {
      await sharp(filePath)
        .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside' })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);
      
      return true;
    }
    
    return false;
  } catch (error) {
    console.error(`Failed to generate thumbnail for ${filename}:`, error);
    return false;
  }
}

export function getThumbnailPath(filename: string): string {
  return path.join(config.attachmentsRoot, '.thumbnails', `${filename}.jpg`);
}

export function thumbnailExists(filename: string): boolean {
  return fs.existsSync(getThumbnailPath(filename));
}
