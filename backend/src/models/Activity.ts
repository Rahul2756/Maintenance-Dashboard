import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IActivity {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  unit: 'Sqm' | 'Cum' | 'Nos.' | 'Rmt';
  requiresDepth: boolean;
  allowedDepthsMm: number[];
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ActivityDocument = Document<unknown, object, IActivity> & IActivity;

const ActivitySchema = new Schema<IActivity>(
  {
    name: {
      type: String,
      required: [true, 'Activity name is required'],
      unique: true,
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Activity code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    unit: {
      type: String,
      required: [true, 'Unit of measurement is required'],
      enum: {
        values: ['Sqm', 'Cum', 'Nos.', 'Rmt'],
        message: '{VALUE} is not a supported activity unit',
      },
    },
    requiresDepth: {
      type: Boolean,
      required: true,
      default: false,
    },
    allowedDepthsMm: {
      type: [Number],
      default: [],
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'activities',
  }
);

// Index for active activities sorted by display order
ActivitySchema.index({ isActive: 1, displayOrder: 1 });

export const Activity: Model<IActivity> =
  mongoose.models.Activity || mongoose.model<IActivity>('Activity', ActivitySchema);
