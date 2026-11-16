export interface StoredFileResult {
  storageProvider: 'LOCAL' | 'S3' | 'GCS' | 'AZURE';
  storageKey: string;
  url: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface IStorageAdapter {
  /**
   * Persists a file and returns storage metadata
   */
  save(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
    subfolder?: string
  ): Promise<StoredFileResult>;

  /**
   * Deletes a stored file by storageKey
   */
  delete(storageKey: string): Promise<boolean>;

  /**
   * Resolves absolute filesystem path for local file serving
   */
  getAbsoluteFilePath(storageKey: string): string;

  /**
   * Checks if a file exists
   */
  exists(storageKey: string): Promise<boolean>;
}
