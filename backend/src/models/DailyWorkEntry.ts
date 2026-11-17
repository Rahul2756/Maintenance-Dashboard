import mongoose, { Schema, Document, Model } from 'mongoose';

// Verified Highway Limits
export const CORRIDOR_MIN_CHAINAGE_M = 130560; // Ch. 130+560
export const CORRIDOR_MAX_CHAINAGE_M = 206220; // Ch. 206+220
export const CORRIDOR_TOTAL_LENGTH_M = 75660;  // 75,660 metres

export interface IGpsCoordinates {
  latitude: number;
  longitude: number;
}

export interface IDailyWorkEntry {
  _id: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  teamLeadId: mongoose.Types.ObjectId;
  createdById: mongoose.Types.ObjectId;
  workDate: string; // India Business Date: "YYYY-MM-DD"
  activityId: mongoose.Types.ObjectId;
  activityName: string;
  unit: 'Sqm' | 'Cum' | 'Nos.' | 'Rmt';
  side: 'LHS' | 'RHS';
  lane: 'F/L' | 'S/L' | 'F/L & S/L';
  fromChainageM: number;
  toChainageM: number;
  lengthM: number;
  widthM?: number | null;
  depthMm?: number | null;
  achievedToday: number;
  calculatedQty?: number | null;
  varianceQty?: number | null;
  remarks?: string;
  hasGps: boolean;
  gpsCoordinates?: IGpsCoordinates | null;
  editCount: number;
  lastEditedById?: mongoose.Types.ObjectId | null;
  lastEditedAt?: Date | null;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedById?: mongoose.Types.ObjectId | null;
  deletionReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
  // Virtuals
  fromChainageText?: string;
  toChainageText?: string;
}

export interface DailyWorkEntryModel extends Model<IDailyWorkEntry> {
  getConflictingLanes(lane: string): string[];
  findOverlapConflict(params: {
    workDate: string;
    side: 'LHS' | 'RHS';
    lane: 'F/L' | 'S/L' | 'F/L & S/L';
    activityName: string;
    fromChainageM: number;
    toChainageM: number;
    excludeId?: mongoose.Types.ObjectId | string;
  }): Promise<DailyWorkEntryDocument | null>;
}

export type DailyWorkEntryDocument = Document<unknown, object, IDailyWorkEntry> &
  IDailyWorkEntry;

/**
 * Format raw integer metres (e.g. 181360) into standard highway chainage text (e.g. "181+360")
 */
export function formatChainageM(metres: number): string {
  const km = Math.floor(metres / 1000);
  const m = Math.abs(metres % 1000);
  return `${km}+${String(m).padStart(3, '0')}`;
}

const GpsCoordinatesSchema = new Schema<IGpsCoordinates>(
  {
    latitude: {
      type: Number,
      required: true,
      min: [-90, 'Latitude must be between -90 and 90'],
      max: [90, 'Latitude must be between -90 and 90'],
      validate: {
        validator: (v: number) => v >= 29.0 && v <= 30.5,
        message: 'GPS latitude ({VALUE}) is outside the verified NH-334 corridor region (29.0 - 30.5)',
      },
    },
    longitude: {
      type: Number,
      required: true,
      min: [-180, 'Longitude must be between -180 and 180'],
      max: [180, 'Longitude must be between -180 and 180'],
      validate: {
        validator: (v: number) => v >= 77.0 && v <= 78.5,
        message: 'GPS longitude ({VALUE}) is outside the verified NH-334 corridor region (77.0 - 78.5)',
      },
    },
  },
  { _id: false }
);

