import mongoose from 'mongoose';
import {
  CORRIDOR_MIN_CHAINAGE_M,
  CORRIDOR_MAX_CHAINAGE_M,
} from '../models/DailyWorkEntry';

export interface CreateWorkEntryInput {
  projectId?: string;
  workDate: string;
  activityId: string;
  side: 'LHS' | 'RHS';
  lane: 'F/L' | 'S/L' | 'F/L & S/L';
  fromChainageM: number;
  toChainageM: number;
  widthM?: number | null;
  depthMm?: number | null;
  achievedToday: number;
  remarks?: string;
  gpsCoordinates?: {
    latitude: number;
    longitude: number;
  } | null;
}

export interface UpdateWorkEntryInput {
  workDate?: string;
  activityId?: string;
  side?: 'LHS' | 'RHS';
  lane?: 'F/L' | 'S/L' | 'F/L & S/L';
  fromChainageM?: number;
  toChainageM?: number;
  widthM?: number | null;
  depthMm?: number | null;
  achievedToday?: number;
  remarks?: string;
  gpsCoordinates?: {
    latitude: number;
    longitude: number;
  } | null;
  editReason: string;
}

export interface ValidationResult<T> {
  isValid: boolean;
  error?: string;
  data?: T;
}

/**
 * Validates IST Date string format YYYY-MM-DD
 */
export function isValidDateString(dateStr: string): boolean {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return (
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
  );
}

/**
 * Validates Create Daily Work Entry payload
 */
