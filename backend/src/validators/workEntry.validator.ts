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
  depthM?: number | null;
  achievedToday?: number;
  entryStage?: 'BEFORE' | 'COMPLETED';
  status?: 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'PENDING';
  
  // Morning Planned Work Fields
  plannedFromChainageM?: number;
  plannedToChainageM?: number;
  plannedLengthM?: number;
  plannedWidthM?: number | null;
  plannedDepthMm?: number | null;
  plannedDepthM?: number | null;
  plannedQty?: number;
  plannedRemarks?: string;

  // Evening Actual Work Fields
  actualFromChainageM?: number | null;
  actualToChainageM?: number | null;
  actualLengthM?: number | null;
  actualWidthM?: number | null;
  actualDepthMm?: number | null;
  actualDepthM?: number | null;
  actualAchievedQty?: number | null;
  actualRemarks?: string;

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
  depthM?: number | null;
  achievedToday?: number;
  entryStage?: 'BEFORE' | 'COMPLETED';
  status?: 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'PENDING';

  // Planned Fields
  plannedFromChainageM?: number;
  plannedToChainageM?: number;
  plannedLengthM?: number;
  plannedWidthM?: number | null;
  plannedDepthMm?: number | null;
  plannedDepthM?: number | null;
  plannedQty?: number;
  plannedRemarks?: string;

  // Actual Fields
  actualFromChainageM?: number | null;
  actualToChainageM?: number | null;
  actualLengthM?: number | null;
  actualWidthM?: number | null;
  actualDepthMm?: number | null;
  actualDepthM?: number | null;
  actualAchievedQty?: number | null;
  actualRemarks?: string;

  remarks?: string;
  gpsCoordinates?: {
    latitude: number;
    longitude: number;
  } | null;
  editReason?: string;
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

  // 6. Chainages (Planned / Canonical)
  const fromChRaw = body.fromChainageM !== undefined ? body.fromChainageM : body.plannedFromChainageM;
  const toChRaw = body.toChainageM !== undefined ? body.toChainageM : body.plannedToChainageM;
  const fromCh = Number(fromChRaw);
  const toCh = Number(toChRaw);

  if (!Number.isInteger(fromCh)) {
    return { isValid: false, error: 'fromChainageM / plannedFromChainageM is required and must be an integer metre value.' };
  }
  if (!Number.isInteger(toCh)) {
    return { isValid: false, error: 'toChainageM / plannedToChainageM is required and must be an integer metre value.' };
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

  // 7. Entry Stage & Status
  const status: 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'PENDING' =
    body.status && ['PLANNED', 'PARTIALLY_COMPLETED', 'COMPLETED', 'PENDING'].includes(body.status)
      ? body.status
      : body.entryStage === 'COMPLETED' || (body.achievedToday !== undefined && body.achievedToday !== null && body.achievedToday !== '' && Number(body.achievedToday) > 0)
      ? 'COMPLETED'
      : 'PLANNED';

  const entryStage: 'BEFORE' | 'COMPLETED' =
    status === 'PLANNED' ? 'BEFORE' : 'COMPLETED';

  // 8. Width (validated further in service against activity unit)
  let widthM: number | null = null;
  const rawWidth = body.widthM !== undefined && body.widthM !== null && body.widthM !== '' ? body.widthM : body.plannedWidthM;
  if (rawWidth !== undefined && rawWidth !== null && rawWidth !== '') {
    const w = Number(rawWidth);
    if (isNaN(w) || w <= 0) {
      return { isValid: false, error: 'widthM must be a positive number greater than zero.' };
    }
    widthM = Math.round(w * 100) / 100;
  }

  // 9. Depth (supports both metres e.g. 0.050 and millimetres e.g. 50)
  let depthMm: number | null = null;
  let plannedDepthM: number | null = null;
  const rawDepth = body.plannedDepthM ?? body.depthM ?? body.plannedDepthMm ?? body.depthMm;
  if (rawDepth !== undefined && rawDepth !== null && rawDepth !== '') {
    const d = Number(rawDepth);
    if (isNaN(d) || d <= 0) {
      return { isValid: false, error: 'Depth must be a positive number greater than zero.' };
    }
    if (d <= 1) {
      // Provided in metres (e.g. 0.050)
      plannedDepthM = Math.round(d * 1000) / 1000;
      depthMm = Math.round(d * 1000);
    } else {
      // Provided in legacy millimetres (e.g. 50)
      depthMm = Math.round(d);
      plannedDepthM = Math.round((d / 1000) * 1000) / 1000;
    }
  }

  // 10. Planned Quantity
  let plannedQty = 0;
  if (body.plannedQty !== undefined && body.plannedQty !== null && body.plannedQty !== '') {
    const pq = Number(body.plannedQty);
    if (isNaN(pq) || pq < 0) {
      return { isValid: false, error: 'plannedQty cannot be negative.' };
    }
    plannedQty = Math.round(pq * 100) / 100;
  }

  // 11. Achieved Today
  let achieved = 0;
  if (entryStage === 'COMPLETED') {
    if (body.achievedToday === undefined || body.achievedToday === null || body.achievedToday === '') {
      return { isValid: false, error: 'achievedToday quantity is mandatory for completed work entries.' };
    }
    achieved = Number(body.achievedToday);
    if (isNaN(achieved) || achieved < 0) {
      return { isValid: false, error: 'achievedToday quantity cannot be negative.' };
    }
  } else {
    if (body.achievedToday !== undefined && body.achievedToday !== null && body.achievedToday !== '') {
      achieved = Number(body.achievedToday);
      if (isNaN(achieved) || achieved < 0) {
        return { isValid: false, error: 'achievedToday quantity cannot be negative.' };
      }
    }
  }

  // 12. Remarks
  const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : typeof body.plannedRemarks === 'string' ? body.plannedRemarks.trim() : '';
  if (remarks.length > 500) {
    return { isValid: false, error: 'remarks cannot exceed 500 characters.' };
  }

  // 13. GPS Coordinates (Optional)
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
      depthM: plannedDepthM,
      achievedToday: achieved,
      entryStage,
      status,
      plannedFromChainageM: fromCh,
      plannedToChainageM: toCh,
      plannedLengthM: toCh - fromCh,
      plannedWidthM: widthM,
      plannedDepthMm: depthMm,
      plannedDepthM,
      plannedQty,
      plannedRemarks: remarks,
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

  // editReason check (optional if completing After stage: entryStage === 'COMPLETED')
  let editReason = typeof body.editReason === 'string' ? body.editReason.trim() : '';
  if (body.entryStage === 'COMPLETED' && !editReason) {
    editReason = 'Completion of After Work stage';
  } else if (!editReason) {
    return { isValid: false, error: 'editReason is mandatory when updating an existing work entry.' };
  } else if (editReason.length < 5) {
    return {
      isValid: false,
      error: 'editReason must contain at least 5 characters explaining the modification.',
    };
  } else if (editReason.length > 500) {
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

  // Status & Entry Stage
  if (body.status !== undefined) {
    if (!['PLANNED', 'PARTIALLY_COMPLETED', 'COMPLETED', 'PENDING'].includes(body.status)) {
      return { isValid: false, error: 'status must be PLANNED, PARTIALLY_COMPLETED, COMPLETED, or PENDING.' };
    }
    output.status = body.status;
  }

  if (body.entryStage !== undefined) {
    if (!['BEFORE', 'COMPLETED'].includes(body.entryStage)) {
      return { isValid: false, error: 'entryStage must be either "BEFORE" or "COMPLETED".' };
    }
    output.entryStage = body.entryStage;
  }

  // Morning Planned Fields
  if (body.plannedFromChainageM !== undefined) output.plannedFromChainageM = Number(body.plannedFromChainageM);
  if (body.plannedToChainageM !== undefined) output.plannedToChainageM = Number(body.plannedToChainageM);
  if (body.plannedLengthM !== undefined) output.plannedLengthM = Number(body.plannedLengthM);
  if (body.plannedWidthM !== undefined) output.plannedWidthM = body.plannedWidthM !== null ? Number(body.plannedWidthM) : null;
  if (body.plannedDepthM !== undefined || body.plannedDepthMm !== undefined) {
    const rawPlanned = body.plannedDepthM !== undefined ? body.plannedDepthM : body.plannedDepthMm;
    if (rawPlanned === null) {
      output.plannedDepthMm = null;
      output.plannedDepthM = null;
    } else {
      const pd = Number(rawPlanned);
      if (isNaN(pd) || pd <= 0) return { isValid: false, error: 'Planned depth must be a positive number.' };
      if (pd <= 1) {
        output.plannedDepthM = Math.round(pd * 1000) / 1000;
        output.plannedDepthMm = Math.round(pd * 1000);
      } else {
        output.plannedDepthMm = Math.round(pd);
        output.plannedDepthM = Math.round((pd / 1000) * 1000) / 1000;
      }
    }
  }
  if (body.plannedQty !== undefined) output.plannedQty = Number(body.plannedQty);
  if (body.plannedRemarks !== undefined) output.plannedRemarks = String(body.plannedRemarks).trim();

  // Evening Actual Execution Fields
  if (body.actualFromChainageM !== undefined) {
    if (body.actualFromChainageM === null) {
      output.actualFromChainageM = null;
    } else {
      const af = Number(body.actualFromChainageM);
      if (!Number.isInteger(af) || af < CORRIDOR_MIN_CHAINAGE_M || af > CORRIDOR_MAX_CHAINAGE_M) {
        return { isValid: false, error: `actualFromChainageM must be an integer between ${CORRIDOR_MIN_CHAINAGE_M} and ${CORRIDOR_MAX_CHAINAGE_M}.` };
      }
      output.actualFromChainageM = af;
    }
  }

  if (body.actualToChainageM !== undefined) {
    if (body.actualToChainageM === null) {
      output.actualToChainageM = null;
    } else {
      const at = Number(body.actualToChainageM);
      if (!Number.isInteger(at) || at < CORRIDOR_MIN_CHAINAGE_M || at > CORRIDOR_MAX_CHAINAGE_M) {
        return { isValid: false, error: `actualToChainageM must be an integer between ${CORRIDOR_MIN_CHAINAGE_M} and ${CORRIDOR_MAX_CHAINAGE_M}.` };
      }
      output.actualToChainageM = at;
    }
  }

  if (output.actualFromChainageM !== undefined && output.actualToChainageM !== undefined && output.actualFromChainageM !== null && output.actualToChainageM !== null) {
    if (output.actualToChainageM <= output.actualFromChainageM) {
      return { isValid: false, error: 'actualToChainageM must be strictly greater than actualFromChainageM.' };
    }
    output.actualLengthM = output.actualToChainageM - output.actualFromChainageM;
  }

  if (body.actualWidthM !== undefined) {
    if (body.actualWidthM === null) {
      output.actualWidthM = null;
    } else {
      const aw = Number(body.actualWidthM);
      if (isNaN(aw) || aw <= 0) return { isValid: false, error: 'actualWidthM must be a positive number.' };
      output.actualWidthM = Math.round(aw * 100) / 100;
    }
  }

  if (body.actualDepthM !== undefined || body.actualDepthMm !== undefined) {
    const rawActual = body.actualDepthM !== undefined ? body.actualDepthM : body.actualDepthMm;
    if (rawActual === null) {
      output.actualDepthMm = null;
      output.actualDepthM = null;
    } else {
      const ad = Number(rawActual);
      if (isNaN(ad) || ad <= 0) return { isValid: false, error: 'actualDepth must be a positive number.' };
      if (ad <= 1) {
        output.actualDepthM = Math.round(ad * 1000) / 1000;
        output.actualDepthMm = Math.round(ad * 1000);
      } else {
        output.actualDepthMm = Math.round(ad);
        output.actualDepthM = Math.round((ad / 1000) * 1000) / 1000;
      }
    }
  }

  if (body.actualAchievedQty !== undefined) {
    const aaq = Number(body.actualAchievedQty);
    if (isNaN(aaq) || aaq < 0) return { isValid: false, error: 'actualAchievedQty cannot be negative.' };
    output.actualAchievedQty = aaq;
    output.achievedToday = aaq; // sync with achievedToday
  }

  if (body.actualRemarks !== undefined) {
    output.actualRemarks = String(body.actualRemarks).trim();
  }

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
  if (body.depthM !== undefined || body.depthMm !== undefined) {
    const rawD = body.depthM !== undefined ? body.depthM : body.depthMm;
    if (rawD === null) {
      output.depthMm = null;
      output.depthM = null;
    } else {
      const d = Number(rawD);
      if (isNaN(d) || d <= 0) {
        return { isValid: false, error: 'depth must be a positive number greater than zero.' };
      }
      if (d <= 1) {
        output.depthM = Math.round(d * 1000) / 1000;
        output.depthMm = Math.round(d * 1000);
      } else {
        output.depthMm = Math.round(d);
        output.depthM = Math.round((d / 1000) * 1000) / 1000;
      }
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