const DailyWorkEntrySchema = new Schema<IDailyWorkEntry, DailyWorkEntryModel>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
      index: true,
    },
    teamLeadId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Team Lead author ID is required'],
      index: true,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Original creator ID is required'],
      immutable: true,
    },
    workDate: {
      type: String,
      required: [true, 'Work date (YYYY-MM-DD) is required'],
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Work date must follow India business format YYYY-MM-DD'],
      index: true,
    },
    activityId: {
      type: Schema.Types.ObjectId,
      ref: 'Activity',
      required: [true, 'Activity reference is required'],
    },
    activityName: {
      type: String,
      required: [true, 'Activity name is required'],
      trim: true,
      index: true,
    },
    unit: {
      type: String,
      required: [true, 'Unit of measurement is required'],
      enum: {
        values: ['Sqm', 'Cum', 'Nos.', 'Rmt'],
        message: '{VALUE} is not a supported activity unit',
      },
    },
    side: {
      type: String,
      required: [true, 'Carriageway side is required'],
      enum: {
        values: ['LHS', 'RHS'],
        message: 'Side must be either LHS or RHS',
      },
      index: true,
    },
    lane: {
      type: String,
      required: [true, 'Lane is required'],
      enum: {
        values: ['F/L', 'S/L', 'F/L & S/L'],
        message: '{VALUE} is not a valid lane code. Use F/L, S/L, or F/L & S/L',
      },
    },
    fromChainageM: {
      type: Number,
      required: [true, 'From Chainage (metres) is required'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'From Chainage must be an integer metre value',
        },
        {
          validator: (v: number) => v >= CORRIDOR_MIN_CHAINAGE_M && v <= CORRIDOR_MAX_CHAINAGE_M,
          message: `From Chainage ({VALUE}m) must be within verified corridor (${CORRIDOR_MIN_CHAINAGE_M}m to ${CORRIDOR_MAX_CHAINAGE_M}m)`,
        },
      ],
    },
    toChainageM: {
      type: Number,
      required: [true, 'To Chainage (metres) is required'],
      validate: [
        {
          validator: Number.isInteger,
          message: 'To Chainage must be an integer metre value',
        },
        {
          validator: (v: number) => v >= CORRIDOR_MIN_CHAINAGE_M && v <= CORRIDOR_MAX_CHAINAGE_M,
          message: `To Chainage ({VALUE}m) must be within verified corridor (${CORRIDOR_MIN_CHAINAGE_M}m to ${CORRIDOR_MAX_CHAINAGE_M}m)`,
        },
        {
          validator: function (this: IDailyWorkEntry, v: number) {
            return v > this.fromChainageM;
          },
          message: 'To Chainage ({VALUE}m) must be strictly greater than From Chainage',
        },
      ],
    },
    lengthM: {
      type: Number,
      default: function (this: IDailyWorkEntry) {
        if (typeof this.fromChainageM === 'number' && typeof this.toChainageM === 'number') {
          return Math.max(0, this.toChainageM - this.fromChainageM);
        }
        return 0;
      },
      min: [1, 'Work length must be at least 1 metre'],
    },
    widthM: {
      type: Number,
      default: null,
      validate: {
        validator: function (this: IDailyWorkEntry, v: number | null | undefined) {
          // Road Studs (Nos.) do not require width
          if (this.unit === 'Nos.') return true;
          return typeof v === 'number' && v > 0;
        },
        message: 'Width must be greater than zero for area and volumetric activities',
      },
    },
    depthMm: {
      type: Number,
      default: null,
      validate: {
        validator: function (this: IDailyWorkEntry, v: number | null | undefined) {
          const depthRequiredActivities = ['milling', 'dbm', 'bc'];
          const isDepthRequired = depthRequiredActivities.includes(
            String(this.activityName || '').toLowerCase()
          );
          if (isDepthRequired) {
            return typeof v === 'number' && v > 0;
          }
          return true;
        },
        message: 'Depth (mm) is required and must be greater than 0 for Milling, DBM, and BC',
      },
    },
    achievedToday: {
      type: Number,
      required: [true, 'Achieved Today quantity is mandatory'],
      validate: [
        {
          validator: (v: number) => typeof v === 'number' && v >= 0,
          message: 'Achieved Today quantity cannot be negative',
        },
        {
          validator: function (this: IDailyWorkEntry, v: number) {
            // Road Studs must be a whole-number count
            if (this.unit === 'Nos.') {
              return Number.isInteger(v);
            }
            return true;
          },
          message: 'Road Studs achievement must be a whole-number count (integer)',
        },
      ],
    },
    calculatedQty: {
      type: Number,
      default: null,
    },
    varianceQty: {
      type: Number,
      default: null,
    },
    remarks: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Remarks cannot exceed 500 characters'],
    },
    hasGps: {
      type: Boolean,
      default: false,
    },
    gpsCoordinates: {
      type: GpsCoordinatesSchema,
      default: null,
    },
    editCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastEditedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastEditedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    deletionReason: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'daily_work_entries',
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual Formatted Chainage Getters
DailyWorkEntrySchema.virtual('fromChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.fromChainageM === 'number' ? formatChainageM(this.fromChainageM) : '';
});

DailyWorkEntrySchema.virtual('toChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.toChainageM === 'number' ? formatChainageM(this.toChainageM) : '';
});

