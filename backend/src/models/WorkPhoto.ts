import mongoose, { Schema, Document, Model } from 'mongoose';

export const MAX_PHOTO_SIZE_BYTES = 15 * 1024 * 1024; // 15 Megabytes
export const ALLOWED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface IPhotoGpsLocation {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
}

export interface IWorkPhoto {
  _id: mongoose.Types.ObjectId;
  workEntryId: mongoose.Types.ObjectId;
  photoType: 'BEFORE' | 'AFTER';
  uploadStatus: 'UPLOADED' | 'NOT_AVAILABLE';
  storageProvider?: 'LOCAL' | 'S3' | 'GCS' | 'AZURE' | null;
  storageKey?: string | null;
  url?: string | null;
  originalFileName?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  capturedAt?: Date | null;
  gpsLocation?: IPhotoGpsLocation | null;
  evidenceCategory?: string | null;
  evidenceDescription?: string | null;
  unavailableReason?: string | null;
  unavailableNotes?: string;
  uploadedById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type WorkPhotoDocument = Document<unknown, object, IWorkPhoto> & IWorkPhoto;

const PhotoGpsLocationSchema = new Schema<IPhotoGpsLocation>(
  {
    latitude: {
      type: Number,
      required: true,
      min: [-90, 'Latitude must be between -90 and 90'],
      max: [90, 'Latitude must be between -90 and 90'],
    },
    longitude: {
      type: Number,
      required: true,
      min: [-180, 'Longitude must be between -180 and 180'],
      max: [180, 'Longitude must be between -180 and 180'],
    },
    accuracyM: {
      type: Number,
      default: null,
      min: [0, 'Accuracy cannot be negative'],
    },
  },
  { _id: false }
);

const WorkPhotoSchema = new Schema<IWorkPhoto>(
  {
    workEntryId: {
      type: Schema.Types.ObjectId,
      ref: 'DailyWorkEntry',
      required: [true, 'Work Entry reference is required'],
      index: true,
    },
    photoType: {
      type: String,
      required: [true, 'Photo type is required'],
      enum: {
        values: ['BEFORE', 'AFTER'],
        message: 'Photo type must be either BEFORE or AFTER',
      },
    },
    uploadStatus: {
      type: String,
      required: [true, 'Upload status is required'],
      enum: {
        values: ['UPLOADED', 'NOT_AVAILABLE'],
        message: 'Upload status must be either UPLOADED or NOT_AVAILABLE',
      },
      default: 'UPLOADED',
    },
    storageProvider: {
      type: String,
      enum: {
        values: ['LOCAL', 'S3', 'GCS', 'AZURE'],
        message: '{VALUE} is not a supported storage provider',
      },
      default: null,
      validate: {
        validator: function (this: IWorkPhoto, v: string | null) {
          if (this.uploadStatus === 'UPLOADED') {
            return typeof v === 'string' && ['LOCAL', 'S3', 'GCS', 'AZURE'].includes(v);
          }
          return true;
        },
        message: 'Storage provider is required when uploadStatus is UPLOADED',
      },
    },
    storageKey: {
      type: String,
      default: null,
      trim: true,
      validate: {
        validator: function (this: IWorkPhoto, v: string | null) {
          if (this.uploadStatus === 'UPLOADED') {
            return typeof v === 'string' && v.trim().length > 0;
          }
          return true;
        },
        message: 'Storage key is required when uploadStatus is UPLOADED',
      },
    },
    url: {
      type: String,
      default: null,
      trim: true,
      validate: {
        validator: function (this: IWorkPhoto, v: string | null) {
          if (this.uploadStatus === 'UPLOADED') {
            return typeof v === 'string' && v.trim().length > 0;
          }
          return true;
        },
        message: 'Photo access URL is required when uploadStatus is UPLOADED',
      },
    },
    originalFileName: {
      type: String,
      default: null,
      trim: true,
    },
    mimeType: {
      type: String,
      default: null,
      trim: true,
      validate: {
        validator: function (this: IWorkPhoto, v: string | null) {
          if (this.uploadStatus === 'UPLOADED') {
            return typeof v === 'string' && ALLOWED_PHOTO_MIME_TYPES.includes(v.toLowerCase());
          }
          return true;
        },
        message: `Image MIME type must be one of: ${ALLOWED_PHOTO_MIME_TYPES.join(', ')}`,
      },
    },
    fileSizeBytes: {
      type: Number,
      default: null,
      validate: {
        validator: function (this: IWorkPhoto, v: number | null) {
          if (this.uploadStatus === 'UPLOADED') {
            return typeof v === 'number' && v > 0 && v <= MAX_PHOTO_SIZE_BYTES;
          }
          return true;
        },
        message: `Photo file size must be greater than 0 and cannot exceed 15 MB (${MAX_PHOTO_SIZE_BYTES} bytes)`,
      },
    },
    capturedAt: {
      type: Date,
      default: null,
    },
    gpsLocation: {
      type: PhotoGpsLocationSchema,
      default: null,
    },
    evidenceCategory: {
      type: String,
      default: null,
      trim: true,
    },
    evidenceDescription: {
      type: String,
      default: null,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    unavailableReason: {
      type: String,
      default: null,
      trim: true,
      validate: {
        validator: function (this: IWorkPhoto, v: string | null) {
          if (this.uploadStatus === 'NOT_AVAILABLE') {
            return typeof v === 'string' && v.trim().length >= 3;
          }
          return true;
        },
        message: 'A valid reason (minimum 3 characters) is mandatory when photos cannot be uploaded',
      },
    },
    unavailableNotes: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    uploadedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Uploader user ID is required'],
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'work_photos',
  }
);

// Compound index for querying photos by entry and stage
WorkPhotoSchema.index({ workEntryId: 1, photoType: 1 });
WorkPhotoSchema.index({ uploadStatus: 1 });

export const WorkPhoto: Model<IWorkPhoto> =
  mongoose.models.WorkPhoto || mongoose.model<IWorkPhoto>('WorkPhoto', WorkPhotoSchema);
