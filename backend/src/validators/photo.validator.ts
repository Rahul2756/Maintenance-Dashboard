/**
 * Authoritative activity-to-evidence-categories matrix.
 * Specific allowed categories per activity:
 * BC: Laying Temperature, Laying Thickness, Pavement Width, Other
 * Milling: Milling Thickness, Milling Width
 * DBM: Laying Temperature, Laying Thickness, Pavement Width
 * Tack Coat: Quality Checking
 */
export const ACTIVITY_EVIDENCE_CATEGORIES: Record<string, string[]> = {
  BC: ['Laying Temperature', 'Laying Thickness', 'Pavement Width', 'Other'],
  MILLING: ['Milling Thickness', 'Milling Width'],
  DBM: ['Laying Temperature', 'Laying Thickness', 'Pavement Width'],
  TC_DBM: ['Quality Checking'],
  TC_BC: ['Quality Checking'],
  TACK_COAT: ['Quality Checking'],
};

export const DEFAULT_EVIDENCE_CATEGORIES = ['Quality Checking', 'Work Execution', 'Other'];

export function getAllowedCategoriesForActivity(activityCodeOrName: string): string[] {
  if (!activityCodeOrName) return DEFAULT_EVIDENCE_CATEGORIES;
  const upper = activityCodeOrName.trim().toUpperCase();

  // Match known codes / prefixes
  if (upper === 'BC' || upper.includes('BITUMINOUS CONCRETE')) {
    return ACTIVITY_EVIDENCE_CATEGORIES.BC;
  }
  if (upper === 'MILLING' || upper.includes('MILL')) {
    return ACTIVITY_EVIDENCE_CATEGORIES.MILLING;
  }
  if (upper === 'DBM' || upper.includes('DENSE BITUMINOUS')) {
    return ACTIVITY_EVIDENCE_CATEGORIES.DBM;
  }
  if (upper.includes('TC') || upper.includes('TACK')) {
    return ACTIVITY_EVIDENCE_CATEGORIES.TC_DBM;
  }

  return ACTIVITY_EVIDENCE_CATEGORIES[upper] || DEFAULT_EVIDENCE_CATEGORIES;
}

export function validatePhotoEvidenceCategory(
  activityCodeOrName: string,
  evidenceCategory: any,
  evidenceDescription?: any
): { isValid: boolean; error?: string } {
  if (!evidenceCategory || typeof evidenceCategory !== 'string' || evidenceCategory.trim().length === 0) {
    return {
      isValid: false,
      error: 'evidenceCategory is mandatory when uploading work photos.',
    };
  }

  const trimmedCategory = evidenceCategory.trim();
  const allowed = getAllowedCategoriesForActivity(activityCodeOrName);

  if (!allowed.includes(trimmedCategory)) {
    return {
      isValid: false,
      error: `Invalid evidence category "${trimmedCategory}" for activity "${activityCodeOrName}". Allowed categories are: ${allowed.join(', ')}`,
    };
  }

  if (trimmedCategory === 'Other') {
    if (
      !evidenceDescription ||
      typeof evidenceDescription !== 'string' ||
      evidenceDescription.trim().length < 3
    ) {
      return {
        isValid: false,
        error: 'evidenceDescription is mandatory when evidenceCategory is "Other" (minimum 3 characters required).',
      };
    }
  }

  return { isValid: true };
}
