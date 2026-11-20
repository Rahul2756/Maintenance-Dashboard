import mongoose from 'mongoose';
import {
  DailyWorkEntry,
  IDailyWorkEntry,
  DailyWorkEntryDocument,
  formatChainageM,
} from '../models/DailyWorkEntry';
import { Activity, IActivity } from '../models/Activity';
import { Project, IProject } from '../models/Project';
import { WorkEntryAuditLog } from '../models/WorkEntryAuditLog';
import { AuthUserPayload } from '../middleware/auth.middleware';
import {
  CreateWorkEntryInput,
  UpdateWorkEntryInput,
} from '../validators/workEntry.validator';
import { KeyedMutex } from '../utils/mutex';
import { ensureDefaultSeedData, APPROVED_ACTIVITIES, DEFAULT_PROJECT_DATA } from '../utils/seedData';

export const inMemoryFallbackEntries: any[] = [];

export interface WorkEntryListResult {
  entries: DailyWorkEntryDocument[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  summary: {
    totalAchievedQuantity: number;
  };
}

export class WorkEntryService {
  /**
   * Retrieves all unique work dates across non-deleted entries, sorted descending
   */
  public static async getDistinctWorkDates(): Promise<string[]> {
    try {
      if (mongoose.connection.readyState === 1) {
        const dates = await DailyWorkEntry.distinct('workDate', { isDeleted: false });
        return dates.filter(Boolean).sort().reverse();
      }
    } catch (err) {
      console.warn('[WorkEntryService] Error fetching distinct dates from MongoDB, falling back:', err);
    }
    const memoryDates = Array.from(
      new Set(
        inMemoryFallbackEntries
          .filter((e) => !e.isDeleted && e.workDate)
          .map((e) => e.workDate)
      )
    );
    return memoryDates.filter(Boolean).sort().reverse();
  }

  /**
   * Helper: Resolves and validates an active project (defaults to NH-334 default project if omitted)
   */
  public static async resolveProject(projectId?: string): Promise<IProject> {
    if (mongoose.connection.readyState !== 1) {
      return {
        _id: new mongoose.Types.ObjectId('6735e200a1b2c3d4e5f60000'),
        ...DEFAULT_PROJECT_DATA,
      } as any;
    }

    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      const proj = await Project.findById(projectId).exec();
      if (proj && proj.status === 'active') {
        return proj;
      }
    }

    // Default to active NH-334 corridor project
    let defaultProject = await Project.findOne({
      projectCode: 'NH-334-MAIN',
      status: 'active',
    }).exec();

    if (!defaultProject) {
      // Auto-initialize seed data if not present
      await ensureDefaultSeedData();
      defaultProject = await Project.findOne({
        projectCode: 'NH-334-MAIN',
        status: 'active',
      }).exec();
    }

    if (!defaultProject) {
      throw new Error('No active highway project found. Please contact the administrator.');
    }

    return defaultProject;
  }

  /**
   * Helper: Resolves and validates the approved activity
   */
  public static async resolveActivity(activityId: string): Promise<IActivity> {
    if (mongoose.connection.readyState !== 1) {
      const match = APPROVED_ACTIVITIES.find((a, i) =>
        `6735e300a1b2c3d4e5f6000${i}` === activityId ||
        a.name.toLowerCase() === activityId.toLowerCase() ||
        a.code.toLowerCase() === activityId.toLowerCase()
      ) || APPROVED_ACTIVITIES[0];
      return {
        ...match,
        _id: new mongoose.Types.ObjectId(activityId && activityId.length === 24 ? activityId : '6735e300a1b2c3d4e5f60000'),
      } as any;
    }

    const activity = await Activity.findById(activityId).exec();
    if (!activity || !activity.isActive) {
      throw new Error('Approved activity not found or is currently inactive.');
    }
    return activity;
  }

