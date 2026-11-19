import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { PhotoSection } from './PhotoSection';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Calendar,
  Layers,
  Ruler,
  FileCheck,
  Check,
  RefreshCw,
  HardHat,
  FileText,
  Edit3,
  Plus,
  Trash2,
  Camera,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { formatChainagePlus } from '../../utils/excelParser';

export interface WorkEntryDraft {
  localId: string;
  workDate: string;
  activityId: string;
  side: 'LHS' | 'RHS';
  lane: 'F/L' | 'S/L' | 'F/L & S/L';
  fromChainageM: number | '';
  toChainageM: number | '';
  widthM: number | '';
  depthMm: number | '';
  achievedToday: number | '';
  remarks: string;

  // Staged Lifecycle Tracking
  entryStage?: 'BEFORE' | 'COMPLETED';
  status?: 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'PENDING';

  // Morning Planned Fields
  plannedFromChainageM?: number | '';
  plannedToChainageM?: number | '';
  plannedLengthM?: number | '';
  isLengthConfirmed?: boolean;
  confirmedLengthM?: number | null;
  isQuantityConfirmed?: boolean;
  confirmedQty?: number | null;
  plannedWidthM?: number | '';
  plannedDepthMm?: number | '';
  plannedDepthM?: number | '';
  plannedQty?: number | '';
  plannedRemarks?: string;

  // Evening Actual Execution Fields
  actualFromChainageM?: number | '';
  actualToChainageM?: number | '';
  actualLengthM?: number | '';
  actualWidthM?: number | '';
  actualDepthMm?: number | '';
  actualDepthM?: number | '';
  actualAchievedQty?: number | '';
  actualRemarks?: string;

  // Computed metrics
  pendingQty?: number;
  achievementPercent?: number;

  // Backend save tracking
  savedEntryId?: string;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  errorMessage?: string;
  savedEntry?: any;

  // Photo & Compliance state
  photos: any[];
  verificationStatus: any;
  isLoadingPhotos?: boolean;
}

interface DailyWorkEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEntryId?: string | null;
  entryToEdit?: any | null;
  onEntryCreatedOrUpdated: () => void;
}

const defaultStageVerification = {
  isSatisfied: false,
  uploadedCount: 0,
  hasUnavailableReason: false,
  unavailableReason: null,
};

const createEmptyDraft = (date: string = '', defaultActivityId: string = ''): WorkEntryDraft => ({
  localId: 'draft_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
  workDate: date || new Date().toISOString().split('T')[0],
  activityId: defaultActivityId,
  side: 'LHS',
  lane: 'F/L',
  fromChainageM: '',
  toChainageM: '',
  widthM: 3.5,
  depthMm: '',
  achievedToday: '',
  remarks: '',
  entryStage: 'BEFORE',
  status: 'PLANNED',
  isLengthConfirmed: false,
  confirmedLengthM: null,
  isQuantityConfirmed: false,
  confirmedQty: null,
  plannedWidthM: 3.5,
  plannedDepthMm: '',
  plannedDepthM: '',
  plannedQty: '',
  plannedRemarks: '',
  actualFromChainageM: '',
  actualToChainageM: '',
  actualLengthM: '',
  actualWidthM: 3.5,
  actualDepthMm: '',
  actualDepthM: '',
  actualAchievedQty: '',
  actualRemarks: '',
  saveStatus: 'idle',
  photos: [],
  verificationStatus: null,
});

