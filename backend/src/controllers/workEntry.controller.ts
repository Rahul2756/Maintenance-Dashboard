import { Request, Response, NextFunction } from 'express';
import { WorkEntryService } from '../services/workEntry.service';
import {
  validateCreateWorkEntryInput,
  validateUpdateWorkEntryInput,
} from '../validators/workEntry.validator';
import { Activity } from '../models/Activity';
import { Project } from '../models/Project';
import mongoose from 'mongoose';
import { APPROVED_ACTIVITIES, DEFAULT_PROJECT_DATA } from '../utils/seedData';

export class WorkEntryController {
  /**
   * POST /api/work-entries
   * Creates a new daily work entry
   */
  public static async createEntry(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required. No user context found.',
        });
        return;
      }

      const validation = validateCreateWorkEntryInput(req.body);
      if (!validation.isValid || !validation.data) {
        res.status(400).json({
          success: false,
          error: validation.error || 'Invalid work entry submission payload.',
        });
        return;
      }

      const result = await WorkEntryService.createWorkEntry(req.user, validation.data);

      res.status(201).json({
        success: true,
        message: 'Daily work entry created successfully.',
        data: {
          entry: result.entry,
          cumulativeAchievement: result.cumulativeAchievement,
        },
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to create daily work entry.',
      });
    }
  }

  /**
   * GET /api/work-entries
   * Lists work entries with role-based scoping, filtering, and pagination
   */
  public static async listEntries(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const result = await WorkEntryService.listWorkEntries(req.user, req.query);

      res.status(200).json({
        success: true,
        data: result.entries,
        pagination: result.pagination,
        summary: result.summary,
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to list daily work entries.',
      });
    }
  }

  /**
   * GET /api/work-entries/:id
   * Retrieves single work entry by ID
   */
  public static async getEntryById(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.id);
      const result = await WorkEntryService.getWorkEntryById(req.user, entryId);

      res.status(200).json({
        success: true,
        data: result.entry,
        cumulativeAchievement: result.cumulativeAchievement,
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to retrieve work entry.',
      });
    }
  }

  /**
   * PUT /api/work-entries/:id
   * Updates an existing work entry with mandatory editReason and audit logging
   */
  public static async updateEntry(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const validation = validateUpdateWorkEntryInput(req.body);
      if (!validation.isValid || !validation.data) {
        res.status(400).json({
          success: false,
          error: validation.error || 'Invalid update payload.',
        });
        return;
      }

      const entryId = String(req.params.id);
      const result = await WorkEntryService.updateWorkEntry(
        req.user,
        entryId,
        validation.data,
        req.ip,
        req.headers['user-agent']
      );

      res.status(200).json({
        success: true,
        message: 'Work entry updated successfully.',
        data: {
          entry: result.entry,
          auditLogId: result.auditLogId,
          cumulativeAchievement: result.cumulativeAchievement,
        },
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to update work entry.',
      });
    }
  }

  /**
   * GET /api/activities
   * Returns list of approved master activities
   */
  public static async listActivities(req: Request, res: Response): Promise<void> {
    try {
      if (mongoose.connection.readyState !== 1) {
        const fallbackActs = APPROVED_ACTIVITIES.map((a, i) => ({
          ...a,
          _id: `6735e300a1b2c3d4e5f6000${i}`,
        }));
        res.status(200).json({
          success: true,
          data: fallbackActs,
        });
        return;
      }

      const activities = await Activity.find({ isActive: true })
        .sort({ displayOrder: 1 })
        .exec();

      res.status(200).json({
        success: true,
        data: activities,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to fetch approved activities.',
      });
    }
  }

  /**
   * GET /api/project
   * Returns default active NH-334 Project details & corridor boundary
   */
  public static async getProjectInfo(req: Request, res: Response): Promise<void> {
    try {
      if (mongoose.connection.readyState !== 1) {
        res.status(200).json({
          success: true,
          data: {
            _id: '6735e200a1b2c3d4e5f60000',
            ...DEFAULT_PROJECT_DATA,
          },
        });
        return;
      }

      const project = await WorkEntryService.resolveProject();

      res.status(200).json({
        success: true,
        data: project,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to fetch project details.',
      });
    }
  }

  /**
   * DELETE /api/work-entries/:id
   * Soft deletes an existing work entry with mandatory deletionReason & audit log
   */
  public static async deleteEntry(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.id);
      const deletionReason = String(req.body?.deletionReason || '');

      if (!deletionReason || deletionReason.trim().length < 5) {
        res.status(400).json({
          success: false,
          error: 'A valid deletion reason of at least 5 characters is mandatory.',
        });
        return;
      }

      const result = await WorkEntryService.deleteWorkEntry(
        req.user,
        entryId,
        deletionReason,
        req.ip,
        req.headers['user-agent']
      );

      res.status(200).json({
        success: true,
        message: 'Work entry deleted successfully (soft deleted).',
        data: {
          entry: result.entry,
          auditLogId: result.auditLogId,
          cumulativeAchievement: result.cumulativeAchievement,
        },
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to delete work entry.',
      });
    }
  }

  /**
   * GET /api/work-entries/dates
   * Returns list of unique work dates for filtering and reports
   */
  public static async listAvailableDates(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const dates = await WorkEntryService.getDistinctWorkDates();
      res.status(200).json({
        success: true,
        data: dates,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to list available dates.',
      });
    }
  }
}