// Method to calculate lengthM, calculatedQty, and varianceQty
DailyWorkEntrySchema.methods.recalculateMetrics = function (this: IDailyWorkEntry) {
  // 1. Calculate Length strictly from Chainages
  if (typeof this.fromChainageM === 'number' && typeof this.toChainageM === 'number') {
    this.lengthM = Math.max(0, this.toChainageM - this.fromChainageM);
  }

  // 2. Compute Reference Metric calculatedQty (Never overwrites achievedToday)
  const act = String(this.activityName || '').toLowerCase();
  const width = this.widthM || 0;
  const depthMm = this.depthMm || 0;
  const length = this.lengthM || 0;

  if (this.unit === 'Nos.') {
    // Road studs: count cannot be derived geometrically
    this.calculatedQty = null;
  } else if (act === 'milling') {
    // Milling: Area in Sqm = length * width. Depth is captured for QA, but does NOT alter Sqm!
    this.calculatedQty = Math.round(length * width * 100) / 100;
  } else if (this.unit === 'Cum' || act === 'dbm' || act === 'bc') {
    // Volumetric items: Volume in Cum = length * width * (depthMm / 1000)
    const depthM = depthMm / 1000;
    this.calculatedQty = Math.round(length * width * depthM * 1000) / 1000;
  } else {
    // Standard area items (Tack Coat, Road Marking, Earthen Shoulder) in Sqm
    this.calculatedQty = Math.round(length * width * 100) / 100;
  }

  // 3. Compute Variance reference metric (achievedToday - calculatedQty)
  if (typeof this.achievedToday === 'number' && typeof this.calculatedQty === 'number') {
    this.varianceQty = Math.round((this.achievedToday - this.calculatedQty) * 1000) / 1000;
  } else {
    this.varianceQty = null;
  }
};

// Pre-validate hook
DailyWorkEntrySchema.pre('validate', function () {
  (this as any).recalculateMetrics();
});

// Pre-save hook
DailyWorkEntrySchema.pre('save', function () {
  (this as any).recalculateMetrics();
});

/**
 * Helper static to return all conflicting physical lanes for a given lane selection
 */
DailyWorkEntrySchema.statics.getConflictingLanes = function (lane: string): string[] {
  switch (lane) {
    case 'F/L':
      return ['F/L', 'F/L & S/L'];
    case 'S/L':
      return ['S/L', 'F/L & S/L'];
    case 'F/L & S/L':
      return ['F/L', 'S/L', 'F/L & S/L'];
    default:
      return [lane];
  }
};

/**
 * Static query method to detect existing work entries that overlap in chainage
 * on the same Date, Side, Activity, and physical lane set.
 * Excludes the current entry ID when editing.
 */
DailyWorkEntrySchema.statics.findOverlapConflict = async function (params: {
  workDate: string;
  side: 'LHS' | 'RHS';
  lane: 'F/L' | 'S/L' | 'F/L & S/L';
  activityName: string;
  fromChainageM: number;
  toChainageM: number;
  excludeId?: mongoose.Types.ObjectId | string;
}): Promise<DailyWorkEntryDocument | null> {
  const conflictingLanes = (this as DailyWorkEntryModel).getConflictingLanes(params.lane);

  const query: Record<string, any> = {
    workDate: params.workDate,
    side: params.side,
    activityName: params.activityName,
    lane: { $in: conflictingLanes },
    fromChainageM: { $lt: params.toChainageM },
    toChainageM: { $gt: params.fromChainageM },
    isDeleted: { $ne: true },
  };

  if (params.excludeId) {
    query._id = { $ne: params.excludeId };
  }

  return (this as Model<IDailyWorkEntry>).findOne(query).exec() as Promise<DailyWorkEntryDocument | null>;
};

// Compound Indexes for fast analytics, timeline scrubbing, and GIS map lookups
DailyWorkEntrySchema.index({ workDate: -1, activityName: 1 });
DailyWorkEntrySchema.index({ projectId: 1, workDate: -1 });
DailyWorkEntrySchema.index({ teamLeadId: 1, workDate: -1 });
DailyWorkEntrySchema.index({ side: 1, fromChainageM: 1, toChainageM: 1 });
DailyWorkEntrySchema.index({ workDate: 1, side: 1, lane: 1, activityName: 1 });

export const DailyWorkEntry = (mongoose.models.DailyWorkEntry ||
  mongoose.model<IDailyWorkEntry, DailyWorkEntryModel>(
    'DailyWorkEntry',
    DailyWorkEntrySchema
  )) as DailyWorkEntryModel;