export function validateCreateWorkEntryInput(body: any): ValidationResult<CreateWorkEntryInput> {
  if (!body || typeof body !== 'object') {
    return { isValid: false, error: 'Request body must be a JSON object.' };
  }

  // 1. Work Date
  if (!body.workDate || !isValidDateString(body.workDate)) {
    return {
      isValid: false,
      error: 'workDate is required and must follow the YYYY-MM-DD format (e.g. 2026-11-14).',
    };
  }

  // 2. Activity ID
  if (!body.activityId || !mongoose.Types.ObjectId.isValid(body.activityId)) {
    return { isValid: false, error: 'activityId is required and must be a valid ObjectId.' };
  }

  // 3. Project ID (Optional; will fallback to default project if omitted)
  if (body.projectId && !mongoose.Types.ObjectId.isValid(body.projectId)) {
    return { isValid: false, error: 'projectId must be a valid ObjectId if provided.' };
  }

  // 4. Side
  if (!['LHS', 'RHS'].includes(body.side)) {
    return { isValid: false, error: 'side is required and must be either "LHS" or "RHS".' };
  }

  // 5. Lane
  if (!['F/L', 'S/L', 'F/L & S/L'].includes(body.lane)) {
    return {
      isValid: false,
      error: 'lane is required and must be one of: "F/L" (Fast Lane), "S/L" (Slow Lane), "F/L & S/L" (Both Lanes).',
    };
  }

  // 6. Chainages
  const fromCh = Number(body.fromChainageM);
  const toCh = Number(body.toChainageM);

  if (!Number.isInteger(fromCh)) {
    return { isValid: false, error: 'fromChainageM is required and must be an integer metre value.' };
  }
  if (!Number.isInteger(toCh)) {
    return { isValid: false, error: 'toChainageM is required and must be an integer metre value.' };
  }

  if (fromCh < CORRIDOR_MIN_CHAINAGE_M || fromCh > CORRIDOR_MAX_CHAINAGE_M) {
    return {
      isValid: false,
      error: `fromChainageM (${fromCh}m) is outside the official corridor boundary (${CORRIDOR_MIN_CHAINAGE_M}m to ${CORRIDOR_MAX_CHAINAGE_M}m).`,
    };
  }

  if (toCh < CORRIDOR_MIN_CHAINAGE_M || toCh > CORRIDOR_MAX_CHAINAGE_M) {
    return {
      isValid: false,
      error: `toChainageM (${toCh}m) is outside the official corridor boundary (${CORRIDOR_MIN_CHAINAGE_M}m to ${CORRIDOR_MAX_CHAINAGE_M}m).`,
    };
  }

  if (toCh <= fromCh) {
    return {
      isValid: false,
      error: `Reverse chainage rejected: toChainageM (${toCh}m) must be strictly greater than fromChainageM (${fromCh}m).`,
    };
  }

  // 7. Width (validated further in service against activity unit)
  let widthM: number | null = null;
  if (body.widthM !== undefined && body.widthM !== null) {
    const w = Number(body.widthM);
    if (isNaN(w) || w <= 0) {
      return { isValid: false, error: 'widthM must be a positive number greater than zero.' };
    }
    widthM = Math.round(w * 100) / 100;
  }

  // 8. Depth
  let depthMm: number | null = null;
  if (body.depthMm !== undefined && body.depthMm !== null) {
    const d = Number(body.depthMm);
    if (isNaN(d) || d <= 0) {
      return { isValid: false, error: 'depthMm must be a positive number greater than zero.' };
    }
    depthMm = Math.round(d);
  }

  // 9. Achieved Today
  if (body.achievedToday === undefined || body.achievedToday === null) {
    return { isValid: false, error: 'achievedToday quantity is mandatory.' };
  }
  const achieved = Number(body.achievedToday);
  if (isNaN(achieved) || achieved < 0) {
    return { isValid: false, error: 'achievedToday quantity cannot be negative.' };
  }

  // 10. Remarks
  const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : '';
  if (remarks.length > 500) {
    return { isValid: false, error: 'remarks cannot exceed 500 characters.' };
  }

  // 11. GPS Coordinates (Optional)
  let gpsCoordinates = null;
  if (body.gpsCoordinates) {
    const lat = Number(body.gpsCoordinates.latitude);
    const lon = Number(body.gpsCoordinates.longitude);
    if (isNaN(lat) || isNaN(lon)) {
      return { isValid: false, error: 'gpsCoordinates must include numeric latitude and longitude.' };
    }
    if (lat < 29.0 || lat > 30.5 || lon < 77.0 || lon > 78.5) {
      return {
        isValid: false,
        error: `GPS coordinates (${lat}, ${lon}) are outside the surveyed NH-334 corridor bounds (Lat 29.0-30.5, Lon 77.0-78.5).`,
      };
    }
    gpsCoordinates = { latitude: lat, longitude: lon };
  }

  return {
    isValid: true,
    data: {
      projectId: body.projectId,
      workDate: body.workDate,
      activityId: body.activityId,
      side: body.side,
      lane: body.lane,
      fromChainageM: fromCh,
      toChainageM: toCh,
      widthM,
      depthMm,
      achievedToday: achieved,
      remarks,
      gpsCoordinates,
    },
  };
}

/**
 * Validates Update Daily Work Entry payload
 */
