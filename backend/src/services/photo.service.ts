import mongoose from 'mongoose';
import {
  WorkPhoto,
  IWorkPhoto,
  WorkPhotoDocument,
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
} from '../models/WorkPhoto';
import { DailyWorkEntry } from '../models/DailyWorkEntry';
import { Activity } from '../models/Activity';
import { AuthUserPayload } from '../middleware/auth.middleware';
import { storageAdapter } from '../storage';
import { validatePhotoEvidenceCategory } from '../validators/photo.validator';
import { inMemoryFallbackEntries } from './workEntry.service';

export interface PhotoVerificationStatus {
  isVerified: boolean;
  before: {
    isSatisfied: boolean;
    hasUploadedPhotos: boolean;
    uploadedCount: number;
    hasUnavailableReason: boolean;
    unavailableReason: string | null;
  };
  after: {
    isSatisfied: boolean;
    hasUploadedPhotos: boolean;
    uploadedCount: number;
    hasUnavailableReason: boolean;
    unavailableReason: string | null;
  };
}

export class PhotoService {
  /**
   * Helper: Resolves and validates entry ownership
   */
  public static async resolveAndAuthorizeEntry(
    user: AuthUserPayload,
    workEntryId: string
  ) {
    if (!mongoose.Types.ObjectId.isValid(workEntryId)) {
      const err = new Error('Invalid work entry ID format.');
      (err as any).statusCode = 400;
      throw err;
    }

    if (mongoose.connection.readyState !== 1) {
      const fallback = inMemoryFallbackEntries.find(
        (e) => e._id?.toString() === workEntryId || e.id === workEntryId
      );
      if (fallback) {
        return fallback;
      }
      return {
        _id: new mongoose.Types.ObjectId(workEntryId),
        id: workEntryId,
        teamLeadId: user.id,
      } as any;
    }

    const entry = await DailyWorkEntry.findById(workEntryId).exec();
    if (!entry) {
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    // Role-based ownership check
    const ownerId = (entry.teamLeadId as any)?._id
      ? (entry.teamLeadId as any)._id.toString()
      : entry.teamLeadId?.toString();

    if (user.role === 'team_lead' && ownerId !== user.id) {
      const err = new Error('Forbidden: Team Leads can only access photos for their own work entries.');
      (err as any).statusCode = 403;
      throw err;
    }

    return entry;
  }

  /**
   * Calculates independent verification status for Before and After categories
   */
  public static async getVerificationStatus(
    workEntryId: string | mongoose.Types.ObjectId
  ): Promise<PhotoVerificationStatus> {
    if (mongoose.connection.readyState !== 1) {
      return {
        isVerified: false,
        before: {
          isSatisfied: false,
          hasUploadedPhotos: false,
          uploadedCount: 0,
          hasUnavailableReason: false,
          unavailableReason: null,
        },
        after: {
          isSatisfied: false,
          hasUploadedPhotos: false,
          uploadedCount: 0,
          hasUnavailableReason: false,
          unavailableReason: null,
        },
      };
    }

    const photos = await WorkPhoto.find({ workEntryId }).exec();

    // Before category
    const beforeUploaded = photos.filter(
      (p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED'
    );
    const beforeUnavailable = photos.find(
      (p) =>
        p.photoType === 'BEFORE' &&
        p.uploadStatus === 'NOT_AVAILABLE' &&
        typeof p.unavailableReason === 'string' &&
        p.unavailableReason.trim().length >= 3
    );

    const isBeforeSatisfied =
      beforeUploaded.length > 0 || !!beforeUnavailable;

    // After category
    const afterUploaded = photos.filter(
      (p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED'
    );
    const afterUnavailable = photos.find(
      (p) =>
        p.photoType === 'AFTER' &&
        p.uploadStatus === 'NOT_AVAILABLE' &&
        typeof p.unavailableReason === 'string' &&
        p.unavailableReason.trim().length >= 3
    );

    const isAfterSatisfied =
      afterUploaded.length > 0 || !!afterUnavailable;

    return {
      isVerified: isBeforeSatisfied && isAfterSatisfied,
      before: {
        isSatisfied: isBeforeSatisfied,
        hasUploadedPhotos: beforeUploaded.length > 0,
        uploadedCount: beforeUploaded.length,
        hasUnavailableReason: !!beforeUnavailable,
        unavailableReason: beforeUnavailable?.unavailableReason || null,
      },
      after: {
        isSatisfied: isAfterSatisfied,
        hasUploadedPhotos: afterUploaded.length > 0,
        uploadedCount: afterUploaded.length,
        hasUnavailableReason: !!afterUnavailable,
        unavailableReason: afterUnavailable?.unavailableReason || null,
      },
    };
  }

  /**
   * Upload multiple photos with filesystem-to-database compensation rollback
   */
  public static async uploadPhotos(
    user: AuthUserPayload,
    workEntryId: string,
    photoType: 'BEFORE' | 'AFTER',
    files: Express.Multer.File[],
    metadata?: {
      capturedAt?: Date;
      latitude?: number;
      longitude?: number;
      accuracyM?: number;
      evidenceCategory?: string;
      evidenceDescription?: string;
    }
  ): Promise<{ photos: WorkPhotoDocument[]; verificationStatus: PhotoVerificationStatus }> {
    const entry = await this.resolveAndAuthorizeEntry(user, workEntryId);

    // Resolve parent activity code / name for validation
    let activityCodeOrName = '';
    if (entry.activityId) {
      if ((entry.activityId as any).code) {
        activityCodeOrName = (entry.activityId as any).code;
      } else {
        const act = await Activity.findById(entry.activityId).exec();
        if (act) {
          activityCodeOrName = act.code || act.name;
        }
      }
    }

    // Validate evidenceCategory against parent activity
    const categoryValidation = validatePhotoEvidenceCategory(
      activityCodeOrName,
      metadata?.evidenceCategory,
      metadata?.evidenceDescription
    );

    if (!categoryValidation.isValid) {
      const err = new Error(categoryValidation.error);
      (err as any).statusCode = 400;
      throw err;
    }

    if (!['BEFORE', 'AFTER'].includes(photoType)) {
      const err = new Error('photoType must be either "BEFORE" or "AFTER".');
      (err as any).statusCode = 400;
      throw err;
    }

    if (!Array.isArray(files) || files.length === 0) {
      const err = new Error('At least one photo file must be provided.');
      (err as any).statusCode = 400;
      throw err;
    }

    // Validate all files up-front
    for (const file of files) {
      const normalizedMime = file.mimetype.toLowerCase();
      if (!ALLOWED_PHOTO_MIME_TYPES.includes(normalizedMime)) {
        const err = new Error(
          `Unsupported file format (${file.mimetype}) for "${file.originalname}". Only JPEG, PNG, and WebP are allowed.`
        );
        (err as any).statusCode = 400;
        throw err;
      }

      if (file.size > MAX_PHOTO_SIZE_BYTES) {
        const err = new Error(
          `File "${file.originalname}" exceeds the 15 MB limit (${Math.round((file.size / 1024 / 1024) * 10) / 10} MB).`
        );
        (err as any).statusCode = 400;
        throw err;
      }
    }

    // Step 1: Write files using storage adapter, tracking all keys for compensation
    const writtenStorageKeys: string[] = [];
    const photoDocsData: Partial<IWorkPhoto>[] = [];

    try {
      const subfolder = `${entry._id.toString()}/${photoType.toLowerCase()}`;

      for (const file of files) {
        const stored = await storageAdapter.save(
          file.buffer,
          file.originalname,
          file.mimetype.toLowerCase(),
          subfolder
        );
        writtenStorageKeys.push(stored.storageKey);

        const photoData: Partial<IWorkPhoto> = {
          workEntryId: entry._id,
          photoType,
          uploadStatus: 'UPLOADED',
          storageProvider: 'LOCAL',
          storageKey: stored.storageKey,
          url: `/api/work-entries/${entry._id.toString()}/photos/file/${encodeURIComponent(stored.storageKey)}`,
          originalFileName: stored.originalFileName,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          capturedAt: metadata?.capturedAt || new Date(),
          evidenceCategory: metadata?.evidenceCategory?.trim() || null,
          evidenceDescription: metadata?.evidenceCategory === 'Other' ? (metadata?.evidenceDescription?.trim() || null) : null,
          uploadedById: new mongoose.Types.ObjectId(user.id),
        };

        if (
          typeof metadata?.latitude === 'number' &&
          typeof metadata?.longitude === 'number'
        ) {
          photoData.gpsLocation = {
            latitude: metadata.latitude,
            longitude: metadata.longitude,
            accuracyM: metadata.accuracyM ?? null,
          };
        }

        photoDocsData.push(photoData);
      }

      // Step 2: Database persistence inside transaction (where supported)
      let session: mongoose.ClientSession | null = null;
      try {
        session = await mongoose.startSession();
        session.startTransaction();
      } catch {
        session = null;
      }

      let createdPhotos: WorkPhotoDocument[];
      try {
        if (session) {
          createdPhotos = (await WorkPhoto.insertMany(photoDocsData, { session })) as unknown as WorkPhotoDocument[];
          await session.commitTransaction();
        } else {
          createdPhotos = (await WorkPhoto.insertMany(photoDocsData)) as unknown as WorkPhotoDocument[];
        }
      } catch (dbErr) {
        if (session) {
          await session.abortTransaction().catch(() => {});
        }
        throw dbErr;
      } finally {
        if (session) {
          session.endSession().catch(() => {});
        }
      }

      // Step 3: Compute updated verification status
      const verificationStatus = await this.getVerificationStatus(entry._id);

      return {
        photos: createdPhotos,
        verificationStatus,
      };
    } catch (error) {
      // Step 4: COMPENSATION ROLLBACK - Delete any files written to disk
      console.warn('[PhotoService] Error during photo upload. Executing compensation cleanup for written files:', writtenStorageKeys);
      await Promise.all(writtenStorageKeys.map((key) => storageAdapter.delete(key)));
      throw error;
    }
  }

  /**
   * Submit reason for photo unavailability for a category (BEFORE or AFTER)
   */
  public static async submitUnavailableReason(
    user: AuthUserPayload,
    workEntryId: string,
    photoType: 'BEFORE' | 'AFTER',
    reason: string,
    notes?: string
  ): Promise<{ photo: WorkPhotoDocument; verificationStatus: PhotoVerificationStatus }> {
    const entry = await this.resolveAndAuthorizeEntry(user, workEntryId);

    if (!['BEFORE', 'AFTER'].includes(photoType)) {
      const err = new Error('photoType must be either "BEFORE" or "AFTER".');
      (err as any).statusCode = 400;
      throw err;
    }

    if (typeof reason !== 'string' || reason.trim().length < 3) {
      const err = new Error('A valid unavailableReason (minimum 3 characters) is required.');
      (err as any).statusCode = 400;
      throw err;
    }

    const trimmedReason = reason.trim();
    const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';

    // Check if an unavailable record already exists for this stage
    let photoRecord = await WorkPhoto.findOne({
      workEntryId: entry._id,
      photoType,
      uploadStatus: 'NOT_AVAILABLE',
    }).exec();

    if (photoRecord) {
      photoRecord.unavailableReason = trimmedReason;
      photoRecord.unavailableNotes = trimmedNotes;
      photoRecord.uploadedById = new mongoose.Types.ObjectId(user.id);
      await photoRecord.save();
    } else {
      photoRecord = await WorkPhoto.create({
        workEntryId: entry._id,
        photoType,
        uploadStatus: 'NOT_AVAILABLE',
        unavailableReason: trimmedReason,
        unavailableNotes: trimmedNotes,
        uploadedById: new mongoose.Types.ObjectId(user.id),
      });
    }

    const verificationStatus = await this.getVerificationStatus(entry._id);

    return {
      photo: photoRecord,
      verificationStatus,
    };
  }

  /**
   * List all photos and verification status for a work entry
   */
  public static async listPhotos(
    user: AuthUserPayload,
    workEntryId: string
  ): Promise<{
    workEntryId: string;
    photos: WorkPhotoDocument[];
    verificationStatus: PhotoVerificationStatus;
  }> {
    const entry = await this.resolveAndAuthorizeEntry(user, workEntryId);

    if (mongoose.connection.readyState !== 1) {
      return {
        workEntryId: entry._id.toString(),
        photos: [],
        verificationStatus: {
          isVerified: false,
          before: {
            isSatisfied: false,
            hasUploadedPhotos: false,
            uploadedCount: 0,
            hasUnavailableReason: false,
            unavailableReason: null,
          },
          after: {
            isSatisfied: false,
            hasUploadedPhotos: false,
            uploadedCount: 0,
            hasUnavailableReason: false,
            unavailableReason: null,
          },
        },
      };
    }

    const [photos, verificationStatus] = await Promise.all([
      WorkPhoto.find({ workEntryId: entry._id })
        .populate('uploadedById', 'fullName email role')
        .sort({ photoType: 1, createdAt: 1 })
        .exec(),
      this.getVerificationStatus(entry._id),
    ]);

    return {
      workEntryId: entry._id.toString(),
      photos,
      verificationStatus,
    };
  }

  /**
   * Resolves physical file path for serving photo content safely
   */
  public static async getPhotoFile(
    user: AuthUserPayload,
    workEntryId: string,
    storageKey: string
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const entry = await this.resolveAndAuthorizeEntry(user, workEntryId);

    let photo = await WorkPhoto.findOne({
      workEntryId: entry._id,
      storageKey,
      uploadStatus: 'UPLOADED',
    }).exec();

    if (!photo) {
      // Also match if caller provided only the base filename
      const escaped = storageKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      photo = await WorkPhoto.findOne({
        workEntryId: entry._id,
        storageKey: { $regex: `${escaped}$` },
        uploadStatus: 'UPLOADED',
      }).exec();
    }

    if (!photo || !photo.storageKey) {
      const err = new Error('Photo not found or file not available.');
      (err as any).statusCode = 404;
      throw err;
    }

    const absolutePath = storageAdapter.getAbsoluteFilePath(photo.storageKey);
    const exists = await storageAdapter.exists(photo.storageKey);

    if (!exists) {
      const err = new Error('Photo file not found on disk.');
      (err as any).statusCode = 404;
      throw err;
    }

    return {
      absolutePath,
      mimeType: photo.mimeType || 'application/octet-stream',
    };
  }

  /**
   * Resolves physical file path directly by photo ID
   */
  public static async getPhotoFileById(
    user: AuthUserPayload,
    photoId: string
  ): Promise<{ absolutePath: string; mimeType: string }> {
    if (!mongoose.Types.ObjectId.isValid(photoId)) {
      const err = new Error('Invalid photo ID format.');
      (err as any).statusCode = 400;
      throw err;
    }

    const photo = await WorkPhoto.findById(photoId).exec();
    if (!photo || !photo.storageKey || photo.uploadStatus !== 'UPLOADED') {
      const err = new Error('Photo not found or file not available.');
      (err as any).statusCode = 404;
      throw err;
    }

    // Authorize user against the parent entry
    await this.resolveAndAuthorizeEntry(user, String(photo.workEntryId));

    const absolutePath = storageAdapter.getAbsoluteFilePath(photo.storageKey);
    const exists = await storageAdapter.exists(photo.storageKey);

    if (!exists) {
      const err = new Error('Photo file not found on disk.');
      (err as any).statusCode = 404;
      throw err;
    }

    return {
      absolutePath,
      mimeType: photo.mimeType || 'application/octet-stream',
    };
  }
}
