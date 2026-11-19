import mongoose, { Schema, Document, Model } from 'mongoose';

// Verified Highway Limits
export const CORRIDOR_MIN_CHAINAGE_M = 130560; // Ch. 130+560
export const CORRIDOR_MAX_CHAINAGE_M = 206220; // Ch. 206+220
export const CORRIDOR_TOTAL_LENGTH_M = 75660;  // 75,660 metres

export interface IGpsCoordinates {
  latitude: number;
  longitude: number;
}

export type WorkEntryStatus = 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'PENDING';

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
  
  // Canonical fields for backward compatibility & queries
  fromChainageM: number;
  toChainageM: number;
  lengthM: number;
  widthM?: number | null;
  depthMm?: number | null;
  depthM?: number | null;
  achievedToday: number;
  entryStage?: 'BEFORE' | 'COMPLETED';
  status: WorkEntryStatus;

  // 1. Morning Planned Work
  plannedFromChainageM: number;
  plannedToChainageM: number;
  plannedLengthM: number;
  plannedWidthM?: number | null;
  plannedDepthMm?: number | null;
  plannedDepthM?: number | null;
  plannedQty: number;
  plannedRemarks?: string;
  plannedSubmittedAt?: Date;

  // 2. Evening Actual Work Execution
  actualFromChainageM?: number | null;
  actualToChainageM?: number | null;
  actualLengthM?: number | null;
  actualWidthM?: number | null;
  actualDepthMm?: number | null;
  actualDepthM?: number | null;
  actualAchievedQty?: number | null;
  actualRemarks?: string;
  actualSubmittedAt?: Date | null;

  // 3. Computed Progress Metrics
  pendingQty?: number | null;
  achievementPercent?: number | null;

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
  plannedFromChainageText?: string;
  plannedToChainageText?: string;
  actualFromChainageText?: string;
  actualToChainageText?: string;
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
          if (this.entryStage === 'BEFORE' && (v === null || v === undefined)) return true;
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
          if (this.entryStage === 'BEFORE' && (v === null || v === undefined)) return true;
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
    depthM: {
      type: Number,
      default: null,
    },
    achievedToday: {
      type: Number,
      default: 0,
      validate: [
        {
          validator: function (this: IDailyWorkEntry, v: number) {
            if (this.entryStage === 'BEFORE' && (v === null || v === undefined || v === 0)) return true;
            return typeof v === 'number' && v >= 0;
          },
          message: 'Achieved Today quantity cannot be negative',
        },
        {
          validator: function (this: IDailyWorkEntry, v: number) {
            if (this.entryStage === 'BEFORE') return true;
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
    entryStage: {
      type: String,
      enum: {
        values: ['BEFORE', 'COMPLETED'],
        message: '{VALUE} is not a valid entry stage. Must be BEFORE or COMPLETED',
      },
      default: 'BEFORE',
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ['PLANNED', 'PARTIALLY_COMPLETED', 'COMPLETED', 'PENDING'],
        message: '{VALUE} is not a valid work entry status',
      },
      default: 'PLANNED',
      index: true,
    },

    // 1. Morning Planned Work Fields
    plannedFromChainageM: {
      type: Number,
      default: function (this: IDailyWorkEntry) {
        return this.fromChainageM;
      },
    },
    plannedToChainageM: {
      type: Number,
      default: function (this: IDailyWorkEntry) {
        return this.toChainageM;
      },
    },
    plannedLengthM: {
      type: Number,
      default: function (this: IDailyWorkEntry) {
        return this.lengthM || Math.max(0, (this.toChainageM || 0) - (this.fromChainageM || 0));
      },
    },
    plannedWidthM: {
      type: Number,
      default: null,
    },
    plannedDepthMm: {
      type: Number,
      default: null,
    },
    plannedDepthM: {
      type: Number,
      default: null,
    },
    plannedQty: {
      type: Number,
      default: 0,
      min: [0, 'Planned quantity cannot be negative'],
    },
    plannedRemarks: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Planned remarks cannot exceed 500 characters'],
    },
    plannedSubmittedAt: {
      type: Date,
      default: Date.now,
    },

    // 2. Evening Actual Work Execution Fields
    actualFromChainageM: {
      type: Number,
      default: null,
    },
    actualToChainageM: {
      type: Number,
      default: null,
    },
    actualLengthM: {
      type: Number,
      default: null,
    },
    actualWidthM: {
      type: Number,
      default: null,
    },
    actualDepthMm: {
      type: Number,
      default: null,
    },
    actualDepthM: {
      type: Number,
      default: null,
    },
    actualAchievedQty: {
      type: Number,
      default: 0,
      min: [0, 'Actual achieved quantity cannot be negative'],
    },
    actualRemarks: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Actual remarks cannot exceed 500 characters'],
    },
    actualSubmittedAt: {
      type: Date,
      default: null,
    },

    // 3. Computed Progress Metrics
    pendingQty: {
      type: Number,
      default: null,
    },
    achievementPercent: {
      type: Number,
      default: null,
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

DailyWorkEntrySchema.virtual('plannedFromChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.plannedFromChainageM === 'number' ? formatChainageM(this.plannedFromChainageM) : '';
});

DailyWorkEntrySchema.virtual('plannedToChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.plannedToChainageM === 'number' ? formatChainageM(this.plannedToChainageM) : '';
});