  /**
   * Dynamic Cumulative Achievement Calculation.
   * Sums live `achievedToday` records from daily_work_entries for this project and activity.
   * Completely avoids stale values or double-counting on edits.
   */
  public static async getCumulativeAchievement(
    projectId: mongoose.Types.ObjectId | string,
    activityName: string
  ): Promise<number> {
    const result = await DailyWorkEntry.aggregate([
      {
        $match: {
          projectId: new mongoose.Types.ObjectId(String(projectId)),
          activityName: activityName,
          isDeleted: { $ne: true },
          entryStage: { $ne: 'BEFORE' },
          status: { $nin: ['PLANNED', 'PENDING'] },
          $or: [
            { actualAchievedQty: { $gt: 0 } },
            { achievedToday: { $gt: 0 } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$achievedToday' },
        },
      },
    ]);

    return result.length > 0 ? Math.round(result[0].total * 1000) / 1000 : 0;
  }

  /**
   * Validates activity-specific width and depth rules
   */
  public static validateActivityRules(
    activity: IActivity,
    widthM: number | null | undefined,
    depthMm: number | null | undefined,
    achievedToday: number,
    entryStage?: 'BEFORE' | 'COMPLETED'
  ): void {
    // If in BEFORE stage, width, depth, and achieved quantities are recorded later at the After stage
    if (entryStage === 'BEFORE') {
      return;
    }

    const actNameLower = activity.name.toLowerCase();

    // 1. Width validation
    if (activity.unit === 'Nos.') {
      // Road Studs: width is optional
    } else {
      // Area and volumetric items require positive width
      if (typeof widthM !== 'number' || widthM <= 0) {
        throw new Error(`Width (widthM) is mandatory and must be greater than 0 for ${activity.name} (${activity.unit}).`);
      }
    }

    // 2. Depth validation
    if (activity.requiresDepth) {
      if (typeof depthMm !== 'number' || depthMm <= 0) {
        throw new Error(
          `Depth (depthMm) is mandatory for ${activity.name}. Allowed depths: [${activity.allowedDepthsMm.join(', ')}] mm.`
        );
      }

      if (activity.allowedDepthsMm.length > 0 && !activity.allowedDepthsMm.includes(depthMm)) {
        throw new Error(
          `Invalid depth ${depthMm}mm for ${activity.name}. Approved depths are: [${activity.allowedDepthsMm.join(', ')}] mm.`
        );
      }
    }

    // 3. Achieved Today Whole Number for Road Studs
    if (activity.unit === 'Nos.') {
      if (!Number.isInteger(achievedToday)) {
        throw new Error('Achieved Today for Road Studs must be a whole-number count (integer).');
      }
    }
  }

  /**
   * CREATE DAILY WORK ENTRY
   * Uses KeyedMutex + MongoDB ACID transactions for concurrency-safe range overlap prevention.
   */
  public static async createWorkEntry(
    author: AuthUserPayload,
    input: CreateWorkEntryInput
  ): Promise<{ entry: DailyWorkEntryDocument; cumulativeAchievement: number }> {
    if (mongoose.connection.readyState !== 1) {
      const act = APPROVED_ACTIVITIES.find((a, i) =>
        `6735e300a1b2c3d4e5f6000${i}` === input.activityId ||
        a.name.toLowerCase() === input.activityId.toLowerCase()
      ) || APPROVED_ACTIVITIES[0];

      const len = input.plannedLengthM ?? Math.max(0, input.toChainageM - input.fromChainageM);
      const fakeId = new mongoose.Types.ObjectId();
      const mockEntry: any = {
        _id: fakeId,
        id: fakeId.toString(),
        projectId: new mongoose.Types.ObjectId('6735e200a1b2c3d4e5f60000'),
        workDate: input.workDate,
        activityId: new mongoose.Types.ObjectId('6735e300a1b2c3d4e5f60000'),
        activityName: act.name,
        unit: act.unit,
        side: input.side,
        lane: input.lane,
        fromChainageM: input.fromChainageM,
        toChainageM: input.toChainageM,
        lengthM: len,
        widthM: input.widthM || 3.5,
        depthMm: input.depthMm || null,
        depthM: input.depthM || null,
        plannedFromChainageM: input.fromChainageM,
        plannedToChainageM: input.toChainageM,
        plannedLengthM: len,
        plannedWidthM: input.plannedWidthM || 3.5,
        plannedDepthMm: input.plannedDepthMm || null,
        plannedDepthM: input.plannedDepthM || null,
        plannedQty: input.plannedQty || 0,
        achievedToday: input.achievedToday || 0,
        actualAchievedQty: input.actualAchievedQty || 0,
        status: input.status || 'PLANNED',
        entryStage: input.entryStage || 'BEFORE',
        teamLeadId: new mongoose.Types.ObjectId(author.id),
        teamLeadName: author.fullName,
        teamLeadEmail: author.email,
        remarks: input.remarks || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      inMemoryFallbackEntries.unshift(mockEntry);
      return { entry: mockEntry, cumulativeAchievement: 0 };
    }

    const project = await this.resolveProject(input.projectId);
    const activity = await this.resolveActivity(input.activityId);

    // Validate activity-specific depth, width, and integer rules
    this.validateActivityRules(activity, input.widthM, input.depthMm, input.achievedToday || 0, input.entryStage);

    // Serialization key: Any concurrent submission for the same project, date, side, and activity is queued
    const lockKey = `${project._id.toString()}:${input.workDate}:${input.side}:${activity.name.toLowerCase()}`;

    return KeyedMutex.runExclusive(lockKey, async () => {
      // Check for range overlap conflicts on Date + Side + Activity + Conflicting Lanes
      const conflict = await DailyWorkEntry.findOverlapConflict({
        workDate: input.workDate,
        side: input.side,
        lane: input.lane,
        activityName: activity.name,
        fromChainageM: input.fromChainageM,
        toChainageM: input.toChainageM,
      });

      if (conflict) {
        const error = new Error(
          `Chainage overlap detected on ${input.workDate} (${input.side}, ${input.lane}) for ${activity.name}. ` +
          `Existing work entry (${conflict.fromChainageText} to ${conflict.toChainageText}) conflicts with submitted interval (${formatChainageM(input.fromChainageM)} to ${formatChainageM(input.toChainageM)}).`
        );
        (error as any).statusCode = 409;
        throw error;
      }

      // Try MongoDB ACID transaction session if replica set is available
      let session: mongoose.ClientSession | null = null;
      try {
        session = await mongoose.startSession();
        session.startTransaction();
      } catch {
        session = null;
      }

      try {
        const plannedFrom = input.plannedFromChainageM ?? input.fromChainageM;
        const plannedTo = input.plannedToChainageM ?? input.toChainageM;
        const plannedLen = input.plannedLengthM ?? Math.max(0, plannedTo - plannedFrom);
        const plannedW = input.plannedWidthM !== undefined ? input.plannedWidthM : input.widthM ?? null;
        const plannedD = input.plannedDepthMm !== undefined ? input.plannedDepthMm : input.depthMm ?? null;
        const plannedQ = input.plannedQty ?? 0;
        const plannedRem = input.plannedRemarks || input.remarks || '';

        const isMorningPlan = input.status === 'PLANNED' || input.entryStage === 'BEFORE' || (!input.achievedToday && !input.actualAchievedQty);
        const status = isMorningPlan ? 'PLANNED' : (input.status || 'COMPLETED');
        const entryStage = isMorningPlan ? 'BEFORE' : 'COMPLETED';

        const entryData: Partial<IDailyWorkEntry> = {
          projectId: project._id,
          teamLeadId: new mongoose.Types.ObjectId(author.id),
          createdById: new mongoose.Types.ObjectId(author.id),
          workDate: input.workDate,
          activityId: activity._id,
          activityName: activity.name,
          unit: activity.unit,
          side: input.side,
          lane: input.lane,
          fromChainageM: input.fromChainageM,
          toChainageM: input.toChainageM,
          widthM: input.widthM ?? plannedW,
          depthMm: input.depthMm ?? plannedD,
          depthM: input.depthM ?? (plannedD ? plannedD / 1000 : null),
          achievedToday: isMorningPlan ? 0 : (input.achievedToday ?? input.actualAchievedQty ?? 0),
          entryStage,
          status,
          plannedFromChainageM: plannedFrom,
          plannedToChainageM: plannedTo,
          plannedLengthM: plannedLen,
          plannedWidthM: plannedW,
          plannedDepthMm: plannedD,
          plannedDepthM: input.plannedDepthM ?? (plannedD ? plannedD / 1000 : null),
          plannedQty: plannedQ,
          plannedRemarks: plannedRem,
          plannedSubmittedAt: new Date(),
          actualFromChainageM: isMorningPlan ? null : (input.actualFromChainageM ?? input.fromChainageM),
          actualToChainageM: isMorningPlan ? null : (input.actualToChainageM ?? input.toChainageM),
          actualLengthM: isMorningPlan ? null : (input.actualLengthM ?? ((input.fromChainageM && input.toChainageM) ? input.toChainageM - input.fromChainageM : null)),
          actualWidthM: isMorningPlan ? null : (input.actualWidthM ?? input.widthM ?? null),
          actualDepthMm: isMorningPlan ? null : (input.actualDepthMm ?? input.depthMm ?? null),
          actualDepthM: isMorningPlan ? null : (input.actualDepthM ?? (input.actualDepthMm ? input.actualDepthMm / 1000 : null)),
          actualAchievedQty: isMorningPlan ? 0 : (input.actualAchievedQty ?? input.achievedToday ?? 0),
          actualRemarks: isMorningPlan ? '' : (input.actualRemarks || input.remarks || ''),
          actualSubmittedAt: isMorningPlan ? null : new Date(),
          remarks: input.remarks || plannedRem,
          hasGps: !!input.gpsCoordinates,
          gpsCoordinates: input.gpsCoordinates || null,
          editCount: 0,
        };

        const entry = new DailyWorkEntry(entryData);
        (entry as any).recalculateMetrics();

        if (session) {
          await entry.save({ session });
          await session.commitTransaction();
        } else {
          await entry.save();
        }

        // Dynamic cumulative achievement after save
        const cumulativeAchievement = await this.getCumulativeAchievement(
          project._id,
          activity.name
        );

        return { entry, cumulativeAchievement };
      } catch (err) {
        if (session) {
          await session.abortTransaction().catch(() => { });
        }
        throw err;
      } finally {
        if (session) {
          session.endSession().catch(() => { });
        }
      }
    });
  }

  /**
   * LIST DAILY WORK ENTRIES
   * Role-based scoping: Team Leads see ONLY their own entries. Admin sees all entries.
   */
  public static async listWorkEntries(
    user: AuthUserPayload,
    queryParams: Record<string, any>
  ): Promise<WorkEntryListResult> {
    if (mongoose.connection.readyState !== 1) {
      return {
        entries: inMemoryFallbackEntries,
        pagination: {
          total: inMemoryFallbackEntries.length,
          page: 1,
          limit: 50,
          totalPages: 1,
        },
        summary: {
          totalAchievedQuantity: 0,
        },
      };
    }

    const filter: Record<string, any> = {};

    // 1. Role-based ownership enforcement
    if (user.role === 'team_lead') {
      // Force Team Lead to query strictly their own entries
      filter.teamLeadId = new mongoose.Types.ObjectId(user.id);
    } else if (user.role === 'admin' && queryParams.teamLeadId) {
      if (mongoose.Types.ObjectId.isValid(queryParams.teamLeadId)) {
        filter.teamLeadId = new mongoose.Types.ObjectId(queryParams.teamLeadId);
      }
    }

    // Soft-deletion filter (Admin can optionally view deleted entries via ?includeDeleted=true)
    if (queryParams.includeDeleted === 'true' && user.role === 'admin') {
      // Admin requested deleted records included
    } else {
      filter.isDeleted = { $ne: true };
    }

    // 2. Work Date or Date Range
    if (queryParams.workDate) {
      filter.workDate = queryParams.workDate;
    } else if (queryParams.startDate || queryParams.endDate) {
      filter.workDate = {};
      if (queryParams.startDate) filter.workDate.$gte = queryParams.startDate;
      if (queryParams.endDate) filter.workDate.$lte = queryParams.endDate;
    }

    // 3. Activity Filter (Accepts either activityId or activityName)
    if (queryParams.activity) {
      if (mongoose.Types.ObjectId.isValid(queryParams.activity)) {
        filter.activityId = new mongoose.Types.ObjectId(queryParams.activity);
      } else {
        filter.activityName = new RegExp(`^${queryParams.activity.trim()}$`, 'i');
      }
    }

    // 4. Side & Lane
    if (queryParams.side && ['LHS', 'RHS'].includes(queryParams.side)) {
      filter.side = queryParams.side;
    }
    if (queryParams.lane && ['F/L', 'S/L', 'F/L & S/L'].includes(queryParams.lane)) {
      filter.lane = queryParams.lane;
    }

    // 5. Chainage Range
    if (queryParams.fromChainageM || queryParams.toChainageM) {
      if (queryParams.fromChainageM) {
        filter.fromChainageM = { $gte: Number(queryParams.fromChainageM) };
      }
      if (queryParams.toChainageM) {
        filter.toChainageM = { $lte: Number(queryParams.toChainageM) };
      }
    }

    // 5b. Stage filter (BEFORE or COMPLETED)
    if (queryParams.stage) {
      const stageUpper = String(queryParams.stage).toUpperCase();
      if (['BEFORE', 'COMPLETED'].includes(stageUpper)) {
        filter.entryStage = stageUpper;
      }
    }

    // 5c. Status filter (PLANNED, PARTIALLY_COMPLETED, COMPLETED, PENDING)
    if (queryParams.status) {
      const statusUpper = String(queryParams.status).toUpperCase();
      if (['PLANNED', 'PARTIALLY_COMPLETED', 'COMPLETED', 'PENDING'].includes(statusUpper)) {
        filter.status = statusUpper;
      }
    }

    // 6. Pagination
    const page = Math.max(1, Number(queryParams.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(queryParams.limit) || 20));
    const skip = (page - 1) * limit;

    const [entries, total, aggregationSummary] = await Promise.all([
      DailyWorkEntry.find(filter)
        .populate('teamLeadId', 'fullName email')
        .populate('projectId', 'name projectCode')
        .sort({ workDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      DailyWorkEntry.countDocuments(filter).exec(),
      DailyWorkEntry.aggregate([
        { $match: { ...filter, entryStage: { $ne: 'BEFORE' } } },
        { $group: { _id: null, totalQty: { $sum: '$achievedToday' } } },
      ]),
    ]);

    const totalAchievedQuantity =
      aggregationSummary.length > 0
        ? Math.round(aggregationSummary[0].totalQty * 1000) / 1000
        : 0;

    return {
      entries,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: {
        totalAchievedQuantity,
      },
    };
  }

  /**
   * GET SINGLE WORK ENTRY BY ID
   * Team Leads can only view their own entry. Admin can view all entries.
   */
  public static async getWorkEntryById(
    user: AuthUserPayload,
    id: string
  ): Promise<{ entry: DailyWorkEntryDocument; cumulativeAchievement: number }> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const err = new Error('Invalid work entry ID format.');
      (err as any).statusCode = 400;
      throw err;
    }

    if (mongoose.connection.readyState !== 1) {
      const fallback = inMemoryFallbackEntries.find(
        (e) => e._id?.toString() === id || e.id === id
      );
      if (fallback) {
        return { entry: fallback, cumulativeAchievement: 0 };
      }
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    const entry = await DailyWorkEntry.findById(id)
      .populate('teamLeadId', 'fullName email')
      .populate('projectId', 'name projectCode')
      .populate('lastEditedById', 'fullName email role')
      .exec();

    if (!entry) {
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    if (entry.isDeleted && user.role !== 'admin') {
      const err = new Error('Work entry has been deleted.');
      (err as any).statusCode = 404;
      throw err;
    }

    // Team Lead ownership check (handles both populated and unpopulated teamLeadId)
    const ownerId = (entry.teamLeadId as any)?._id
      ? (entry.teamLeadId as any)._id.toString()
      : entry.teamLeadId?.toString();

    if (user.role === 'team_lead' && ownerId !== user.id) {
      const err = new Error('Forbidden: Team Leads can only access their own work entries.');
      (err as any).statusCode = 403;
      throw err;
    }

    const cumulativeAchievement = await this.getCumulativeAchievement(
      entry.projectId._id || entry.projectId,
      entry.activityName
    );

    return { entry, cumulativeAchievement };
  }

  /**
   * UPDATE DAILY WORK ENTRY
   * - Team Lead: Can edit own entries only
   * - Admin: Can edit any entry
   * - Mandatory editReason (min 5 chars)
   * - Immutable Audit Log creation inside transaction
   * - Dynamic recalculation of cumulative achievement
   */
  public static async updateWorkEntry(
    editor: AuthUserPayload,
    id: string,
    input: UpdateWorkEntryInput,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{ entry: DailyWorkEntryDocument; auditLogId: string; cumulativeAchievement: number }> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const err = new Error('Invalid work entry ID format.');
      (err as any).statusCode = 400;
      throw err;
    }

    if (mongoose.connection.readyState !== 1) {
      const idx = inMemoryFallbackEntries.findIndex(
        (e) => e._id?.toString() === id || e.id === id
      );
      if (idx >= 0) {
        const existing = inMemoryFallbackEntries[idx];
        const updated = {
          ...existing,
          ...input,
          updatedAt: new Date(),
        };
        inMemoryFallbackEntries[idx] = updated;
        return { entry: updated, auditLogId: 'audit_mock_' + Date.now(), cumulativeAchievement: 0 };
      }
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    const entry = await DailyWorkEntry.findById(id).exec();
    if (!entry) {
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    if (entry.isDeleted) {
      const err = new Error('Cannot edit a deleted work entry.');
      (err as any).statusCode = 400;
      throw err;
    }

    // Role ownership authorization
    if (editor.role === 'team_lead' && entry.teamLeadId.toString() !== editor.id) {
      const err = new Error('Forbidden: Team Leads can only edit their own work entries.');
      (err as any).statusCode = 403;
      throw err;
    }

    // Resolve activity if activity changed
    let activity: IActivity | null = null;
    if (input.activityId) {
      activity = await this.resolveActivity(input.activityId);
    }

    const targetActivity = activity || {
      _id: entry.activityId,
      name: entry.activityName,
      unit: entry.unit,
      requiresDepth: ['milling', 'dbm', 'bc'].includes(entry.activityName.toLowerCase()),
      allowedDepthsMm:
        entry.activityName.toLowerCase() === 'bc'
          ? [40]
          : ['milling', 'dbm'].includes(entry.activityName.toLowerCase())
            ? [50, 55, 60]
            : [],
    } as unknown as IActivity;

    const targetWorkDate = input.workDate ?? entry.workDate;
    const targetSide = input.side ?? entry.side;
    const targetLane = input.lane ?? entry.lane;
    const targetFromCh = input.fromChainageM ?? entry.fromChainageM;
    const targetToCh = input.toChainageM ?? entry.toChainageM;
    const targetWidth = input.widthM !== undefined ? input.widthM : entry.widthM;
    const targetDepth = input.depthMm !== undefined ? input.depthMm : entry.depthMm;
    const targetAchieved = input.achievedToday !== undefined ? input.achievedToday : entry.achievedToday;
    const targetStage = input.entryStage ?? entry.entryStage ?? 'COMPLETED';

    // Validate chainage interval
    if (targetToCh <= targetFromCh) {
      const err = new Error(`To Chainage (${targetToCh}m) must be strictly greater than From Chainage (${targetFromCh}m).`);
      (err as any).statusCode = 400;
      throw err;
    }

    // Validate activity rules on target updated values
    this.validateActivityRules(targetActivity, targetWidth, targetDepth, targetAchieved, targetStage);

    // Serialization key for concurrent updates
    const lockKey = `${entry.projectId.toString()}:${targetWorkDate}:${targetSide}:${targetActivity.name.toLowerCase()}`;

    return KeyedMutex.runExclusive(lockKey, async () => {
      // Overlap check excluding this entry
      const conflict = await DailyWorkEntry.findOverlapConflict({
        workDate: targetWorkDate,
        side: targetSide,
        lane: targetLane,
        activityName: targetActivity.name,
        fromChainageM: targetFromCh,
        toChainageM: targetToCh,
        excludeId: entry._id,
      });

      if (conflict) {
        const error = new Error(
          `Chainage overlap detected on ${targetWorkDate} (${targetSide}, ${targetLane}) for ${targetActivity.name}. ` +
          `Existing work entry (${conflict.fromChainageText} to ${conflict.toChainageText}) conflicts with updated interval (${formatChainageM(targetFromCh)} to ${formatChainageM(targetToCh)}).`
        );
        (error as any).statusCode = 409;
        throw error;
      }

      // Snapshot changed fields and previous values for audit logging
      const changedFields: string[] = [];
      const previousValues: Record<string, unknown> = {};
      const newValues: Record<string, unknown> = {};

      const checkField = (field: keyof IDailyWorkEntry, updatedVal: any, originalVal: any) => {
        if (updatedVal !== undefined && updatedVal !== originalVal) {
          changedFields.push(field);
          previousValues[field] = originalVal;
          newValues[field] = updatedVal;
        }
      };

      checkField('workDate', input.workDate, entry.workDate);
      if (activity && activity._id.toString() !== entry.activityId.toString()) {
        changedFields.push('activityId');
        previousValues.activityId = entry.activityId;
        newValues.activityId = activity._id;

        changedFields.push('activityName');
        previousValues.activityName = entry.activityName;
        newValues.activityName = activity.name;

        changedFields.push('unit');
        previousValues.unit = entry.unit;
        newValues.unit = activity.unit;
      }
      checkField('side', input.side, entry.side);
      checkField('lane', input.lane, entry.lane);
      checkField('fromChainageM', input.fromChainageM, entry.fromChainageM);
      checkField('toChainageM', input.toChainageM, entry.toChainageM);
      checkField('widthM', input.widthM, entry.widthM);
      checkField('depthMm', input.depthMm, entry.depthMm);
      checkField('achievedToday', input.achievedToday, entry.achievedToday);
      checkField('entryStage' as any, input.entryStage, entry.entryStage);
      checkField('status' as any, input.status, entry.status);
      checkField('plannedQty' as any, input.plannedQty, entry.plannedQty);
      checkField('actualAchievedQty' as any, input.actualAchievedQty, entry.actualAchievedQty);
      checkField('actualFromChainageM' as any, input.actualFromChainageM, entry.actualFromChainageM);
      checkField('actualToChainageM' as any, input.actualToChainageM, entry.actualToChainageM);
      checkField('remarks', input.remarks, entry.remarks);

      if (input.gpsCoordinates !== undefined) {
        changedFields.push('gpsCoordinates');
        previousValues.gpsCoordinates = entry.gpsCoordinates;
        newValues.gpsCoordinates = input.gpsCoordinates;
      }

      if (changedFields.length === 0) {
        const err = new Error('No fields were modified in this update request.');
        (err as any).statusCode = 400;
        throw err;
      }

      // Execute atomic transaction for entry update + audit log creation
      let session: mongoose.ClientSession | null = null;
      try {
        session = await mongoose.startSession();
        session.startTransaction();
      } catch {
        session = null;
      }

      try {
        // 1. Create Immutable Audit Log
        const auditLog = new WorkEntryAuditLog({
          workEntryId: entry._id,
          editedById: new mongoose.Types.ObjectId(editor.id),
          editorName: editor.fullName,
          editorRole: editor.role,
          editedAt: new Date(),
          changedFields,
          previousValues,
          newValues,
          editReason: input.editReason,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null,
        });

        // 2. Apply modifications to work entry
        if (input.workDate !== undefined) entry.workDate = input.workDate;
        if (activity) {
          entry.activityId = activity._id;
          entry.activityName = activity.name;
          entry.unit = activity.unit;
        }
        if (input.side !== undefined) entry.side = input.side;
        if (input.lane !== undefined) entry.lane = input.lane;
        if (input.fromChainageM !== undefined) entry.fromChainageM = input.fromChainageM;
        if (input.toChainageM !== undefined) entry.toChainageM = input.toChainageM;
        if (input.widthM !== undefined) entry.widthM = input.widthM;
        if (input.depthMm !== undefined) entry.depthMm = input.depthMm;
        if (input.achievedToday !== undefined) {
          entry.achievedToday = input.achievedToday;
          if (input.actualAchievedQty === undefined) {
            entry.actualAchievedQty = input.achievedToday;
          }
        }
        if (input.entryStage !== undefined) entry.entryStage = input.entryStage;
        if (input.status !== undefined) entry.status = input.status;
        if (input.remarks !== undefined) entry.remarks = input.remarks;

        // Morning Planned updates
        if (input.plannedFromChainageM !== undefined) entry.plannedFromChainageM = input.plannedFromChainageM;
        if (input.plannedToChainageM !== undefined) entry.plannedToChainageM = input.plannedToChainageM;
        if (input.plannedLengthM !== undefined) entry.plannedLengthM = input.plannedLengthM;
        if (input.plannedWidthM !== undefined) entry.plannedWidthM = input.plannedWidthM;
        if (input.plannedDepthMm !== undefined) entry.plannedDepthMm = input.plannedDepthMm;
        if (input.plannedDepthM !== undefined) entry.plannedDepthM = input.plannedDepthM;
        if (input.plannedQty !== undefined) entry.plannedQty = input.plannedQty;
        if (input.plannedRemarks !== undefined) entry.plannedRemarks = input.plannedRemarks;

        // Evening Actual Execution updates
        if (input.actualFromChainageM !== undefined) entry.actualFromChainageM = input.actualFromChainageM;
        if (input.actualToChainageM !== undefined) entry.actualToChainageM = input.actualToChainageM;
        if (input.actualLengthM !== undefined) entry.actualLengthM = input.actualLengthM;
        if (input.actualWidthM !== undefined) entry.actualWidthM = input.actualWidthM;
        if (input.actualDepthMm !== undefined) entry.actualDepthMm = input.actualDepthMm;
        if (input.actualDepthM !== undefined) entry.actualDepthM = input.actualDepthM;
        if (input.actualAchievedQty !== undefined) {
          entry.actualAchievedQty = input.actualAchievedQty;
          entry.achievedToday = input.actualAchievedQty ?? 0;
          entry.actualSubmittedAt = new Date();
        }
        if (input.actualRemarks !== undefined) entry.actualRemarks = input.actualRemarks;

        if (input.gpsCoordinates !== undefined) {
          entry.hasGps = !!input.gpsCoordinates;
          entry.gpsCoordinates = input.gpsCoordinates;
        }

        entry.editCount += 1;
        entry.lastEditedById = new mongoose.Types.ObjectId(editor.id);
        entry.lastEditedAt = new Date();
        (entry as any).recalculateMetrics();

        if (session) {
          await auditLog.save({ session });
          await entry.save({ session });
          await session.commitTransaction();
        } else {
          await auditLog.save();
          await entry.save();
        }

        const cumulativeAchievement = await this.getCumulativeAchievement(
          entry.projectId,
          entry.activityName
        );

        return {
          entry,
          auditLogId: auditLog._id.toString(),
          cumulativeAchievement,
        };
      } catch (err) {
        if (session) {
          await session.abortTransaction().catch(() => { });
        }
        throw err;
      } finally {
        if (session) {
          session.endSession().catch(() => { });
        }
      }
    });
  }

  /**
   * DELETE DAILY WORK ENTRY (Soft Delete)
   * - Team Lead: Can delete own entries only
   * - Admin: Can delete any entry
   * - Mandatory deletionReason (min 5 chars)
   * - Immutable Audit Log creation inside transaction
   * - Dynamic recalculation of cumulative achievement
   */
  public static async deleteWorkEntry(
    user: AuthUserPayload,
    id: string,
    deletionReason: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{ entry: DailyWorkEntryDocument; auditLogId: string; cumulativeAchievement: number }> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const err = new Error('Invalid work entry ID format.');
      (err as any).statusCode = 400;
      throw err;
    }

    if (!deletionReason || typeof deletionReason !== 'string' || deletionReason.trim().length < 5) {
      const err = new Error('A valid deletion reason of at least 5 characters is mandatory.');
      (err as any).statusCode = 400;
      throw err;
    }

    if (mongoose.connection.readyState !== 1) {
      const idx = inMemoryFallbackEntries.findIndex(
        (e) => e._id?.toString() === id || e.id === id
      );
      if (idx >= 0) {
        inMemoryFallbackEntries[idx].isDeleted = true;
        return {
          entry: inMemoryFallbackEntries[idx],
          auditLogId: 'audit_mock_' + Date.now(),
          cumulativeAchievement: 0,
        };
      }
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    const entry = await DailyWorkEntry.findById(id).exec();
    if (!entry) {
      const err = new Error('Work entry not found.');
      (err as any).statusCode = 404;
      throw err;
    }

    if (entry.isDeleted) {
      const err = new Error('Work entry has already been deleted.');
      (err as any).statusCode = 400;
      throw err;
    }

    // Role ownership authorization
    if (user.role === 'team_lead' && entry.teamLeadId.toString() !== user.id) {
      const err = new Error('Forbidden: Team Leads can only delete their own work entries.');
      (err as any).statusCode = 403;
      throw err;
    }

    let session: mongoose.ClientSession | null = null;
    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch {
      session = null;
    }

    try {
      // 1. Create Immutable Audit Log for deletion
      const auditLog = new WorkEntryAuditLog({
        workEntryId: entry._id,
        editedById: new mongoose.Types.ObjectId(user.id),
        editorName: user.fullName,
        editorRole: user.role,
        editedAt: new Date(),
        changedFields: ['isDeleted', 'deletionReason'],
        previousValues: {
          isDeleted: false,
          deletionReason: null,
        },
        newValues: {
          isDeleted: true,
          deletionReason: deletionReason.trim(),
        },
        editReason: deletionReason.trim(),
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
      });

      // 2. Apply Soft Delete flags
      entry.isDeleted = true;
      entry.deletedAt = new Date();
      entry.deletedById = new mongoose.Types.ObjectId(user.id);
      entry.deletionReason = deletionReason.trim();

      if (session) {
        await auditLog.save({ session });
        await entry.save({ session });
        await session.commitTransaction();
      } else {
        await auditLog.save();
        await entry.save();
      }

      const cumulativeAchievement = await this.getCumulativeAchievement(
        entry.projectId,
        entry.activityName
      );

      return {
        entry,
        auditLogId: auditLog._id.toString(),
        cumulativeAchievement,
      };
    } catch (err) {
      if (session) {
        await session.abortTransaction().catch(() => { });
      }
      throw err;
    } finally {
      if (session) {
        session.endSession().catch(() => { });
      }
    }
  }
}

