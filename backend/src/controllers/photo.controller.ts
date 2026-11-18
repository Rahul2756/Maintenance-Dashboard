import { Request, Response } from 'express';
import { PhotoService } from '../services/photo.service';

export class PhotoController {
  /**
   * POST /api/work-entries/:entryId/photos
   * Upload multiple photos for BEFORE or AFTER stage
   */
  public static async uploadPhotos(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.entryId || req.params.id);
      const photoType = req.body.photoType as 'BEFORE' | 'AFTER';
      const files = (req.files as Express.Multer.File[]) || [];

      let capturedAt: Date | undefined;
      if (req.body.capturedAt) {
        const d = new Date(req.body.capturedAt);
        if (!isNaN(d.getTime())) capturedAt = d;
      }

      const latitude = req.body.latitude ? Number(req.body.latitude) : undefined;
      const longitude = req.body.longitude ? Number(req.body.longitude) : undefined;
      const accuracyM = req.body.accuracyM ? Number(req.body.accuracyM) : undefined;
      const evidenceCategory = req.body.evidenceCategory;
      const evidenceDescription = req.body.evidenceDescription;

      const result = await PhotoService.uploadPhotos(
        req.user,
        entryId,
        photoType,
        files,
        {
          capturedAt,
          latitude,
          longitude,
          accuracyM,
          evidenceCategory,
          evidenceDescription,
        }
      );

      res.status(201).json({
        success: true,
        message: `${result.photos.length} photo(s) uploaded successfully.`,
        data: {
          photos: result.photos,
          verificationStatus: result.verificationStatus,
        },
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to upload photos.',
      });
    }
  }

  /**
   * POST /api/work-entries/:entryId/photos/unavailable
   * Submit unavailable reason for BEFORE or AFTER stage
   */
  public static async submitUnavailableReason(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.entryId || req.params.id);
      const { photoType, reason, notes } = req.body;

      const result = await PhotoService.submitUnavailableReason(
        req.user,
        entryId,
        photoType,
        reason,
        notes
      );

      res.status(200).json({
        success: true,
        message: `Unavailable reason for ${photoType} stage recorded successfully.`,
        data: {
          photo: result.photo,
          verificationStatus: result.verificationStatus,
        },
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to record unavailable reason.',
      });
    }
  }

  /**
   * GET /api/work-entries/:entryId/photos
   * List all photos and verification status for a work entry
   */
  public static async listPhotos(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.entryId || req.params.id);
      const result = await PhotoService.listPhotos(req.user, entryId);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to retrieve photos.',
      });
    }
  }

  /**
   * GET /api/work-entries/:entryId/photos/file/:storageKey(*)
   * Streams protected photo file directly to authenticated authorized user
   */
  public static async getPhotoFile(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const entryId = String(req.params.entryId || req.params.id);
      // In Express, route param with wildcard captures full sub-path
      const rawParam = req.params[0] || req.params.storageKey;

      if (!rawParam) {
        res.status(400).json({
          success: false,
          error: 'Storage key is required.',
        });
        return;
      }

      let storageKey = Array.isArray(rawParam) ? rawParam.join('/') : String(rawParam);

      try {
        storageKey = decodeURIComponent(storageKey);
      } catch {
        // ignore
      }
      storageKey = storageKey.replace(/^\/+/, '').replace(/\\/g, '/');

      const { absolutePath, mimeType } = await PhotoService.getPhotoFile(
        req.user,
        entryId,
        storageKey
      );

      res.setHeader('Content-Type', mimeType);
      res.sendFile(absolutePath);
    } catch (err: any) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to access photo file.',
      });
    }
  }

  /**
   * GET /api/photos/:photoId/file
   * Streams protected photo file directly by photo ID
   */
  public static async getPhotoFileById(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
        return;
      }

      const photoId = String(req.params.photoId || req.params.id);
      const { absolutePath, mimeType } = await PhotoService.getPhotoFileById(
        req.user,
        photoId
      );

      res.setHeader('Content-Type', mimeType);
      res.sendFile(absolutePath);
    } catch (err: any) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        error: err.message || 'Failed to access photo file.',
      });
    }
  }
}