DailyWorkEntrySchema.virtual('actualFromChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.actualFromChainageM === 'number' ? formatChainageM(this.actualFromChainageM) : '';
});

DailyWorkEntrySchema.virtual('actualToChainageText').get(function (this: IDailyWorkEntry) {
  return typeof this.actualToChainageM === 'number' ? formatChainageM(this.actualToChainageM) : '';
});

// Method to calculate lengthM, calculatedQty, varianceQty, and planned/actual lifecycle synchronization
DailyWorkEntrySchema.methods.recalculateMetrics = function (this: IDailyWorkEntry) {
  // 1. Calculate Planned Length
  if (typeof this.plannedFromChainageM === 'number' && typeof this.plannedToChainageM === 'number') {
    this.plannedLengthM = Math.max(0, this.plannedToChainageM - this.plannedFromChainageM);
  }

  // 2. Synchronize Canonical Chainages & Dimensions
  if (typeof this.actualFromChainageM === 'number' && typeof this.actualToChainageM === 'number' && this.actualToChainageM > this.actualFromChainageM) {
    this.actualLengthM = this.actualToChainageM - this.actualFromChainageM;
    this.fromChainageM = this.actualFromChainageM;
    this.toChainageM = this.actualToChainageM;
    this.lengthM = this.actualLengthM;
  } else if (typeof this.plannedFromChainageM === 'number' && typeof this.plannedToChainageM === 'number') {
    this.fromChainageM = this.plannedFromChainageM;
    this.toChainageM = this.plannedToChainageM;
    this.lengthM = this.plannedLengthM || Math.max(0, this.toChainageM - this.fromChainageM);
  } else if (typeof this.fromChainageM === 'number' && typeof this.toChainageM === 'number') {
    this.lengthM = Math.max(0, this.toChainageM - this.fromChainageM);
    if (!this.plannedFromChainageM) this.plannedFromChainageM = this.fromChainageM;
    if (!this.plannedToChainageM) this.plannedToChainageM = this.toChainageM;
    if (!this.plannedLengthM) this.plannedLengthM = this.lengthM;
  }

  // 3. Synchronize Width and Depth from Actual (if entered) or Planned with unit normalizer (mm <-> m)
  if (typeof this.actualWidthM === 'number' && this.actualWidthM > 0) {
    this.widthM = this.actualWidthM;
  } else if (typeof this.plannedWidthM === 'number' && this.plannedWidthM > 0 && !this.widthM) {
    this.widthM = this.plannedWidthM;
  }

  // Normalize Planned Depth (m <-> mm)
  if (typeof this.plannedDepthM === 'number' && this.plannedDepthM > 0) {
    if (this.plannedDepthM > 1) {
      // Provided in millimetres by mistake
      this.plannedDepthMm = Math.round(this.plannedDepthM);
      this.plannedDepthM = Math.round((this.plannedDepthM / 1000) * 1000) / 1000;
    } else {
      this.plannedDepthMm = Math.round(this.plannedDepthM * 1000);
    }
  } else if (typeof this.plannedDepthMm === 'number' && this.plannedDepthMm > 0) {
    if (this.plannedDepthMm <= 1) {
      // Provided in metres by mistake
      this.plannedDepthM = this.plannedDepthMm;
      this.plannedDepthMm = Math.round(this.plannedDepthMm * 1000);
    } else {
      this.plannedDepthM = Math.round((this.plannedDepthMm / 1000) * 1000) / 1000;
    }
  }

  // Normalize Actual Depth (m <-> mm)
  if (typeof this.actualDepthM === 'number' && this.actualDepthM > 0) {
    if (this.actualDepthM > 1) {
      this.actualDepthMm = Math.round(this.actualDepthM);
      this.actualDepthM = Math.round((this.actualDepthM / 1000) * 1000) / 1000;
    } else {
      this.actualDepthMm = Math.round(this.actualDepthM * 1000);
    }
  } else if (typeof this.actualDepthMm === 'number' && this.actualDepthMm > 0) {
    if (this.actualDepthMm <= 1) {
      this.actualDepthM = this.actualDepthMm;
      this.actualDepthMm = Math.round(this.actualDepthMm * 1000);
    } else {
      this.actualDepthM = Math.round((this.actualDepthMm / 1000) * 1000) / 1000;
    }
  }

  // Synchronize Canonical depthMm & depthM
  if (typeof this.actualDepthMm === 'number' && this.actualDepthMm > 0) {
    this.depthMm = this.actualDepthMm;
    this.depthM = this.actualDepthM || (this.actualDepthMm / 1000);
  } else if (typeof this.plannedDepthMm === 'number' && this.plannedDepthMm > 0 && !this.depthMm) {
    this.depthMm = this.plannedDepthMm;
    this.depthM = this.plannedDepthM || (this.plannedDepthMm / 1000);
  } else if (typeof this.depthMm === 'number' && this.depthMm > 0) {
    this.depthM = Math.round((this.depthMm / 1000) * 1000) / 1000;
  } else if (typeof this.depthM === 'number' && this.depthM > 0) {
    this.depthMm = Math.round(this.depthM * 1000);
  }

  // 4. Compute Reference Metric calculatedQty for Planned Dimensions
  const act = String(this.activityName || '').toLowerCase();
  const width = this.widthM || this.plannedWidthM || 0;
  const depthM = this.depthM || this.plannedDepthM || (this.depthMm ? this.depthMm / 1000 : 0) || (this.plannedDepthMm ? this.plannedDepthMm / 1000 : 0);
  const length = this.lengthM || this.plannedLengthM || 0;

  if (this.unit === 'Nos.') {
    this.calculatedQty = null;
  } else if (act === 'milling') {
    this.calculatedQty = width > 0 ? Math.round(length * width * 100) / 100 : null;
  } else if (this.unit === 'Cum' || act === 'dbm' || act === 'bc') {
    this.calculatedQty = width > 0 && depthM > 0 ? Math.round(length * width * depthM * 1000) / 1000 : null;
  } else {
    this.calculatedQty = width > 0 ? Math.round(length * width * 100) / 100 : null;
  }

  // 5. If plannedQty is not explicitly set, derive it from calculatedQty or fallback
  if (typeof this.plannedQty !== 'number' || this.plannedQty === 0) {
    if (typeof this.calculatedQty === 'number' && this.calculatedQty > 0) {
      this.plannedQty = this.calculatedQty;
    } else if (typeof this.achievedToday === 'number' && this.achievedToday > 0) {
      this.plannedQty = this.achievedToday;
    }
  }

  // 6. Lifecycle Status & Execution Progress Synchronization
  const hasActual =
    this.actualSubmittedAt !== null ||
    this.entryStage === 'COMPLETED' ||
    (typeof this.actualAchievedQty === 'number' && this.actualAchievedQty > 0) ||
    (typeof this.achievedToday === 'number' && this.achievedToday > 0) ||
    (this.status === 'COMPLETED' || this.status === 'PARTIALLY_COMPLETED');

  if (hasActual) {
    const actual = (typeof this.actualAchievedQty === 'number' && this.actualAchievedQty > 0)
      ? this.actualAchievedQty
      : (typeof this.achievedToday === 'number' && this.achievedToday > 0)
      ? this.achievedToday
      : (typeof this.actualAchievedQty === 'number' ? this.actualAchievedQty : this.achievedToday || 0);

    this.achievedToday = actual;
    this.actualAchievedQty = actual;

    const planned = typeof this.plannedQty === 'number' && this.plannedQty > 0 ? this.plannedQty : actual;
    this.plannedQty = planned;

    this.pendingQty = Math.max(0, Math.round((planned - actual) * 100) / 100);
    this.achievementPercent = planned > 0 ? Math.min(100, Math.round((actual / planned) * 10000) / 100) : (actual > 0 ? 100 : 0);

    if (actual >= planned && planned > 0) {
      this.status = 'COMPLETED';
    } else if (actual > 0) {
      this.status = 'PARTIALLY_COMPLETED';
    } else {
      this.status = 'PENDING';
    }
    this.entryStage = 'COMPLETED';

    // Variance reference metric (achievedToday - calculatedQty)
    if (typeof this.achievedToday === 'number' && typeof this.calculatedQty === 'number') {
      this.varianceQty = Math.round((this.achievedToday - this.calculatedQty) * 1000) / 1000;
    } else {
      this.varianceQty = null;
    }
  } else {
    // Morning Planned Work Stage
    this.status = 'PLANNED';
    this.entryStage = 'BEFORE';
    this.achievedToday = 0;
    this.actualAchievedQty = 0;
    this.pendingQty = this.plannedQty || this.calculatedQty || 0;
    this.achievementPercent = 0;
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