export const DailyWorkEntryModal: React.FC<DailyWorkEntryModalProps> = ({
  isOpen,
  onClose,
  existingEntryId = null,
  entryToEdit = null,
  onEntryCreatedOrUpdated,
}) => {
  const { apiFetch, isAuthenticated, openLoginModal } = useAuth();

  // Workflow step: 1 = Before Work Entry, 2 = After Work Entry
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Master Data
  const [activities, setActivities] = useState<any[]>([]);
  const [project, setProject] = useState<any>(null);
  const [isLoadingMasterData, setIsLoadingMasterData] = useState<boolean>(false);

  // Multi-entry Drafts State
  const [entries, setEntries] = useState<WorkEntryDraft[]>([]);
  const [isSubmittingAll, setIsSubmittingAll] = useState<boolean>(false);
  const [globalFormError, setGlobalFormError] = useState<string | null>(null);

  // Edit Mode state
  const isEditing = !!entryToEdit;
  const [editReason, setEditReason] = useState<string>('');

  // Unsaved Entry Removal Confirmation Modal
  const [entryIndexToRemove, setEntryIndexToRemove] = useState<number | null>(null);

  // Morning Plan Saved Feedback
  const [morningSavedSuccess, setMorningSavedSuccess] = useState<string | null>(null);

  // Load Master Data (Activities & Project Corridor)
  const loadMasterData = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingMasterData(true);
    try {
      const [actRes, projRes] = await Promise.all([
        apiFetch('/api/activities'),
        apiFetch('/api/project').catch(() => null),
      ]);

      let acts: any[] = [];
      if (Array.isArray(actRes.data)) {
        acts = actRes.data;
        setActivities(acts);
      }

      if (projRes?.data) {
        setProject(projRes.data);
      }

      return { acts, proj: projRes?.data };
    } catch (err: any) {
      setGlobalFormError('Failed to load project master data: ' + err.message);
    } finally {
      setIsLoadingMasterData(false);
    }
  }, [apiFetch, isAuthenticated]);

  // Fetch Photos & Verification Status for a specific entry
  const fetchPhotosForEntry = useCallback(
    async (localId: string, entryId: string) => {
      if (!entryId || !/^[0-9a-fA-F]{24}$/.test(entryId)) {
        return;
      }

      setEntries((prev) =>
        prev.map((e) => (e.localId === localId ? { ...e, isLoadingPhotos: true } : e))
      );

      try {
        const [photosRes, entryRes] = await Promise.all([
          apiFetch(`/api/work-entries/${entryId}/photos`),
          apiFetch(`/api/work-entries/${entryId}`).catch(() => null),
        ]);

        setEntries((prev) =>
          prev.map((e) => {
            if (e.localId !== localId) return e;
            return {
              ...e,
              isLoadingPhotos: false,
              photos: photosRes?.data?.photos || [],
              verificationStatus: photosRes?.data?.verificationStatus || null,
              savedEntry: entryRes?.data || e.savedEntry,
            };
          })
        );
      } catch (err: any) {
        console.warn(`[DailyWorkEntryModal] Failed to fetch photos for entry ${entryId}:`, err);
        setEntries((prev) =>
          prev.map((e) => (e.localId === localId ? { ...e, isLoadingPhotos: false } : e))
        );
      }
    },
    [apiFetch]
  );

  // Reset or initialize on open / prop change
  useEffect(() => {
    if (!isOpen) {
      setCurrentStep(1);
      setEntries([]);
      setGlobalFormError(null);
      setEditReason('');
      setEntryIndexToRemove(null);
      setMorningSavedSuccess(null);
      return;
    }

    const init = async () => {
      const master = await loadMasterData();
      const defaultActivityId = master?.acts?.[0]?._id || '';

      if (entryToEdit) {
        // If entry was in BEFORE/PLANNED stage, open directly in Evening Actual entry (Step 2)
        const isMorningPlan = entryToEdit.status === 'PLANNED' || entryToEdit.entryStage === 'BEFORE';
        setCurrentStep(isMorningPlan || entryToEdit.entryStage === 'COMPLETED' ? 2 : 1);
        setEntries([
          {
            localId: entryToEdit._id,
            workDate: entryToEdit.workDate,
            activityId: entryToEdit.activityId?._id || entryToEdit.activityId,
            side: entryToEdit.side,
            lane: entryToEdit.lane,
            fromChainageM: entryToEdit.fromChainageM,
            toChainageM: entryToEdit.toChainageM,
            widthM: entryToEdit.widthM ?? 3.5,
            depthMm: entryToEdit.depthMm ?? '',
            achievedToday: entryToEdit.achievedToday || '',
            remarks: entryToEdit.remarks ?? '',
            entryStage: entryToEdit.entryStage || 'BEFORE',
            status: entryToEdit.status || (isMorningPlan ? 'PLANNED' : 'COMPLETED'),
            plannedFromChainageM: entryToEdit.plannedFromChainageM ?? entryToEdit.fromChainageM,
            plannedToChainageM: entryToEdit.plannedToChainageM ?? entryToEdit.toChainageM,
            plannedLengthM: entryToEdit.plannedLengthM ?? entryToEdit.lengthM,
            isLengthConfirmed: !!(entryToEdit.fromChainageM && entryToEdit.toChainageM),
            confirmedLengthM: (entryToEdit.fromChainageM && entryToEdit.toChainageM) ? Math.abs(entryToEdit.toChainageM - entryToEdit.fromChainageM) : null,
            isQuantityConfirmed: !!(entryToEdit.plannedQty || entryToEdit.calculatedQty),
            confirmedQty: entryToEdit.plannedQty ?? entryToEdit.calculatedQty ?? null,
            plannedWidthM: entryToEdit.plannedWidthM ?? entryToEdit.widthM ?? 3.5,
            plannedDepthMm: entryToEdit.plannedDepthMm ?? entryToEdit.depthMm ?? '',
            plannedDepthM: entryToEdit.plannedDepthM ?? (entryToEdit.plannedDepthMm ? (entryToEdit.plannedDepthMm > 1 ? entryToEdit.plannedDepthMm / 1000 : entryToEdit.plannedDepthMm) : (entryToEdit.depthMm ? (entryToEdit.depthMm > 1 ? entryToEdit.depthMm / 1000 : entryToEdit.depthMm) : '')),
            plannedQty: entryToEdit.plannedQty ?? entryToEdit.calculatedQty ?? '',
            plannedRemarks: entryToEdit.plannedRemarks || entryToEdit.remarks || '',
            actualFromChainageM: entryToEdit.actualFromChainageM ?? entryToEdit.fromChainageM,
            actualToChainageM: entryToEdit.actualToChainageM ?? entryToEdit.toChainageM,
            actualLengthM: entryToEdit.actualLengthM ?? entryToEdit.lengthM,
            actualWidthM: entryToEdit.actualWidthM ?? entryToEdit.widthM ?? 3.5,
            actualDepthMm: entryToEdit.actualDepthMm ?? entryToEdit.depthMm ?? '',
            actualDepthM: entryToEdit.actualDepthM ?? (entryToEdit.actualDepthMm ? (entryToEdit.actualDepthMm > 1 ? entryToEdit.actualDepthMm / 1000 : entryToEdit.actualDepthMm) : ''),
            actualAchievedQty: entryToEdit.actualAchievedQty ?? (entryToEdit.achievedToday > 0 ? entryToEdit.achievedToday : ''),
            actualRemarks: entryToEdit.actualRemarks || '',
            pendingQty: entryToEdit.pendingQty,
            achievementPercent: entryToEdit.achievementPercent,
            savedEntryId: entryToEdit._id,
            saveStatus: 'saved',
            savedEntry: entryToEdit,
            photos: [],
            verificationStatus: null,
          },
        ]);
        setEditReason('');
        fetchPhotosForEntry(entryToEdit._id, entryToEdit._id);
      } else if (existingEntryId) {
        // Direct jump to review/photos for an existing entry
        setCurrentStep(2);
        const singleDraft: WorkEntryDraft = {
          ...createEmptyDraft('', defaultActivityId),
          savedEntryId: existingEntryId,
          saveStatus: 'saved',
        };
        setEntries([singleDraft]);
        fetchPhotosForEntry(singleDraft.localId, existingEntryId);
      } else {
        // Fresh Staged Entry Session
        setCurrentStep(1);
        const todayStr = new Date().toISOString().split('T')[0];
        setEntries([createEmptyDraft(todayStr, defaultActivityId)]);
      }
    };

    init();
  }, [isOpen, existingEntryId, entryToEdit, loadMasterData, fetchPhotosForEntry]);

  // Update a single draft's field
  const updateDraftField = (localId: string, field: keyof WorkEntryDraft, value: any) => {
    setEntries((prev) =>
      prev.map((draft) => {
        if (draft.localId !== localId) return draft;
        const updated: any = {
          ...draft,
          [field]: value,
          errorMessage: field === 'errorMessage' ? value : undefined,
        };

        // If chainage values change after confirmation, invalidate the previous confirmation and ask again
        if (field === 'fromChainageM' || field === 'toChainageM') {
          updated.isLengthConfirmed = false;
          updated.confirmedLengthM = null;
          updated.isQuantityConfirmed = false;
          updated.confirmedQty = null;
          updated.plannedQty = '';
        }

        // Invalidate quantity confirmation if dimensions change
        if (field === 'plannedWidthM' || field === 'widthM' || field === 'plannedDepthM') {
          updated.isQuantityConfirmed = false;
          updated.confirmedQty = null;
          updated.plannedQty = '';
        }

        // When switching activity, reset quantity confirmation, clear old quantity/depth, and set defaults
        if (field === 'activityId') {
          updated.isQuantityConfirmed = false;
          updated.confirmedQty = null;
          updated.plannedQty = '';
          const newAct = activities.find((a) => a._id === value);
          if (newAct?.unit !== 'Cum') {
            updated.plannedDepthM = '';
            updated.plannedDepthMm = '';
            updated.depthMm = '';
          } else {
            if (!updated.plannedDepthM) {
              updated.plannedDepthM = newAct.name.toUpperCase().includes('BC') ? 0.040 : 0.050;
              updated.plannedDepthMm = Math.round(updated.plannedDepthM * 1000);
              updated.depthMm = updated.plannedDepthMm;
            }
          }
        }

        // Synchronize Planned Depth (m <-> mm)
        if (field === 'plannedDepthM') {
          if (value === '' || value === null || value === undefined) {
            updated.plannedDepthM = '';
            updated.plannedDepthMm = '';
            updated.depthMm = '';
          } else {
            const num = Number(value);
            updated.plannedDepthM = num;
            const mm = num <= 1 ? Math.round(num * 1000) : Math.round(num);
            updated.plannedDepthMm = mm;
            updated.depthMm = mm;
          }
        }

        // Synchronize Actual Depth (m <-> mm)
        if (field === 'actualDepthM') {
          if (value === '' || value === null || value === undefined) {
            updated.actualDepthM = '';
            updated.actualDepthMm = '';
          } else {
            const num = Number(value);
            updated.actualDepthM = num;
            const mm = num <= 1 ? Math.round(num * 1000) : Math.round(num);
            updated.actualDepthMm = mm;
          }
        }

        return updated;
      })
    );
  };

  // Add another work entry form (retains selected date from previous entry)
  const handleAddAnotherEntry = () => {
    const lastEntry = entries[entries.length - 1];
    const defaultDate = lastEntry?.workDate || new Date().toISOString().split('T')[0];
    const defaultAct = lastEntry?.activityId || activities[0]?._id || '';
    const newDraft = createEmptyDraft(defaultDate, defaultAct);
    setEntries((prev) => [...prev, newDraft]);
    setGlobalFormError(null);
  };

  // Handle removing an unsaved entry
  const handleConfirmRemoveEntry = () => {
    if (entryIndexToRemove === null) return;
    setEntries((prev) => prev.filter((_, idx) => idx !== entryIndexToRemove));
    setEntryIndexToRemove(null);
  };

  // Check intra-session overlaps before submitting to backend
  const validateIntraSessionOverlaps = (): string | null => {
    for (let i = 0; i < entries.length; i++) {
      const a = entries[i];
      if (a.fromChainageM === '' || a.toChainageM === '') continue;
      const aFrom = Number(a.fromChainageM);
      const aTo = Number(a.toChainageM);

      for (let j = i + 1; j < entries.length; j++) {
        const b = entries[j];
        if (b.fromChainageM === '' || b.toChainageM === '') continue;
        const bFrom = Number(b.fromChainageM);
        const bTo = Number(b.toChainageM);

        if (a.workDate === b.workDate && a.activityId === b.activityId && a.side === b.side) {
          const laneConflict =
            a.lane === b.lane || a.lane === 'F/L & S/L' || b.lane === 'F/L & S/L';

          if (laneConflict) {
            const maxFrom = Math.max(aFrom, bFrom);
            const minTo = Math.min(aTo, bTo);
            if (maxFrom < minTo) {
              return `Intra-Session Overlap: Entry ${i + 1} and Entry ${j + 1} conflict on ${a.workDate} (${a.side} ${a.lane}) between Ch. ${maxFrom}m and ${minTo}m.`;
            }
          }
        }
      }
    }
    return null;
  };

  // Ensures a Before-stage entry is persisted to backend and returns its _id
  const ensureEntrySaved = async (localId: string): Promise<string | null> => {
    const draft = entries.find((e) => e.localId === localId);
    if (!draft) return null;
    if (draft.savedEntryId) return draft.savedEntryId;

    if (!draft.workDate || !draft.activityId || draft.fromChainageM === '' || draft.toChainageM === '') {
      setGlobalFormError('Please fill in Work Date, Activity, and Chainages to enable photo upload.');
      return null;
    }

    const fromM = Number(draft.fromChainageM);
    const toM = Number(draft.toChainageM);
    if (fromM >= toM) {
      setGlobalFormError('To Chainage must be strictly greater than From Chainage.');
      return null;
    }
    if (fromM < 130560 || toM > 206220) {
      setGlobalFormError('Chainage values must lie within corridor (130560m - 206220m).');
      return null;
    }

    const lenM = toM - fromM;
    const widthM = draft.plannedWidthM !== undefined && draft.plannedWidthM !== '' ? Number(draft.plannedWidthM) : (draft.widthM !== '' ? Number(draft.widthM) : 3.5);
    const depthMm = draft.plannedDepthMm !== undefined && draft.plannedDepthMm !== '' ? Number(draft.plannedDepthMm) : (draft.depthMm !== '' ? Number(draft.depthMm) : null);
    const plannedQ = draft.plannedQty !== undefined && draft.plannedQty !== '' ? Number(draft.plannedQty) : 0;

    const payload: any = {
      projectId: project?._id,
      workDate: draft.workDate,
      activityId: draft.activityId,
      side: draft.side,
      lane: draft.lane,
      fromChainageM: fromM,
      toChainageM: toM,
      widthM,
      depthMm,
      plannedFromChainageM: fromM,
      plannedToChainageM: toM,
      plannedLengthM: lenM,
      plannedWidthM: widthM,
      plannedDepthMm: depthMm,
      plannedQty: plannedQ,
      plannedRemarks: draft.remarks.trim(),
      entryStage: 'BEFORE',
      status: 'PLANNED',
      achievedToday: 0,
      remarks: draft.remarks.trim(),
    };

    try {
      const res = await apiFetch('/api/work-entries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const newEntry = res?.data?.entry;
      if (newEntry?._id) {
        setEntries((prev) =>
          prev.map((e) =>
            e.localId === localId
              ? {
                  ...e,
                  savedEntryId: newEntry._id,
                  savedEntry: newEntry,
                  saveStatus: 'saved',
                  entryStage: 'BEFORE',
                  status: 'PLANNED',
                  plannedWidthM: widthM,
                  plannedDepthMm: depthMm ?? '',
                  plannedQty: plannedQ,
                  errorMessage: undefined,
                }
              : e
          )
        );
        onEntryCreatedOrUpdated();
        return newEntry._id;
      }
      return null;
    } catch (err: any) {
      setGlobalFormError(err.message || 'Failed to initialize entry record for photo upload.');
      return null;
    }
  };

  // EXPLICIT SAVE ACTION: Save Morning Planned Work (Persists to MongoDB with status: PLANNED)
  const handleSaveMorningPlan = async (e?: React.FormEvent): Promise<boolean> => {
    if (e) e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return false;
    }

    setGlobalFormError(null);
    setMorningSavedSuccess(null);

    // 1. Validate mandatory fields for morning plan
    for (let i = 0; i < entries.length; i++) {
      const draft = entries[i];
      if (!draft.workDate || !draft.activityId || draft.fromChainageM === '' || draft.toChainageM === '') {
        setGlobalFormError(`Entry ${i + 1}: Please fill in Work Date, Activity, Side, Lane, and Chainages.`);
        return false;
      }

      const fromM = Number(draft.fromChainageM);
      const toM = Number(draft.toChainageM);

      if (fromM >= toM) {
        setGlobalFormError(`Entry ${i + 1}: To Chainage (${toM}m) must be strictly greater than From Chainage (${fromM}m).`);
        return false;
      }

      if (fromM < 130560 || toM > 206220) {
        setGlobalFormError(`Entry ${i + 1}: Chainage values must lie within project corridor (130560m - 206220m).`);
        return false;
      }

      // Mandatory length confirmation check
      if (!draft.isLengthConfirmed) {
        setGlobalFormError(`Entry ${i + 1}: Please confirm the calculated planned work length (${Math.max(0, toM - fromM).toLocaleString()} m) before saving.`);
        return false;
      }

      const act = activities.find((a) => a._id === draft.activityId);
      const isCum = act?.unit === 'Cum';
      const isSqm = act?.unit === 'Sqm';
      const isNos = act?.unit === 'Nos.';

      // For Cum activities, Planned Depth is mandatory
      if (isCum) {
        const dM = draft.plannedDepthM !== undefined && draft.plannedDepthM !== ''
          ? Number(draft.plannedDepthM)
          : (draft.plannedDepthMm ? (draft.plannedDepthMm > 1 ? draft.plannedDepthMm / 1000 : draft.plannedDepthMm) : null);
        if (!dM || dM <= 0) {
          setGlobalFormError(`Entry ${i + 1}: Planned Depth (m) is required for ${act?.name || 'Cum activity'}.`);
          return false;
        }
      }

      // Mandatory Quantity confirmation check (for Sqm and Cum activities)
      if ((isSqm || isCum) && !draft.isQuantityConfirmed) {
        setGlobalFormError(`Entry ${i + 1}: Please confirm and accept the calculated planned quantity by ticking "Confirm and use calculated quantity".`);
        return false;
      }

      if (isNos) {
        const q = Number(draft.plannedQty);
        if (!q || q <= 0) {
          setGlobalFormError(`Entry ${i + 1}: Please enter a valid Planned Quantity for ${act?.name || 'activity'}.`);
          return false;
        }
      }
    }

    // 2. Intra-session overlap check
    const intraError = validateIntraSessionOverlaps();
    if (intraError) {
      setGlobalFormError(intraError);
      return false;
    }

    setIsSubmittingAll(true);

    try {
      const updatedEntries = [...entries];
      let anyFailed = false;

      for (let i = 0; i < updatedEntries.length; i++) {
        const draft = updatedEntries[i];
        const act = activities.find((a) => a._id === draft.activityId);
        const fromM = Number(draft.fromChainageM);
        const toM = Number(draft.toChainageM);
        const lenM = toM - fromM;
        const widthM = draft.plannedWidthM !== undefined && draft.plannedWidthM !== '' ? Number(draft.plannedWidthM) : (draft.widthM !== '' ? Number(draft.widthM) : 3.5);
        const isCum = act?.unit === 'Cum';
        const depthMm = isCum
          ? (draft.plannedDepthMm !== undefined && draft.plannedDepthMm !== '' ? Number(draft.plannedDepthMm) : (draft.depthMm !== '' ? Number(draft.depthMm) : 50))
          : null;
        const plannedDepthM = isCum
          ? (draft.plannedDepthM !== undefined && draft.plannedDepthM !== ''
              ? Number(draft.plannedDepthM)
              : (depthMm ? (depthMm > 1 ? depthMm / 1000 : depthMm) : null))
          : null;

        // Auto-compute plannedQty from confirmedQty or explicit value
        let plannedQty = draft.plannedQty !== undefined && draft.plannedQty !== '' ? Number(draft.plannedQty) : 0;
        if (plannedQty <= 0 && typeof draft.confirmedQty === 'number' && draft.confirmedQty > 0) {
          plannedQty = Number(draft.confirmedQty);
        }
        if (plannedQty <= 0 && lenM > 0 && widthM > 0) {
          if (act?.unit === 'Nos.') {
            plannedQty = 0;
          } else if (isCum) {
            const dM = plannedDepthM || (depthMm ? depthMm / 1000 : 0.050);
            plannedQty = Math.round(lenM * widthM * dM * 1000) / 1000;
          } else {
            plannedQty = Math.round(lenM * widthM * 100) / 100;
          }
        }

        const payload: any = {
          projectId: project?._id,
          workDate: draft.workDate,
          activityId: draft.activityId,
          side: draft.side,
          lane: draft.lane,
          fromChainageM: fromM,
          toChainageM: toM,
          widthM,
          depthMm,
          depthM: plannedDepthM,
          plannedFromChainageM: fromM,
          plannedToChainageM: toM,
          plannedLengthM: lenM,
          plannedWidthM: widthM,
          plannedDepthMm: depthMm,
          plannedDepthM,
          plannedQty,
          plannedRemarks: draft.remarks.trim(),
          entryStage: 'BEFORE',
          status: 'PLANNED',
          achievedToday: 0,
          remarks: draft.remarks.trim(),
        };

        if (!draft.savedEntryId) {
          try {
            const res = await apiFetch('/api/work-entries', {
              method: 'POST',
              body: JSON.stringify(payload),
            });

            const newEntry = res?.data?.entry;
            if (newEntry?._id) {
              updatedEntries[i] = {
                ...draft,
                savedEntryId: newEntry._id,
                savedEntry: newEntry,
                saveStatus: 'saved',
                entryStage: 'BEFORE',
                status: 'PLANNED',
                plannedWidthM: widthM,
                plannedDepthMm: depthMm ?? '',
                plannedQty,
                errorMessage: undefined,
              };
            }
          } catch (err: any) {
            anyFailed = true;
            updatedEntries[i] = {
              ...draft,
              saveStatus: 'error',
              errorMessage: err.message || 'Failed to save planned work.',
            };
          }
        } else {
          // Idempotent update
          try {
            const res = await apiFetch(`/api/work-entries/${draft.savedEntryId}`, {
              method: 'PUT',
              body: JSON.stringify({
                ...payload,
                editReason: 'Updated morning planned work parameters',
              }),
            });

            if (res?.data?.entry) {
              updatedEntries[i] = {
                ...draft,
                savedEntry: res.data.entry,
                saveStatus: 'saved',
                entryStage: 'BEFORE',
                status: 'PLANNED',
                plannedWidthM: widthM,
                plannedDepthMm: depthMm ?? '',
                plannedQty,
                errorMessage: undefined,
              };
            }
          } catch (err: any) {
            console.warn('Update plan warning:', err);
          }
        }
      }

      setEntries(updatedEntries);

      if (anyFailed) {
        setGlobalFormError(
          'Some plans could not be saved due to validation or overlap conflicts. Please review highlighted entries.'
        );
        return false;
      } else {
        onEntryCreatedOrUpdated();
        setMorningSavedSuccess(
          'Morning Planned Work saved successfully! The plan is registered in MongoDB with status PLANNED. You can close this form now and return in the evening, or click below to enter actual work.'
        );
        return true;
      }
    } catch (err: any) {
      setGlobalFormError(err.message || 'Failed to save planned work.');
      return false;
    } finally {
      setIsSubmittingAll(false);
    }
  };

  // STEP 1 -> STEP 2: Transition from Page 1 (Before) to Page 2 (After)
  const handleProceedToAfterStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    setGlobalFormError(null);

    // Verify mandatory chainage length confirmation before proceeding
    const unconfirmedLength = entries.find((draft) => !draft.isLengthConfirmed);
    if (unconfirmedLength) {
      setGlobalFormError('Please confirm the calculated planned work length before proceeding to evening actual work.');
      return;
    }

    // Verify mandatory quantity confirmation before proceeding
    const unconfirmedQty = entries.find((draft) => {
      const act = activities.find((a) => a._id === draft.activityId);
      const isSqmOrCum = act ? act.unit === 'Sqm' || act.unit === 'Cum' : true;
      return isSqmOrCum && !draft.isQuantityConfirmed;
    });
    if (unconfirmedQty) {
      setGlobalFormError('Please confirm and accept the calculated planned quantity by ticking "Confirm and use calculated quantity" before proceeding.');
      return;
    }

    // Save morning plan first if any entry is not yet saved
    const hasUnsaved = entries.some((e) => !e.savedEntryId);
    if (hasUnsaved) {
      const ok = await handleSaveMorningPlan();
      if (!ok) return;
    }

    // Advance to Step 2
    setCurrentStep(2);
    entries.forEach((e) => {
      if (e.savedEntryId) {
        fetchPhotosForEntry(e.localId, e.savedEntryId);
      }
    });
  };

  // STEP 2: Save & Finalize Completed Work Entries
  const handleFinalizeAllEntries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    setGlobalFormError(null);

    // Validate completed dimensions on Page 2
    for (let i = 0; i < entries.length; i++) {
      const draft = entries[i];
      const act = activities.find((a) => a._id === draft.activityId);
      const requiresWidth = act ? act.unit !== 'Nos.' : true;
      const requiresDepth = act ? Boolean(act.requiresDepth) : false;

      const actualQty = draft.actualAchievedQty !== undefined && draft.actualAchievedQty !== ''
        ? Number(draft.actualAchievedQty)
        : (draft.achievedToday !== '' ? Number(draft.achievedToday) : -1);

      if (actualQty < 0) {
        setGlobalFormError(`Entry ${i + 1}: Please enter a valid non-negative Achieved Quantity.`);
        return;
      }

      const actualWidth = draft.actualWidthM !== undefined && draft.actualWidthM !== ''
        ? Number(draft.actualWidthM)
        : (draft.widthM !== '' ? Number(draft.widthM) : 3.5);

      if (requiresWidth && actualWidth <= 0) {
        setGlobalFormError(`Entry ${i + 1}: Actual Width (m) is mandatory and must be greater than zero.`);
        return;
      }

      const actualDepth = draft.actualDepthMm !== undefined && draft.actualDepthMm !== ''
        ? Number(draft.actualDepthMm)
        : (draft.actualDepthM !== undefined && draft.actualDepthM !== '' ? Math.round(Number(draft.actualDepthM) * 1000) : (draft.depthMm !== '' ? Number(draft.depthMm) : null));

      if (requiresDepth && (!actualDepth || actualDepth <= 0)) {
        setGlobalFormError(`Entry ${i + 1}: Actual Depth (m) is mandatory for ${act?.name}.`);
        return;
      }
    }

    // Edit Reason validation if editing an already COMPLETED entry
    if (isEditing && entries[0]?.entryStage === 'COMPLETED' && (!editReason || editReason.trim().length < 5)) {
      setGlobalFormError('A valid reason for modification (at least 5 characters) is mandatory.');
      return;
    }

    setIsSubmittingAll(true);

    try {
      let anyFailed = false;
      const updatedEntries = [...entries];

      for (let i = 0; i < updatedEntries.length; i++) {
        const draft = updatedEntries[i];
        if (!draft.savedEntryId) continue;

        const act = activities.find((a) => a._id === draft.activityId);
        const requiresWidth = act ? act.unit !== 'Nos.' : true;
        const requiresDepth = act ? Boolean(act.requiresDepth) : false;

        const actualFrom = draft.actualFromChainageM !== undefined && draft.actualFromChainageM !== ''
          ? Number(draft.actualFromChainageM)
          : Number(draft.fromChainageM);
        const actualTo = draft.actualToChainageM !== undefined && draft.actualToChainageM !== ''
          ? Number(draft.actualToChainageM)
          : Number(draft.toChainageM);
        const actualWidth = draft.actualWidthM !== undefined && draft.actualWidthM !== ''
          ? Number(draft.actualWidthM)
          : (draft.widthM !== '' ? Number(draft.widthM) : 3.5);
        const actualDepth = draft.actualDepthMm !== undefined && draft.actualDepthMm !== ''
          ? Number(draft.actualDepthMm)
          : (draft.actualDepthM !== undefined && draft.actualDepthM !== '' ? Math.round(Number(draft.actualDepthM) * 1000) : (draft.depthMm !== '' ? Number(draft.depthMm) : null));
        const actualDepthM = draft.actualDepthM !== undefined && draft.actualDepthM !== ''
          ? Number(draft.actualDepthM)
          : (actualDepth ? (actualDepth > 1 ? actualDepth / 1000 : actualDepth) : null);
        const actualQty = Number(draft.actualAchievedQty !== undefined && draft.actualAchievedQty !== ''
          ? draft.actualAchievedQty
          : draft.achievedToday);

        const payload: any = {
          entryStage: 'COMPLETED',
          achievedToday: actualQty,
          actualAchievedQty: actualQty,
          actualFromChainageM: actualFrom,
          actualToChainageM: actualTo,
          actualLengthM: Math.max(0, actualTo - actualFrom),
          actualWidthM: actualWidth,
          actualDepthMm: actualDepth,
          actualDepthM,
          depthM: actualDepthM,
          actualRemarks: (draft.actualRemarks || draft.remarks || '').trim(),
          remarks: (draft.remarks || '').trim(),
          editReason: editReason.trim() || 'Evening actual execution recording for morning plan',
        };

        if (requiresWidth) payload.widthM = actualWidth;
        if (requiresDepth && actualDepth !== null) {
          payload.depthMm = actualDepth;
          payload.depthM = actualDepthM;
        }

        try {
          const res = await apiFetch(`/api/work-entries/${draft.savedEntryId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });

          const finalized = res?.data?.entry;
          if (finalized) {
            updatedEntries[i] = {
              ...draft,
              savedEntry: finalized,
              entryStage: 'COMPLETED',
              status: finalized.status,
              achievedToday: finalized.achievedToday,
              actualAchievedQty: finalized.actualAchievedQty,
              pendingQty: finalized.pendingQty,
              achievementPercent: finalized.achievementPercent,
              saveStatus: 'saved',
              errorMessage: undefined,
            };
          }
        } catch (err: any) {
          anyFailed = true;
          updatedEntries[i] = {
            ...draft,
            saveStatus: 'error',
            errorMessage: err.message || 'Failed to finalize work entry.',
          };
        }
      }

      setEntries(updatedEntries);

      if (anyFailed) {
        setGlobalFormError('Some entries could not be finalized. Please review errors and retry.');
      } else {
        onEntryCreatedOrUpdated();
        onClose();
      }
    } catch (err: any) {
      setGlobalFormError(err.message || 'Failed to finalize work entries.');
    } finally {
      setIsSubmittingAll(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-[#0A101D] border border-white/15 rounded-2xl shadow-2xl shadow-black/90 flex flex-col text-white font-sans overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10 bg-[#060D17]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#00E599]/15 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
              <HardHat className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                {currentStep === 1
                  ? isEditing
                    ? `Edit Morning Planned Work Details (${entries[0]?.workDate || ''})`
                    : `Step 1 – Morning Planned Work Entry (${entries.length} ${entries.length === 1 ? 'Location' : 'Locations'})`
                  : `Step 2 – Evening Actual Work Entry (${entries.length} ${entries.length === 1 ? 'Location' : 'Locations'})`}
              </h3>
              <p className="text-xs text-slate-400">
                {currentStep === 1
                  ? 'Record planned corridor locations, dimensions, and upload morning before-work photo evidence'
                  : 'Record actual executed chainage, dimensions, achieved quantity, and evening after-work photo evidence'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Indicators */}
            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold mr-2">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentStep === 1 ? 'bg-[#00E599] text-black font-bold shadow-xs' : 'bg-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <span>1. Before Work ({entries.length})</span>
              </button>
              <span className="text-slate-600">→</span>
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentStep === 2 ? 'bg-[#00E599] text-black font-bold shadow-xs' : 'bg-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <span>2. After Work ({entries.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {globalFormError && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{globalFormError}</div>
            </div>
          )}

          {/* =========================================================================
              PAGE 1: BEFORE WORK ENTRY
              ========================================================================= */}
          {currentStep === 1 && (
            <form onSubmit={handleProceedToAfterStage} className="space-y-6">
              {entries.map((draft, index) => {
                const selectedActivity = activities.find((a) => a._id === draft.activityId);
                const calcLength =
                  typeof draft.fromChainageM === 'number' &&
                  typeof draft.toChainageM === 'number' &&
                  draft.toChainageM > draft.fromChainageM
                    ? draft.toChainageM - draft.fromChainageM
                    : 0;

                return (
                  <div
                    key={draft.localId}
                    data-entry-card={index + 1}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                      draft.saveStatus === 'error'
                        ? 'bg-rose-950/20 border-rose-500/50 shadow-lg shadow-rose-900/10'
                        : draft.savedEntryId
                        ? 'bg-emerald-950/15 border-emerald-500/30'
                        : 'bg-[#0E1524] border-white/10 shadow-lg shadow-black/40'
                    }`}
                  >
                    {/* Entry Card Header */}
                    <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-white/10">
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-lg bg-[#00E599]/20 border border-[#00E599]/40 text-[#00E599] font-mono font-bold text-xs uppercase tracking-wider">
                          Entry {index + 1}
                        </span>
                        <h4 className="text-sm font-bold text-white">
                          {selectedActivity ? selectedActivity.name : 'Work Location'}
                        </h4>
                        {draft.savedEntryId && (
                          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[11px] font-semibold">
                            <Check className="w-3 h-3 text-[#00E599]" /> Registered (ID: #{draft.savedEntryId.slice(-6)})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {entries.length > 1 && !isEditing && (
                          <button
                            type="button"
                            onClick={() => setEntryIndexToRemove(index)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Entry Error Alert */}
                    {draft.errorMessage && (
                      <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{draft.errorMessage}</span>
                      </div>
                    )}

                    {/* Page 1 Form Grid: Location & Activity */}
                    <div className="space-y-4">
                      {/* Row 1: Date & Activity */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Work Date *
                          </label>
                          <input
                            type="date"
                            value={draft.workDate}
                            onChange={(e) => updateDraftField(draft.localId, 'workDate', e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Maintenance Activity *
                          </label>
                          <select
                            value={draft.activityId}
                            onChange={(e) => updateDraftField(draft.localId, 'activityId', e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599]"
                          >
                            {activities.map((a) => (
                              <option key={a._id} value={a._id} className="bg-slate-900 text-white">
                                {a.name} ({a.unit})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Row 2: Side & Lane */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Carriageway Side *
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => updateDraftField(draft.localId, 'side', 'LHS')}
                              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                draft.side === 'LHS'
                                  ? 'bg-[#00E599] text-black border-[#00E599]'
                                  : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'
                              }`}
                            >
                              LHS (Left Hand)
                            </button>
                            <button
                              type="button"
                              onClick={() => updateDraftField(draft.localId, 'side', 'RHS')}
                              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                draft.side === 'RHS'
                                  ? 'bg-[#00E599] text-black border-[#00E599]'
                                  : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'
                              }`}
                            >
                              RHS (Right Hand)
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Physical Lane *
                          </label>
                          <select
                            value={draft.lane}
                            onChange={(e) => updateDraftField(draft.localId, 'lane', e.target.value)}
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599]"
                          >
                            <option value="F/L" className="bg-slate-900">Fast Lane (F/L)</option>
                            <option value="S/L" className="bg-slate-900">Slow Lane (S/L)</option>
                            <option value="F/L & S/L" className="bg-slate-900">Both Lanes (F/L & S/L)</option>
                          </select>
                        </div>
                      </div>

                      {/* Row 3: Chainage Boundaries & Mandatory Length Confirmation */}
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                            <Ruler className="w-4 h-4 text-[#00E599]" /> Chainage Boundaries (Meters)
                          </span>
                          <span className="text-slate-400">
                            Calculated Length: <strong className="text-white font-mono">{calcLength > 0 ? `${calcLength.toLocaleString()} m` : '0 m'}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              From Chainage (m) *{' '}
                              {draft.fromChainageM !== '' && (
                                <span className="text-cyan-400 font-mono">
                                  ({formatChainagePlus(Number(draft.fromChainageM) / 1000)})
                                </span>
                              )}
                            </label>
                            <input
                              type="number"
                              id={`fromChainage-${draft.localId}`}
                              value={draft.fromChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'fromChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              placeholder="e.g. 161000"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              To Chainage (m) *{' '}
                              {draft.toChainageM !== '' && (
                                <span className="text-cyan-400 font-mono">
                                  ({formatChainagePlus(Number(draft.toChainageM) / 1000)})
                                </span>
                              )}
                            </label>
                            <input
                              type="number"
                              id={`toChainage-${draft.localId}`}
                              value={draft.toChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'toChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              placeholder="e.g. 162000"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                            />
                          </div>
                        </div>

                        {/* Reverse / Invalid Chainage Alert */}
                        {draft.fromChainageM !== '' && draft.toChainageM !== '' && Number(draft.toChainageM) <= Number(draft.fromChainageM) && (
                          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                            <span>
                              <strong>Invalid Chainage Extents:</strong> To Chainage ({draft.toChainageM}m) must be strictly greater than From Chainage ({draft.fromChainageM}m).
                            </span>
                          </div>
                        )}

                        {/* Mandatory Chainage Length Confirmation Dialog */}
                        {calcLength > 0 && !draft.isLengthConfirmed && (
                          <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/15 to-amber-600/5 border-2 border-amber-500/40 space-y-3.5 shadow-lg animate-fade-in">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                                <AlertTriangle className="w-4 h-4 text-amber-400" />
                                <span>Confirm Planned Work Length</span>
                              </div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wide">
                                Confirmation Required
                              </span>
                            </div>

                            <div className="bg-black/50 rounded-lg p-3 border border-white/10 space-y-1.5 font-mono">
                              <div className="flex items-baseline justify-between">
                                <span className="text-xs text-slate-400 font-sans">Calculated Length:</span>
                                <span className="text-base sm:text-lg font-extrabold text-white">
                                  {calcLength.toLocaleString()} m
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-400 font-sans">Corridor Extents:</span>
                                <span className="text-cyan-300 font-bold">
                                  From {formatChainagePlus(Number(draft.fromChainageM) / 1000)} → To {formatChainagePlus(Number(draft.toChainageM) / 1000)}
                                </span>
                              </div>
                            </div>

                            <p className="text-xs text-slate-200 font-medium">
                              Is this the correct planned work length?
                            </p>

                            <div className="flex items-center gap-2.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  updateDraftField(draft.localId, 'isLengthConfirmed', true);
                                  updateDraftField(draft.localId, 'confirmedLengthM', calcLength);
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#00E599] to-emerald-500 hover:from-[#00c985] hover:to-emerald-600 text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-all"
                              >
                                <Check className="w-4 h-4" />
                                <span>Confirm Length</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const toEl = document.getElementById(`toChainage-${draft.localId}`);
                                  if (toEl) {
                                    toEl.focus();
                                    (toEl as HTMLInputElement).select();
                                  }
                                }}
                                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                                <span>Edit Chainage</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Confirmed State Banner */}
                        {calcLength > 0 && draft.isLengthConfirmed && (
                          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs animate-fade-in">
                            <div className="flex items-center gap-2 text-emerald-400 font-mono">
                              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                              <span>
                                <strong className="text-white">Confirmed Length:</strong> {calcLength.toLocaleString()} m (From {formatChainagePlus(Number(draft.fromChainageM) / 1000)} → To {formatChainagePlus(Number(draft.toChainageM) / 1000)})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                updateDraftField(draft.localId, 'isLengthConfirmed', false);
                                updateDraftField(draft.localId, 'isQuantityConfirmed', false);
                                updateDraftField(draft.localId, 'confirmedQty', null);
                                updateDraftField(draft.localId, 'plannedQty', '');
                                const toEl = document.getElementById(`toChainage-${draft.localId}`);
                                if (toEl) {
                                  toEl.focus();
                                  (toEl as HTMLInputElement).select();
                                }
                              }}
                              className="text-[11px] font-sans font-medium text-slate-400 hover:text-white underline cursor-pointer shrink-0"
                            >
                              Edit Chainage
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Row 3b: Morning Planned Work Dimensions & Quantity */}
                      {selectedActivity && (() => {
                        const actUnit = selectedActivity?.unit || 'Sqm';
                        const isCum = actUnit === 'Cum';
                        const isSqm = actUnit === 'Sqm';
                        const isNos = actUnit === 'Nos.';

                        const currentWidth = typeof draft.plannedWidthM === 'number' && draft.plannedWidthM > 0
                          ? draft.plannedWidthM
                          : (typeof draft.widthM === 'number' && draft.widthM > 0 ? draft.widthM : 3.5);

                        const currentDepthM = typeof draft.plannedDepthM === 'number' && draft.plannedDepthM > 0
                          ? draft.plannedDepthM
                          : (typeof draft.plannedDepthMm === 'number' && draft.plannedDepthMm > 0
                            ? (draft.plannedDepthMm > 1 ? draft.plannedDepthMm / 1000 : draft.plannedDepthMm)
                            : (isCum ? (selectedActivity.name.toUpperCase().includes('BC') ? 0.040 : 0.050) : null));

                        let autoCalculatedQty: number | null = null;
                        if (calcLength > 0 && currentWidth > 0) {
                          if (isSqm) {
                            autoCalculatedQty = Math.round(calcLength * currentWidth * 100) / 100;
                          } else if (isCum && currentDepthM !== null && currentDepthM > 0) {
                            autoCalculatedQty = Math.round(calcLength * currentWidth * currentDepthM * 1000) / 1000;
                          }
                        }

                        // Determine approved depth pills for Cum activities
                        const approvedDepths = selectedActivity.name.toUpperCase().includes('BC')
                          ? [0.040, 0.050, 0.055, 0.060]
                          : (selectedActivity.allowedDepthsMm?.length
                              ? selectedActivity.allowedDepthsMm.map((mm: number) => mm / 1000)
                              : [0.050, 0.055, 0.060]);

                        return (
                          <div className="p-3.5 rounded-xl bg-blue-950/20 border border-blue-500/30 space-y-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-blue-300 flex items-center gap-1.5">
                                <Layers className="w-4 h-4 text-blue-400" /> Planned Parameters (Morning Plan)
                              </span>
                              <span className="text-blue-400 font-mono text-[11px] font-bold">
                                Status: PLANNED
                              </span>
                            </div>

                            <div className={`grid grid-cols-1 ${isCum ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                              {/* Planned Width */}
                              <div>
                                <label className="block text-[11px] text-slate-300 mb-1">
                                  Planned Width (m) *
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={draft.plannedWidthM !== undefined && draft.plannedWidthM !== '' ? draft.plannedWidthM : (draft.widthM !== '' ? draft.widthM : 3.5)}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? '' : Number(e.target.value);
                                    updateDraftField(draft.localId, 'plannedWidthM', val);
                                    updateDraftField(draft.localId, 'widthM', val);
                                  }}
                                  placeholder="3.5"
                                  className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                                />
                              </div>

                              {/* Planned Depth (m) - ONLY RENDERED FOR CUM ACTIVITIES (Hidden completely for Sqm/Nos) */}
                              {isCum && (
                                <div>
                                  <label className="block text-[11px] text-slate-300 mb-1">
                                    Planned Depth (m) *
                                  </label>
                                  <input
                                    type="number"
                                    step="0.001"
                                    min={0.010}
                                    max={0.200}
                                    value={draft.plannedDepthM !== undefined && draft.plannedDepthM !== '' ? draft.plannedDepthM : (draft.plannedDepthMm ? (draft.plannedDepthMm > 1 ? draft.plannedDepthMm / 1000 : draft.plannedDepthMm) : '')}
                                    onChange={(e) => {
                                      const val = e.target.value === '' ? '' : Number(e.target.value);
                                      updateDraftField(draft.localId, 'plannedDepthM', val);
                                    }}
                                    placeholder={approvedDepths[0]?.toFixed(3) || '0.050'}
                                    className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                                  />

                                  {/* Approved Depth Pills in Metres */}
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                    <span className="text-[10px] text-slate-400 font-mono">Approved:</span>
                                    {approvedDepths.map((mVal: number) => {
                                      const currentD = Number(draft.plannedDepthM || (draft.plannedDepthMm ? (draft.plannedDepthMm > 1 ? draft.plannedDepthMm / 1000 : draft.plannedDepthMm) : 0));
                                      const isSelected = Math.abs(currentD - mVal) < 0.0001;
                                      return (
                                        <button
                                          key={mVal}
                                          type="button"
                                          onClick={() => updateDraftField(draft.localId, 'plannedDepthM', mVal)}
                                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${
                                            isSelected
                                              ? 'bg-[#00E599] text-black border border-[#00E599]'
                                              : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                                          }`}
                                        >
                                          {mVal.toFixed(3)} m
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Planned Quantity */}
                              <div>
                                <label className="block text-[11px] text-slate-300 mb-1">
                                  Planned Quantity ({selectedActivity.unit}) *
                                </label>
                                {isNos ? (
                                  <input
                                    type="number"
                                    step="1"
                                    min="1"
                                    value={draft.plannedQty !== undefined && draft.plannedQty !== '' ? draft.plannedQty : ''}
                                    onChange={(e) =>
                                      updateDraftField(
                                        draft.localId,
                                        'plannedQty',
                                        e.target.value === '' ? '' : Math.round(Number(e.target.value))
                                      )
                                    }
                                    placeholder="Enter units (e.g. 50)"
                                    className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                                  />
                                ) : (
                                  <div>
                                    <input
                                      type="text"
                                      readOnly
                                      value={
                                        autoCalculatedQty !== null
                                          ? autoCalculatedQty.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: isCum ? 3 : 2 })
                                          : (draft.plannedQty !== '' ? String(draft.plannedQty) : '')
                                      }
                                      placeholder="Auto-calculated"
                                      className={`w-full px-3 py-2 bg-[#141C2B] border rounded-xl text-sm font-mono transition-colors ${
                                        draft.isQuantityConfirmed
                                          ? 'border-[#00E599] text-[#00E599] font-bold bg-[#00E599]/10'
                                          : 'border-white/15 text-slate-200 cursor-not-allowed'
                                      }`}
                                    />

                                    {/* Confirmation Checkbox directly below Planned Quantity */}
                                    <div className="mt-2 flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        id={`confirm-qty-${draft.localId}`}
                                        checked={Boolean(draft.isQuantityConfirmed)}
                                        disabled={autoCalculatedQty === null || autoCalculatedQty <= 0}
                                        onChange={(e) => {
                                          const checked = e.target.checked;
                                          if (checked) {
                                            if (autoCalculatedQty !== null && autoCalculatedQty > 0) {
                                              updateDraftField(draft.localId, 'isQuantityConfirmed', true);
                                              updateDraftField(draft.localId, 'confirmedQty', autoCalculatedQty);
                                              updateDraftField(draft.localId, 'plannedQty', autoCalculatedQty);
                                            }
                                          } else {
                                            updateDraftField(draft.localId, 'isQuantityConfirmed', false);
                                            updateDraftField(draft.localId, 'confirmedQty', null);
                                            updateDraftField(draft.localId, 'plannedQty', '');
                                          }
                                        }}
                                        className="w-4 h-4 rounded text-[#00E599] bg-[#141C2B] border-white/20 focus:ring-[#00E599] focus:ring-offset-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                      />
                                      <label
                                        htmlFor={`confirm-qty-${draft.localId}`}
                                        className={`text-xs cursor-pointer select-none transition-colors ${
                                          draft.isQuantityConfirmed
                                            ? 'text-[#00E599] font-semibold'
                                            : (autoCalculatedQty !== null ? 'text-slate-300 hover:text-white' : 'text-slate-500 cursor-not-allowed')
                                        }`}
                                      >
                                        Confirm and use calculated quantity
                                      </label>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Remarks */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                          Remarks / Pre-Work Observations
                        </label>
                        <input
                          type="text"
                          value={draft.remarks}
                          onChange={(e) => updateDraftField(draft.localId, 'remarks', e.target.value)}
                          placeholder="Optional notes regarding surface condition, traffic diversions..."
                          className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599]"
                        />
                      </div>

                      {/* BEFORE WORK PHOTO UPLOAD SECTION ON PAGE 1 */}
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Camera className="w-4 h-4 text-[#00E599]" />
                            <span className="text-xs font-bold text-white uppercase tracking-wider">
                              Before Work Photos & Evidence Category
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            Capture photographic proof before commencing operations
                          </span>
                        </div>

                        <PhotoSection
                          stage="BEFORE"
                          entryId={draft.savedEntryId || ''}
                          activityName={selectedActivity?.name}
                          activityCode={selectedActivity?.code}
                          photos={draft.photos || []}
                          verification={draft.verificationStatus?.before || defaultStageVerification}
                          onPhotosUpdated={() => {
                            if (draft.savedEntryId) {
                              fetchPhotosForEntry(draft.localId, draft.savedEntryId);
                              onEntryCreatedOrUpdated();
                            }
                          }}
                          onEnsureEntryId={() => ensureEntrySaved(draft.localId)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Add Another Work Entry Button */}
              {!isEditing && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleAddAnotherEntry}
                    className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-[#00E599]/40 hover:border-[#00E599] bg-[#00E599]/5 hover:bg-[#00E599]/10 text-[#00E599] font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm hover:shadow-[#00E599]/10"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>+ Add Another Work Entry (Same Session / Date)</span>
                  </button>
                  <p className="text-[11px] text-slate-500 text-center mt-2">
                    Enter different locations, activities, or lanes completed on this date without closing the session.
                  </p>
                </div>
              )}

              {/* Morning Plan Saved Success Notice */}
              {morningSavedSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#00E599] shrink-0" />
                    <span>{morningSavedSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMorningSavedSuccess(null)}
                    className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Action Buttons for Page 1 */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  {entries.length} {entries.length === 1 ? 'work plan configured' : 'work plans configured'}
                </span>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Done / Close
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveMorningPlan}
                    disabled={isSubmittingAll}
                    className="px-5 py-2.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/40 text-blue-300 border border-blue-500/40 font-bold text-sm tracking-wide transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingAll ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                        <span>Saving Plan...</span>
                      </>
                    ) : (
                      <>
                        <span>💾 Save Planned Work (Morning)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmittingAll}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-extrabold text-sm tracking-wide transition-all shadow-lg shadow-[#00E599]/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>Enter Evening Actual Work →</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* =========================================================================
              PAGE 2: AFTER WORK ENTRY & COMPLETED DETAILS
              ========================================================================= */}
          {currentStep === 2 && (
            <form onSubmit={handleFinalizeAllEntries} className="space-y-6">
              {entries.map((draft, index) => {
                const selectedActivity = activities.find((a) => a._id === draft.activityId);
                const requiresWidth = selectedActivity ? selectedActivity.unit !== 'Nos.' : true;
                const requiresDepth = selectedActivity ? Boolean(selectedActivity.requiresDepth) : false;
                const calcLength =
                  typeof draft.fromChainageM === 'number' &&
                  typeof draft.toChainageM === 'number' &&
                  draft.toChainageM > draft.fromChainageM
                    ? draft.toChainageM - draft.fromChainageM
                    : 0;

                return (
                  <div
                    key={draft.localId}
                    data-entry-card={index + 1}
                    className="p-4 sm:p-5 rounded-2xl bg-[#0E1524] border border-white/10 space-y-4 shadow-lg shadow-black/40"
                  >
                    {/* 1. Locked Morning Planned Reference Card */}
                    <div className="p-4 rounded-xl bg-blue-950/25 border border-blue-500/35 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-blue-500/20 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold text-[10px] uppercase font-mono tracking-wider">
                            📋 Morning Planned Work (Reference - Locked)
                          </span>
                          <span className="font-bold text-white text-sm">
                            {selectedActivity ? selectedActivity.name : 'Work Plan'}
                          </span>
                        </div>
                        {draft.savedEntryId && (
                          <span className="font-mono text-[11px] text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                            Entry ID: #{draft.savedEntryId.slice(-6)}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans font-semibold">Location:</span>
                          <span className="text-white font-bold">{draft.workDate} &bull; {draft.side} &bull; {draft.lane}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans font-semibold">Planned Stretch:</span>
                          <span className="text-cyan-300 font-bold">
                            Ch. {draft.plannedFromChainageM !== '' && draft.plannedFromChainageM !== undefined ? (Number(draft.plannedFromChainageM) / 1000).toFixed(3) : (Number(draft.fromChainageM) / 1000).toFixed(3)} → {draft.plannedToChainageM !== '' && draft.plannedToChainageM !== undefined ? (Number(draft.plannedToChainageM) / 1000).toFixed(3) : (Number(draft.toChainageM) / 1000).toFixed(3)} ({draft.plannedLengthM || calcLength}m)
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans font-semibold">Planned Dimensions:</span>
                          <span className="text-slate-200">
                            W: {draft.plannedWidthM || draft.widthM || 3.5}m | D: {draft.plannedDepthM ? `${Number(draft.plannedDepthM).toFixed(3)}m` : (draft.plannedDepthMm ? `${(draft.plannedDepthMm > 1 ? Number(draft.plannedDepthMm) / 1000 : Number(draft.plannedDepthMm)).toFixed(3)}m` : 'N/A')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block font-sans font-semibold">Planned Target:</span>
                          <span className="text-[#00E599] font-bold text-sm">
                            {draft.plannedQty || calcLength * (Number(draft.plannedWidthM || draft.widthM || 3.5))} {selectedActivity?.unit}
                          </span>
                        </div>
                      </div>

                      {draft.remarks && (
                        <div className="text-[11px] italic text-slate-400 bg-black/20 p-2 rounded-lg">
                          Morning Note: {draft.remarks}
                        </div>
                      )}
                    </div>

                    {/* Entry Error Alert */}
                    {draft.errorMessage && (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{draft.errorMessage}</span>
                      </div>
                    )}

                    {/* 2. Evening Actual Execution Fields */}
                    <div className="space-y-4 pt-1">
                      <div className="flex items-center gap-2">
                        <HardHat className="w-4 h-4 text-[#00E599]" />
                        <h5 className="text-xs font-bold text-white uppercase tracking-wider">
                          Evening Actual Work Execution
                        </h5>
                      </div>

                      {/* Actual Chainage Span */}
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                            <Ruler className="w-4 h-4 text-[#00E599]" /> Actual Executed Chainage (Meters)
                          </span>
                          <span className="text-slate-400">
                            Actual Length: <strong className="text-white font-mono">
                              {Math.max(
                                0,
                                Number(draft.actualToChainageM !== '' && draft.actualToChainageM !== undefined ? draft.actualToChainageM : draft.toChainageM) -
                                Number(draft.actualFromChainageM !== '' && draft.actualFromChainageM !== undefined ? draft.actualFromChainageM : draft.fromChainageM)
                              )} m
                            </strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Actual From Chainage (m) *{' '}
                              <span className="text-cyan-400 font-mono">
                                ({formatChainagePlus(Number(draft.actualFromChainageM !== '' && draft.actualFromChainageM !== undefined ? draft.actualFromChainageM : draft.fromChainageM) / 1000)})
                              </span>
                            </label>
                            <input
                              type="number"
                              value={draft.actualFromChainageM !== undefined && draft.actualFromChainageM !== '' ? draft.actualFromChainageM : draft.fromChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'actualFromChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              placeholder="e.g. 174000"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Actual To Chainage (m) *{' '}
                              <span className="text-cyan-400 font-mono">
                                ({formatChainagePlus(Number(draft.actualToChainageM !== '' && draft.actualToChainageM !== undefined ? draft.actualToChainageM : draft.toChainageM) / 1000)})
                              </span>
                            </label>
                            <input
                              type="number"
                              value={draft.actualToChainageM !== undefined && draft.actualToChainageM !== '' ? draft.actualToChainageM : draft.toChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'actualToChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              placeholder="e.g. 174700"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Actual Dimensions: Width, Depth, Achieved Quantity */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {/* Actual Width */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Actual Width (m) {requiresWidth ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={draft.actualWidthM !== undefined && draft.actualWidthM !== '' ? draft.actualWidthM : (draft.widthM !== '' ? draft.widthM : 3.5)}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Number(e.target.value);
                              updateDraftField(draft.localId, 'actualWidthM', val);
                              updateDraftField(draft.localId, 'widthM', val);
                            }}
                            disabled={!requiresWidth}
                            placeholder={requiresWidth ? 'e.g. 3.5' : 'N/A (Nos.)'}
                            required={requiresWidth}
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-40"
                          />
                        </div>

                        {/* Actual Depth (m) */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Actual Depth (m) {requiresDepth ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="number"
                            step="0.001"
                            min={0.010}
                            max={0.200}
                            value={draft.actualDepthM !== undefined && draft.actualDepthM !== '' ? draft.actualDepthM : (draft.actualDepthMm ? (draft.actualDepthMm > 1 ? draft.actualDepthMm / 1000 : draft.actualDepthMm) : '')}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Number(e.target.value);
                              updateDraftField(draft.localId, 'actualDepthM', val);
                            }}
                            disabled={!requiresDepth}
                            placeholder={
                              selectedActivity?.allowedDepthsMm?.length
                                ? selectedActivity.allowedDepthsMm.map((mm: number) => (mm / 1000).toFixed(3)).join(' / ')
                                : '0.050'
                            }
                            required={requiresDepth}
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-40"
                          />

                          {/* Quick Select Depth Pills in Metres for Evening Stage */}
                          {requiresDepth && selectedActivity?.allowedDepthsMm?.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-[10px] text-slate-400 font-mono">Approved:</span>
                              {selectedActivity.allowedDepthsMm.map((mm: number) => {
                                const mVal = mm / 1000;
                                const currentD = Number(draft.actualDepthM || (draft.actualDepthMm ? (draft.actualDepthMm > 1 ? draft.actualDepthMm / 1000 : draft.actualDepthMm) : 0));
                                const isSelected = Math.abs(currentD - mVal) < 0.0001;
                                return (
                                  <button
                                    key={mm}
                                    type="button"
                                    onClick={() => updateDraftField(draft.localId, 'actualDepthM', mVal)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#00E599] text-black border border-[#00E599]'
                                        : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                                    }`}
                                  >
                                    {mVal.toFixed(3)} m
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Actual Achieved Quantity */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Actual Achieved Qty ({selectedActivity?.unit || 'Qty'}) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={draft.actualAchievedQty !== undefined && draft.actualAchievedQty !== '' ? draft.actualAchievedQty : draft.achievedToday}
                            onChange={(e) => {
                              const val = e.target.value === '' ? '' : Number(e.target.value);
                              updateDraftField(draft.localId, 'actualAchievedQty', val);
                              updateDraftField(draft.localId, 'achievedToday', val);
                            }}
                            placeholder="e.g. 2450"
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                          />
                        </div>
                      </div>

                      {/* Live Planned vs Actual Execution Comparison Preview */}
                      <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center font-mono">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Planned Qty</span>
                          <span className="text-white font-bold text-sm">
                            {draft.plannedQty || '—'} {selectedActivity?.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Actual Achieved</span>
                          <span className="text-[#00E599] font-bold text-sm">
                            {draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : (draft.achievedToday !== '' ? draft.achievedToday : '0')} {selectedActivity?.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Pending / Balance</span>
                          <span className="text-amber-300 font-bold text-sm">
                            {Math.max(0, (Number(draft.plannedQty) || 0) - (Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0))} {selectedActivity?.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-sans font-semibold block">Status Preview</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block mt-0.5 ${
                            (Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0) >= (Number(draft.plannedQty) || 1)
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : (Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0) > 0
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                          }`}>
                            {(Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0) >= (Number(draft.plannedQty) || 1)
                              ? 'COMPLETED'
                              : (Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0) > 0
                              ? `PARTIAL (${Math.round(((Number(draft.actualAchievedQty !== '' && draft.actualAchievedQty !== undefined ? draft.actualAchievedQty : draft.achievedToday) || 0) / (Number(draft.plannedQty) || 1)) * 100)}%)`
                              : 'PLANNED'}
                          </span>
                        </div>
                      </div>

                      {/* Remarks */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                          Remarks / Post-Work Observations
                        </label>
                        <input
                          type="text"
                          value={draft.actualRemarks !== undefined ? draft.actualRemarks : draft.remarks}
                          onChange={(e) => {
                            updateDraftField(draft.localId, 'actualRemarks', e.target.value);
                            updateDraftField(draft.localId, 'remarks', e.target.value);
                          }}
                          placeholder="Optional notes regarding completion, temperature, joint compaction..."
                          className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599]"
                        />
                      </div>

                      {/* AFTER WORK PHOTO UPLOAD SECTION ON PAGE 2 */}
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Camera className="w-4 h-4 text-cyan-400" />
                            <span className="text-xs font-bold text-white uppercase tracking-wider">
                              After Work Photos & Evidence Category
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            Upload photographic evidence of completed work
                          </span>
                        </div>

                        <PhotoSection
                          stage="AFTER"
                          entryId={draft.savedEntryId || ''}
                          activityName={selectedActivity?.name}
                          activityCode={selectedActivity?.code}
                          photos={draft.photos || []}
                          verification={draft.verificationStatus?.after || defaultStageVerification}
                          onPhotosUpdated={() => {
                            if (draft.savedEntryId) {
                              fetchPhotosForEntry(draft.localId, draft.savedEntryId);
                              onEntryCreatedOrUpdated();
                            }
                          }}
                          onEnsureEntryId={() => ensureEntrySaved(draft.localId)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Edit Reason when editing single entry */}
              {isEditing && entries[0]?.entryStage === 'COMPLETED' && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <label className="block text-xs font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span>Reason for Modification * (Required for Compliance Audit Trail)</span>
                  </label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g. Corrected measured width from QA inspection sheet..."
                    required
                    minLength={5}
                    maxLength={500}
                    className="w-full px-3 py-2 bg-[#141C2B] border border-amber-500/40 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {/* Navigation Action Buttons for Page 2 */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Before Work Details</span>
                </button>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingAll}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-extrabold text-sm tracking-wide transition-all shadow-lg shadow-[#00E599]/25 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingAll ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Finalizing Submissions...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Save & Finalize All Completed Work</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Removing Unsaved Entry */}
      {entryIndexToRemove !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#0F172A] border border-rose-500/30 rounded-2xl p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h4 className="font-bold text-base text-white">Remove Entry {entryIndexToRemove + 1}?</h4>
                <p className="text-xs text-rose-300">Unsaved location will be discarded</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to remove this work entry from your session? All parameters entered for this location will be lost.
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEntryIndexToRemove(null)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                Keep Entry
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveEntry}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-xs font-bold text-white shadow-lg shadow-rose-500/20 transition-all cursor-pointer"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
