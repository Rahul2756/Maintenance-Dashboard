import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IWorkEntryAuditLog {
  _id: mongoose.Types.ObjectId;
  workEntryId: mongoose.Types.ObjectId;
  editedById: mongoose.Types.ObjectId;
  editorName: string;
  editorRole: 'admin' | 'team_lead';
  editedAt: Date;
  changedFields: string[];
  previousValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
  editReason: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
}

export type WorkEntryAuditLogDocument = Document<unknown, object, IWorkEntryAuditLog> &
  IWorkEntryAuditLog;

const WorkEntryAuditLogSchema = new Schema<IWorkEntryAuditLog>(
  {
    workEntryId: {
      type: Schema.Types.ObjectId,
      ref: 'DailyWorkEntry',
      required: [true, 'Work Entry reference ID is required'],
      index: true,
    },
    editedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Editor User ID is required'],
      index: true,
    },
    editorName: {
      type: String,
      required: [true, 'Editor name is required'],
      trim: true,
    },
    editorRole: {
      type: String,
      required: [true, 'Editor role is required'],
      enum: {
        values: ['admin', 'team_lead'],
        message: '{VALUE} is not a valid role',
      },
    },
    editedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    changedFields: {
      type: [String],
      required: [true, 'List of changed fields is required'],
      validate: {
        validator: (v: string[]) => Array.isArray(v) && v.length > 0,
        message: 'Audit log must specify at least one modified field',
      },
    },
    previousValues: {
      type: Schema.Types.Mixed,
      required: [true, 'Previous field values snapshot is required'],
    },
    newValues: {
      type: Schema.Types.Mixed,
      required: [true, 'New field values snapshot is required'],
    },
    editReason: {
      type: String,
      required: [true, 'Edit reason is mandatory'],
      trim: true,
      minlength: [5, 'Edit reason must contain at least 5 characters explaining the modification'],
      maxlength: [500, 'Edit reason cannot exceed 500 characters'],
    },
    ipAddress: {
      type: String,
      default: null,
      trim: true,
    },
    userAgent: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'work_entry_audit_logs',
  }
);

// Indexes for rapid audit trail lookups
WorkEntryAuditLogSchema.index({ workEntryId: 1, editedAt: -1 });
WorkEntryAuditLogSchema.index({ editedById: 1, editedAt: -1 });

export const WorkEntryAuditLog: Model<IWorkEntryAuditLog> =
  mongoose.models.WorkEntryAuditLog ||
  mongoose.model<IWorkEntryAuditLog>('WorkEntryAuditLog', WorkEntryAuditLogSchema);
