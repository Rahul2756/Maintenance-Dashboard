import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IProjectStretch {
  name: string;
  fromChainageM: number;
  toChainageM: number;
  lengthM: number;
}

export interface IProjectExclusionZone {
  side: 'LHS' | 'RHS';
  classification: 'DPS' | 'UNDER_CONSTRUCTION' | 'HIMALAYAN';
  label: string;
  fromChainageM: number;
  toChainageM: number;
  lengthM: number;
}

export interface IProject {
  _id: mongoose.Types.ObjectId;
  projectCode: string;
  name: string;
  section: string;
  corridor: {
    startChainageM: number;
    endChainageM: number;
    totalLengthM: number;
    carriageways: ('LHS' | 'RHS')[];
  };
  stretches: IProjectStretch[];
  exclusionZones: IProjectExclusionZone[];
  status: 'active' | 'completed' | 'on_hold';
  createdById: mongoose.Types.ObjectId;
  updatedById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ProjectDocument = Document<unknown, object, IProject> & IProject;

const ProjectStretchSchema = new Schema<IProjectStretch>(
  {
    name: { type: String, required: true, trim: true },
    fromChainageM: { type: Number, required: true },
    toChainageM: { type: Number, required: true },
    lengthM: { type: Number, required: true },
  },
  { _id: false }
);

const ProjectExclusionZoneSchema = new Schema<IProjectExclusionZone>(
  {
    side: { type: String, required: true, enum: ['LHS', 'RHS'] },
    classification: {
      type: String,
      required: true,
      enum: ['DPS', 'UNDER_CONSTRUCTION', 'HIMALAYAN'],
    },
    label: { type: String, required: true, trim: true },
    fromChainageM: { type: Number, required: true },
    toChainageM: { type: Number, required: true },
    lengthM: { type: Number, required: true },
  },
  { _id: false }
);

const ProjectSchema = new Schema<IProject>(
  {
    projectCode: {
      type: String,
      required: [true, 'Project code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      default: 'NH-334-MH',
    },
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      default: 'NH-334 Highway Major Maintenance Project',
    },
    section: {
      type: String,
      required: [true, 'Section description is required'],
      trim: true,
      default: 'Muzaffarnagar – Haridwar Section',
    },
    corridor: {
      startChainageM: {
        type: Number,
        required: true,
        default: 130560, // Ch. 130+560
      },
      endChainageM: {
        type: Number,
        required: true,
        default: 206220, // Ch. 206+220 (Official Project Boundary)
      },
      totalLengthM: {
        type: Number,
        required: true,
        default: 75660, // 75,660 metres (75.660 km)
      },
      carriageways: {
        type: [String],
        required: true,
        enum: ['LHS', 'RHS'],
        default: ['LHS', 'RHS'],
      },
    },
    stretches: {
      type: [ProjectStretchSchema],
      default: [
        { name: 'Stretch 1', fromChainageM: 130560, toChainageM: 167250, lengthM: 36690 },
        { name: 'Stretch 2', fromChainageM: 167250, toChainageM: 190000, lengthM: 22750 },
        { name: 'Stretch 3', fromChainageM: 190000, toChainageM: 206220, lengthM: 16220 },
      ],
    },
    exclusionZones: {
      type: [ProjectExclusionZoneSchema],
      default: [
        // LHS Exclusion Zones (Source: Strip Chart & Format.xlsx)
        { side: 'LHS', classification: 'DPS', label: 'Work Done by DPS', fromChainageM: 153000, toChainageM: 161400, lengthM: 8400 },
        { side: 'LHS', classification: 'UNDER_CONSTRUCTION', label: 'Under Construction', fromChainageM: 182100, toChainageM: 188800, lengthM: 6700 },
        { side: 'LHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 191200, toChainageM: 191600, lengthM: 600 },
        { side: 'LHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 191900, toChainageM: 193100, lengthM: 1200 },
        { side: 'LHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 194900, toChainageM: 195300, lengthM: 400 },
        { side: 'LHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 195400, toChainageM: 195700, lengthM: 300 },
        { side: 'LHS', classification: 'DPS', label: 'Work Done by DPS', fromChainageM: 195700, toChainageM: 199400, lengthM: 3700 },
        // RHS Exclusion Zones
        { side: 'RHS', classification: 'DPS', label: 'Work Done by DPS', fromChainageM: 154600, toChainageM: 160000, lengthM: 5400 },
        { side: 'RHS', classification: 'DPS', label: 'Work Done by DPS', fromChainageM: 160200, toChainageM: 163000, lengthM: 2800 },
        { side: 'RHS', classification: 'UNDER_CONSTRUCTION', label: 'Under Construction', fromChainageM: 182100, toChainageM: 188800, lengthM: 6700 },
        { side: 'RHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 191200, toChainageM: 191600, lengthM: 600 },
        { side: 'RHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 191900, toChainageM: 193100, lengthM: 1200 },
        { side: 'RHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 194900, toChainageM: 195300, lengthM: 400 },
        { side: 'RHS', classification: 'HIMALAYAN', label: 'Himalayan', fromChainageM: 195400, toChainageM: 195700, lengthM: 300 },
      ],
    },
    status: {
      type: String,
      required: true,
      enum: ['active', 'completed', 'on_hold'],
      default: 'active',
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator Admin ID is required'],
    },
    updatedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Updator Admin ID is required'],
    },
  },
  {
    timestamps: true,
    collection: 'projects',
  }
);

export const Project: Model<IProject> =
  mongoose.models.Project || mongoose.model<IProject>('Project', ProjectSchema);
