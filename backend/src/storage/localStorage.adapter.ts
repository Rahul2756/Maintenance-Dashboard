import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { IStorageAdapter, StoredFileResult } from './storage.interface';

export class LocalStorageAdapter implements IStorageAdapter {
  private baseDir: string;

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir || path.resolve(__dirname, '../../uploads/work-photos');
    this.ensureDirectory(this.baseDir);
  }

  private ensureDirectory(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  /**
   * Sanitizes subfolder and filename to prevent directory traversal
   */
  private sanitizeSubfolder(subfolder?: string): string {
    if (!subfolder) return '';
    // Strip any traversal tokens and redundant slashes
    return subfolder
      .replace(/\.\./g, '')
      .replace(/[\\/]+/g, '/')
      .replace(/^\/|\/$/g, '');
  }

  public async save(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
    subfolder?: string
  ): Promise<StoredFileResult> {
    const cleanSub = this.sanitizeSubfolder(subfolder);
    const targetDir = cleanSub ? path.join(this.baseDir, cleanSub) : this.baseDir;
    this.ensureDirectory(targetDir);

    // Determine extension safely
    const parsedExt = path.extname(originalName).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(parsedExt)
      ? parsedExt
      : mimeType === 'image/jpeg'
      ? '.jpg'
      : mimeType === 'image/png'
      ? '.png'
      : '.webp';

    const uniqueId = crypto.randomUUID();
    const timestamp = Date.now();
    const storedFilename = `${uniqueId}_${timestamp}${safeExt}`;
    const destinationPath = path.join(targetDir, storedFilename);

    await fs.promises.writeFile(destinationPath, fileBuffer);

    // Relative storage key (e.g. "work-entries/123/before/uuid_ts.jpg")
    const storageKey = cleanSub ? `${cleanSub}/${storedFilename}` : storedFilename;

    return {
      storageProvider: 'LOCAL',
      storageKey,
      url: `/api/photos/file/${encodeURIComponent(storageKey)}`,
      originalFileName: path.basename(originalName),
      mimeType,
      fileSizeBytes: fileBuffer.length,
    };
  }

  public async delete(storageKey: string): Promise<boolean> {
    try {
      const fullPath = this.getAbsoluteFilePath(storageKey);
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
        return true;
      }
      return false;
    } catch (err) {
      console.warn(`[LocalStorage] Failed to delete file for key: ${storageKey}`, err);
      return false;
    }
  }

  public getAbsoluteFilePath(storageKey: string): string {
    // Prevent path traversal
    const cleanKey = storageKey.replace(/\.\./g, '');
    const resolvedBase = path.resolve(this.baseDir);
    const resolvedPath = path.resolve(this.baseDir, cleanKey);

    // Enforce that resolved path remains strictly within base directory
    if (resolvedPath !== resolvedBase && !resolvedPath.startsWith(resolvedBase + path.sep)) {
      throw new Error('Access denied: Illegal file path traversal detected.');
    }

    return resolvedPath;
  }

  public async exists(storageKey: string): Promise<boolean> {
    try {
      const fullPath = this.getAbsoluteFilePath(storageKey);
      return fs.existsSync(fullPath);
    } catch {
      return false;
    }
  }
}
