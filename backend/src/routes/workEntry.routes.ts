import { Router } from 'express';
import { WorkEntryController } from '../controllers/workEntry.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireTeamLeadOrAdmin } from '../middleware/role.middleware';
import { photoRouter } from './photo.routes';

export const workEntryRouter = Router();

// All work-entry routes require JWT authentication and Team Lead or Admin role
workEntryRouter.use(authenticateJwt, requireTeamLeadOrAdmin);

// Mount Photo routes for work entries: /api/work-entries/:entryId/photos
workEntryRouter.use('/:entryId/photos', photoRouter);

/**
 * @route   POST /api/work-entries
 * @desc    Submit a new daily work entry
 * @access  Authenticated (Team Lead or Admin)
 */
workEntryRouter.post('/', WorkEntryController.createEntry);

/**
 * @route   GET /api/work-entries
 * @desc    List daily work entries with filters and pagination
 *          (Team Leads view own; Admin views all)
 * @access  Authenticated (Team Lead or Admin)
 */
workEntryRouter.get('/', WorkEntryController.listEntries);

/**
 * @route   GET /api/work-entries/dates
 * @desc    List distinct work dates with recorded entries
 * @access  Authenticated (Team Lead or Admin)
 */
workEntryRouter.get('/dates', WorkEntryController.listAvailableDates);

/**
 * @route   GET /api/work-entries/:id
 * @desc    Retrieve single work entry by ID
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
workEntryRouter.get('/:id', WorkEntryController.getEntryById);

/**
 * @route   PUT /api/work-entries/:id
 * @desc    Update an existing work entry with mandatory editReason & audit log
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
workEntryRouter.put('/:id', WorkEntryController.updateEntry);

/**
 * @route   DELETE /api/work-entries/:id
 * @desc    Soft delete an existing work entry with mandatory deletionReason & audit log
 * @access  Authenticated (Team Lead own entry; Admin all)
 */
workEntryRouter.delete('/:id', WorkEntryController.deleteEntry);
