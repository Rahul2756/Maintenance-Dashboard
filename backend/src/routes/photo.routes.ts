import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { PhotoController } from '../controllers/photo.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireTeamLeadOrAdmin } from '../middleware/role.middleware';

export const photoRouter = Router({ mergeParams: true });

// All photo endpoints require authentication and Team Lead or Admin role
photoRouter.use(authenticateJwt, requireTeamLeadOrAdmin);

// Multer memory storage configuration (15 MB per file, max 10 files per request)
const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB
    files: 10,
  },
});

/**
 * Middleware wrapper to handle Multer upload errors cleanly
 */
const handleMulterUpload = (req: Request, res: Response, next: NextFunction): void => {
  multerUpload.any()(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File size exceeds the 15 MB limit.',
          });
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          res.status(400).json({
            success: false,
            error: 'Maximum 10 photos allowed per upload request.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: `Upload error: ${err.message}`,
        });
        return;
      }
      res.status(400).json({
        success: false,
        error: err.message || 'File upload error',
      });
      return;
    }
    next();
  });
};

/**
 * @route   POST /api/work-entries/:entryId/photos
 * @desc    Upload multiple photos for BEFORE or AFTER stage
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
photoRouter.post('/', handleMulterUpload, PhotoController.uploadPhotos);

/**
 * @route   POST /api/work-entries/:entryId/photos/unavailable
 * @desc    Submit an unavailable reason for BEFORE or AFTER stage
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
photoRouter.post('/unavailable', PhotoController.submitUnavailableReason);

/**
 * @route   GET /api/work-entries/:entryId/photos
 * @desc    List photos and verification status for a work entry
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
photoRouter.get('/', PhotoController.listPhotos);

/**
 * @route   GET /api/work-entries/:entryId/photos/file/*
 * @desc    Stream protected photo file
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
photoRouter.get('/file/*', PhotoController.getPhotoFile);

/**
 * @route   GET /api/work-entries/:entryId/photos/:photoId/file
 * @desc    Stream protected photo file directly by photo ID
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
photoRouter.get('/:photoId/file', PhotoController.getPhotoFileById);
