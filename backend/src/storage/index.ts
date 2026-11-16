import { LocalStorageAdapter } from './localStorage.adapter';
import { IStorageAdapter } from './storage.interface';

// Default active storage provider for local development (can be swapped with S3/GCS/Azure adapter in future)
export const storageAdapter: IStorageAdapter = new LocalStorageAdapter();

export * from './storage.interface';
export * from './localStorage.adapter';
