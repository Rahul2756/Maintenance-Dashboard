import { ActualDPRRow, ActivityType, HighwaySide } from '../types/dpr';
import { isoToDmy, dmyToIso, normalizeActivity } from '../utils/excelParser';

export interface BackendWorkEntry {
  _id: string;
  projectId?: any;
  teamLeadId?: { _id: string; fullName: string; email: string } | string;
  workDate: string; // ISO "YYYY-MM-DD"
  activityId?: any;
  activityName: string;
  unit: 'Sqm' | 'Cum' | 'Nos.' | 'Rmt';
  side: 'LHS' | 'RHS';
  lane: 'F/L' | 'S/L' | 'F/L & S/L';
  fromChainageM: number;
  toChainageM: number;
  lengthM: number;
  widthM?: number | null;
  depthMm?: number | null;
  achievedToday: number;
  calculatedQty?: number | null;
  varianceQty?: number | null;
  remarks?: string;
  hasGps?: boolean;
  gpsCoordinates?: { latitude: number; longitude: number } | null;
  editCount?: number;
  lastEditedById?: any;
  lastEditedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  fromChainageText?: string;
  toChainageText?: string;
}

export interface PhotoSummary {
  count: number;
  isVerified: boolean;
}

/**
 * Normalizes activity name to the four standard NH-334 dashboard activities
 */
function normalizeToDashboardActivity(raw: string): ActivityType {
  const norm = normalizeActivity(raw);
  if (norm === 'Milling') return 'Milling';
  if (norm === 'DBM') return 'DBM';
  if (norm === 'BC') return 'BC';
  return 'Tackcoat';
}

/**
 * Transforms a backend DailyWorkEntry document into a dashboard-compatible ActualDPRRow
 */
export function transformWorkEntryToActualDPRRow(
  entry: BackendWorkEntry,
  photoSummary?: PhotoSummary
): ActualDPRRow {
  const displayDate = isoToDmy(entry.workDate);
  const fromM = Number(entry.fromChainageM) || 0;
  const toM = Number(entry.toChainageM) || 0;
  const fromKm = Number((Math.min(fromM, toM) / 1000).toFixed(3));
  const toKm = Number((Math.max(fromM, toM) / 1000).toFixed(3));
  const normAct = normalizeToDashboardActivity(entry.activityName);

  // Variance & anomaly evaluation
  const hasVariance =
    typeof entry.varianceQty === 'number' &&
    typeof entry.calculatedQty === 'number' &&
    entry.calculatedQty > 0 &&
    Math.abs(entry.varianceQty) > 0.05 * entry.calculatedQty;

  const teamLeadName =
    typeof entry.teamLeadId === 'object' && entry.teamLeadId?.fullName
      ? entry.teamLeadId.fullName
      : 'Field Team';

  return {
    id: `tl-entry-${entry._id}`,
    date: displayDate,
    isoDate: entry.workDate,
    rawFromChainage: Math.min(fromM, toM),
    rawToChainage: Math.max(fromM, toM),
    fromChainage: fromKm,
    toChainage: toKm,
    side: entry.side as HighwaySide,
    lane: entry.lane || 'F/L',
    activity: normAct,
    rawActivity: entry.activityName,
    unit: entry.unit || (normAct === 'DBM' || normAct === 'BC' ? 'Cum' : 'Sqm'),
    plannedToday: null,
    lengthM: entry.lengthM || Math.abs(toM - fromM),
    widthM: entry.widthM ?? 3.5,
    depthM: entry.depthMm ? entry.depthMm / 1000 : null,
    depthMm: entry.depthMm ?? (normAct === 'DBM' ? 50 : normAct === 'BC' ? 40 : undefined),
    achievedToday: entry.achievedToday,
    cumulativeAchieved: 0, // dynamically aggregated by dashboard calculations
    boqQuantity: null,
    remarks: entry.remarks || '',
    isAnomaly: hasVariance,
    anomalyCategory: hasVariance ? 'excess_qty' : 'none',
    anomalyDescription: hasVariance
      ? `Reported ${entry.achievedToday} ${entry.unit} differs from geometric dimension (${entry.calculatedQty} ${entry.unit})`
      : '',
    source: 'team_lead',
    workEntryId: entry._id,
    photoCount: photoSummary?.count || 0,
    isVerified: photoSummary?.isVerified || false,
    teamLeadName,
  };
}

/**
 * Creates a unique spatial signature to detect identical physical work intervals
 */
export function getWorkSignature(row: {
  isoDate?: string;
  date?: string;
  activity?: string;
  side?: string;
  lane?: string;
  rawFromChainage?: number;
  rawToChainage?: number;
}): string {
  const iso = row.isoDate || (row.date ? dmyToIso(row.date) : '');
  const act = (row.activity || '').toLowerCase().trim();
  const side = (row.side || '').toUpperCase().trim();
  const lane = (row.lane || '').toUpperCase().trim();
  const fromM = row.rawFromChainage || 0;
  const toM = row.rawToChainage || 0;
  return `${iso}|${act}|${side}|${lane}|${fromM}|${toM}`;
}

/**
 * Reconciles Excel DPR execution rows with live Team Lead backend submissions
 * - Deduplicates overlapping historical records without double-counting
 * - Post-Excel dates (> latest Excel date) are purely additive
 * - Merges photo proof and verification metadata onto reconciled records
 */
export function reconcileUnifiedActualRows(
  excelRows: ActualDPRRow[],
  teamLeadRows: ActualDPRRow[]
): ActualDPRRow[] {
  if (!teamLeadRows || teamLeadRows.length === 0) {
    return excelRows;
  }
  if (!excelRows || excelRows.length === 0) {
    return teamLeadRows;
  }

  // 1. Build signature index for Excel DPR rows
  const excelSignatureMap = new Map<string, number>();
  excelRows.forEach((row, idx) => {
    const sig = getWorkSignature(row);
    if (!excelSignatureMap.has(sig)) {
      excelSignatureMap.set(sig, idx);
    }
  });

  const mergedExcel = [...excelRows];
  const additiveTeamLeadRows: ActualDPRRow[] = [];

  // 2. Reconcile each Team Lead submission
  teamLeadRows.forEach((tlRow) => {
    const tlSig = getWorkSignature(tlRow);
    const existingIdx = excelSignatureMap.get(tlSig);

    if (existingIdx !== undefined) {
      // Collision detected: Same date, activity, side, lane, and chainage interval
      // Augment the existing Excel record with live Team Lead photo proof and verification
      const existing = mergedExcel[existingIdx];
      mergedExcel[existingIdx] = {
        ...existing,
        source: 'reconciled',
        workEntryId: tlRow.workEntryId || existing.workEntryId,
        photoCount: tlRow.photoCount || existing.photoCount || 0,
        isVerified: tlRow.isVerified ?? existing.isVerified,
        teamLeadName: tlRow.teamLeadName || existing.teamLeadName,
      };
    } else {
      // Purely additive submission (e.g. 17 Nov 2026 or separate field stretch)
      additiveTeamLeadRows.push(tlRow);
    }
  });

  // 3. Return unified set
  return [...mergedExcel, ...additiveTeamLeadRows];
}