export function validateUpdateWorkEntryInput(body: any): ValidationResult<UpdateWorkEntryInput> {
  if (!body || typeof body !== 'object') {
    return { isValid: false, error: 'Request body must be a JSON object.' };
  }

  // Mandatory editReason check
  if (!body.editReason || typeof body.editReason !== 'string') {
    return { isValid: false, error: 'editReason is mandatory when updating an existing work entry.' };
  }
  const editReason = body.editReason.trim();
  if (editReason.length < 5) {
    return {
      isValid: false,
      error: 'editReason must contain at least 5 characters explaining the modification.',
    };
  }
  if (editReason.length > 500) {
    return { isValid: false, error: 'editReason cannot exceed 500 characters.' };
  }

  // Disallow mass-assignment of protected system fields
  const forbiddenFields = ['_id', 'id', 'teamLeadId', 'createdById', 'projectId', 'editCount', 'lastEditedById', 'lastEditedAt', 'createdAt', 'updatedAt'];
  for (const field of forbiddenFields) {
    if (field in body) {
      return {
        isValid: false,
        error: `Modifying protected field "${field}" is not allowed.`,
      };
    }
  }

  const output: UpdateWorkEntryInput = { editReason };

  // Work Date
  if (body.workDate !== undefined) {
    if (!isValidDateString(body.workDate)) {
      return { isValid: false, error: 'workDate must follow the YYYY-MM-DD format.' };
    }
    output.workDate = body.workDate;
  }

  // Activity ID
  if (body.activityId !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(body.activityId)) {
      return { isValid: false, error: 'activityId must be a valid ObjectId.' };
    }
    output.activityId = body.activityId;
  }

  // Side
  if (body.side !== undefined) {
    if (!['LHS', 'RHS'].includes(body.side)) {
      return { isValid: false, error: 'side must be either "LHS" or "RHS".' };
    }
    output.side = body.side;
  }

  // Lane
  if (body.lane !== undefined) {
    if (!['F/L', 'S/L', 'F/L & S/L'].includes(body.lane)) {
      return { isValid: false, error: 'lane must be one of: "F/L", "S/L", "F/L & S/L".' };
    }
    output.lane = body.lane;
  }

  // Chainages
  if (body.fromChainageM !== undefined) {
    const fromCh = Number(body.fromChainageM);
    if (!Number.isInteger(fromCh) || fromCh < CORRIDOR_MIN_CHAINAGE_M || fromCh > CORRIDOR_MAX_CHAINAGE_M) {
      return {
        isValid: false,
        error: `fromChainageM must be an integer between ${CORRIDOR_MIN_CHAINAGE_M} and ${CORRIDOR_MAX_CHAINAGE_M}.`,
      };
    }
    output.fromChainageM = fromCh;
  }

  if (body.toChainageM !== undefined) {
    const toCh = Number(body.toChainageM);
    if (!Number.isInteger(toCh) || toCh < CORRIDOR_MIN_CHAINAGE_M || toCh > CORRIDOR_MAX_CHAINAGE_M) {
      return {
        isValid: false,
        error: `toChainageM must be an integer between ${CORRIDOR_MIN_CHAINAGE_M} and ${CORRIDOR_MAX_CHAINAGE_M}.`,
      };
    }
    output.toChainageM = toCh;
  }

  // Width
  if (body.widthM !== undefined) {
    if (body.widthM === null) {
      output.widthM = null;
    } else {
      const w = Number(body.widthM);
      if (isNaN(w) || w <= 0) {
        return { isValid: false, error: 'widthM must be a positive number greater than zero.' };
      }
      output.widthM = Math.round(w * 100) / 100;
    }
  }

  // Depth
  if (body.depthMm !== undefined) {
    if (body.depthMm === null) {
      output.depthMm = null;
    } else {
      const d = Number(body.depthMm);
      if (isNaN(d) || d <= 0) {
        return { isValid: false, error: 'depthMm must be a positive number greater than zero.' };
      }
      output.depthMm = Math.round(d);
    }
  }

  // Achieved Today
  if (body.achievedToday !== undefined) {
    const achieved = Number(body.achievedToday);
    if (isNaN(achieved) || achieved < 0) {
      return { isValid: false, error: 'achievedToday quantity cannot be negative.' };
    }
    output.achievedToday = achieved;
  }

  // Remarks
  if (body.remarks !== undefined) {
    const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : '';
    if (remarks.length > 500) {
      return { isValid: false, error: 'remarks cannot exceed 500 characters.' };
    }
    output.remarks = remarks;
  }

  // GPS Coordinates
  if (body.gpsCoordinates !== undefined) {
    if (body.gpsCoordinates === null) {
      output.gpsCoordinates = null;
    } else {
      const lat = Number(body.gpsCoordinates.latitude);
      const lon = Number(body.gpsCoordinates.longitude);
      if (isNaN(lat) || isNaN(lon)) {
        return { isValid: false, error: 'gpsCoordinates must include numeric latitude and longitude.' };
      }
      if (lat < 29.0 || lat > 30.5 || lon < 77.0 || lon > 78.5) {
        return {
          isValid: false,
          error: `GPS coordinates (${lat}, ${lon}) are outside the surveyed NH-334 corridor bounds (Lat 29.0-30.5, Lon 77.0-78.5).`,
        };
      }
      output.gpsCoordinates = { latitude: lat, longitude: lon };
    }
  }

  return { isValid: true, data: output };
}
