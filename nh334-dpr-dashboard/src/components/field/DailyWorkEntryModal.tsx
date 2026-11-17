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

  // Backend save tracking
  savedEntryId?: string;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  errorMessage?: string;
  savedEntry?: any;

  // Photo & Compliance state for Step 2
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
  widthM: '',
  depthMm: '',
  achievedToday: '',
  remarks: '',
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

  // Workflow step: 1 = Entry Form(s), 2 = Photo Compliance per Entry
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
      return;
    }

    const init = async () => {
      const master = await loadMasterData();
      const defaultActivityId = master?.acts?.[0]?._id || '';

      if (entryToEdit) {
        setCurrentStep(1);
        setEntries([
          {
            localId: entryToEdit._id,
            workDate: entryToEdit.workDate,
            activityId: entryToEdit.activityId?._id || entryToEdit.activityId,
            side: entryToEdit.side,
            lane: entryToEdit.lane,
            fromChainageM: entryToEdit.fromChainageM,
            toChainageM: entryToEdit.toChainageM,
            widthM: entryToEdit.widthM ?? '',
            depthMm: entryToEdit.depthMm ?? '',
            achievedToday: entryToEdit.achievedToday,
            remarks: entryToEdit.remarks ?? '',
            savedEntryId: entryToEdit._id,
            saveStatus: 'saved',
            savedEntry: entryToEdit,
            photos: [],
            verificationStatus: null,
          },
        ]);
        setEditReason('');
      } else if (existingEntryId) {
        // Direct jump to photos inspection for an existing entry
        setCurrentStep(2);
        const singleDraft: WorkEntryDraft = {
          ...createEmptyDraft('', defaultActivityId),
          savedEntryId: existingEntryId,
          saveStatus: 'saved',
        };
        setEntries([singleDraft]);
        fetchPhotosForEntry(singleDraft.localId, existingEntryId);
      } else {
        // Fresh Multi-Entry Session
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
        return {
          ...draft,
          [field]: value,
          // Clear error when user alters input
          errorMessage: field === 'errorMessage' ? value : undefined,
        };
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

        // Check if on same date, same activity, and same side
        if (a.workDate === b.workDate && a.activityId === b.activityId && a.side === b.side) {
          // Check lane overlap
          const laneConflict =
            a.lane === b.lane || a.lane === 'F/L & S/L' || b.lane === 'F/L & S/L';

          if (laneConflict) {
            // Check chainage overlap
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

  // Handle Saving all entries
  const handleSaveAllEntries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    setGlobalFormError(null);

    // 1. Validate mandatory fields on all entries
    for (let i = 0; i < entries.length; i++) {
      const draft = entries[i];
      if (
        !draft.workDate ||
        !draft.activityId ||
        draft.fromChainageM === '' ||
        draft.toChainageM === '' ||
        draft.achievedToday === ''
      ) {
        setGlobalFormError(`Entry ${i + 1}: Please fill in all mandatory fields.`);
        return;
      }

      const fromM = Number(draft.fromChainageM);
      const toM = Number(draft.toChainageM);

      if (fromM >= toM) {
        setGlobalFormError(`Entry ${i + 1}: To Chainage (${toM}m) must be strictly greater than From Chainage (${fromM}m).`);
        return;
      }

      if (fromM < 130560 || toM > 206220) {
        setGlobalFormError(`Entry ${i + 1}: Chainage values must lie within project corridor (130560m – 206220m).`);
        return;
      }
    }

    // 2. Intra-session overlap check
    const intraError = validateIntraSessionOverlaps();
    if (intraError) {
      setGlobalFormError(intraError);
      return;
    }

    // 3. Edit validation
    if (isEditing && (!editReason || editReason.trim().length < 5)) {
      setGlobalFormError('A valid reason for modification (at least 5 characters) is mandatory.');
      return;
    }

    setIsSubmittingAll(true);

    try {
      if (isEditing) {
        // Updating existing entry
        const entry = entries[0];
        const act = activities.find((a) => a._id === entry.activityId);
        const reqWidth = act ? act.unit !== 'Nos.' : true;
        const reqDepth = act ? Boolean(act.requiresDepth) : false;

        const payload: any = {
          editReason: editReason.trim(),
          workDate: entry.workDate,
          activityId: entry.activityId,
          side: entry.side,
          lane: entry.lane,
          fromChainageM: Number(entry.fromChainageM),
          toChainageM: Number(entry.toChainageM),
          achievedToday: Number(entry.achievedToday),
          remarks: entry.remarks.trim(),
        };

        if (reqWidth && entry.widthM !== '') payload.widthM = Number(entry.widthM);
        if (reqDepth && entry.depthMm !== '') payload.depthMm = Number(entry.depthMm);

        const res = await apiFetch(`/api/work-entries/${entryToEdit._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });

        const updatedEntry = res?.data?.entry || entryToEdit;
        setEntries([
          {
            ...entry,
            savedEntryId: updatedEntry._id,
            savedEntry: updatedEntry,
            saveStatus: 'saved',
          },
        ]);

        onEntryCreatedOrUpdated();
        setCurrentStep(2);
        fetchPhotosForEntry(entry.localId, updatedEntry._id);
      } else {
        // Creating new entries independently
        let anyFailed = false;
        const updatedEntries = [...entries];

        for (let i = 0; i < updatedEntries.length; i++) {
          const draft = updatedEntries[i];

          // If already saved in a previous attempt, skip to prevent duplicates
          if (draft.savedEntryId) {
            continue;
          }

          const act = activities.find((a) => a._id === draft.activityId);
          const reqWidth = act ? act.unit !== 'Nos.' : true;
          const reqDepth = act ? Boolean(act.requiresDepth) : false;

          const payload: any = {
            projectId: project?._id,
            workDate: draft.workDate,
            activityId: draft.activityId,
            side: draft.side,
            lane: draft.lane,
            fromChainageM: Number(draft.fromChainageM),
            toChainageM: Number(draft.toChainageM),
            achievedToday: Number(draft.achievedToday),
            remarks: draft.remarks.trim(),
          };

          if (reqWidth && draft.widthM !== '') payload.widthM = Number(draft.widthM);
          if (reqDepth && draft.depthMm !== '') payload.depthMm = Number(draft.depthMm);

          try {
            const res = await apiFetch('/api/work-entries', {
              method: 'POST',
              body: JSON.stringify(payload),
            });

            const newEntry = res?.data?.entry;
            if (!newEntry?._id) {
              throw new Error('Server returned invalid entry data.');
            }

            updatedEntries[i] = {
              ...draft,
              savedEntryId: newEntry._id,
              savedEntry: newEntry,
              saveStatus: 'saved',
              errorMessage: undefined,
            };
          } catch (err: any) {
            anyFailed = true;
            updatedEntries[i] = {
              ...draft,
              saveStatus: 'error',
              errorMessage: err.message || 'Failed to save entry.',
            };
          }
        }

        setEntries(updatedEntries);

        if (anyFailed) {
          setGlobalFormError(
            'Some entries could not be saved due to validation or chainage overlap conflicts. Please review the highlighted entry and retry.'
          );
        } else {
          // All entries saved successfully! Advance to Step 2
          onEntryCreatedOrUpdated();
          setCurrentStep(2);

          // Fetch photo status for all saved entries
          updatedEntries.forEach((e) => {
            if (e.savedEntryId) {
              fetchPhotosForEntry(e.localId, e.savedEntryId);
            }
          });
        }
      }
    } catch (err: any) {
      setGlobalFormError(err.message || 'Failed to save work entries.');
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
                    ? `Edit Daily Work Entry (${entryToEdit?.fromChainageText || ''})`
                    : `Daily Work Entries (${entries.length} ${entries.length === 1 ? 'Location' : 'Locations'})`
                  : `Photo Proofs & Verification (${entries.length} ${entries.length === 1 ? 'Entry' : 'Entries'})`}
              </h3>
              <p className="text-xs text-slate-400">
                {currentStep === 1
                  ? isEditing
                    ? 'Step 1: Modify submitted parameters with mandatory audit reason'
                    : 'Step 1: Record one or multiple work locations for joint inspection'
                  : 'Step 2: Before & After photo verification and compliance proof'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Indicators */}
            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold mr-2">
              <span
                className={`px-2.5 py-1 rounded-md ${
                  currentStep === 1 ? 'bg-[#00E599] text-black font-bold' : 'bg-white/10 text-slate-400'
                }`}
              >
                1. Entry Details ({entries.length})
              </span>
              <span className="text-slate-600">→</span>
              <span
                className={`px-2.5 py-1 rounded-md ${
                  currentStep === 2 ? 'bg-[#00E599] text-black font-bold' : 'bg-white/10 text-slate-400'
                }`}
              >
                2. Before/After Photos
              </span>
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
              STEP 1: MULTI-ENTRY FORM CARDS
              ========================================================================= */}
          {currentStep === 1 && (
            <form onSubmit={handleSaveAllEntries} className="space-y-6">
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
                    className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                      draft.saveStatus === 'error'
                        ? 'bg-rose-950/20 border-rose-500/50 shadow-lg shadow-rose-900/10'
                        : draft.savedEntryId
                        ? 'bg-emerald-950/20 border-emerald-500/30'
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
                            <Check className="w-3 h-3 text-[#00E599]" /> Saved in Database
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {entries.length > 1 && !draft.savedEntryId && !isEditing && (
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

                    {/* Form Grid */}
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
                            disabled={!!draft.savedEntryId}
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Maintenance Activity *
                          </label>
                          <select
                            value={draft.activityId}
                            onChange={(e) => updateDraftField(draft.localId, 'activityId', e.target.value)}
                            disabled={!!draft.savedEntryId}
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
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
                              disabled={!!draft.savedEntryId}
                              onClick={() => updateDraftField(draft.localId, 'side', 'LHS')}
                              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                draft.side === 'LHS'
                                  ? 'bg-[#00E599] text-black border-[#00E599]'
                                  : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'
                              } disabled:opacity-50`}
                            >
                              LHS (Left Hand)
                            </button>
                            <button
                              type="button"
                              disabled={!!draft.savedEntryId}
                              onClick={() => updateDraftField(draft.localId, 'side', 'RHS')}
                              className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                draft.side === 'RHS'
                                  ? 'bg-[#00E599] text-black border-[#00E599]'
                                  : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'
                              } disabled:opacity-50`}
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
                            disabled={!!draft.savedEntryId}
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
                          >
                            <option value="F/L" className="bg-slate-900">Fast Lane (F/L)</option>
                            <option value="S/L" className="bg-slate-900">Slow Lane (S/L)</option>
                            <option value="F/L & S/L" className="bg-slate-900">Both Lanes (F/L & S/L)</option>
                          </select>
                        </div>
                      </div>

                      {/* Row 3: Chainage Boundaries & Calculated Length */}
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                            <Ruler className="w-4 h-4 text-[#00E599]" /> Chainage Boundaries (Meters)
                          </span>
                          <span className="text-slate-400">
                            Calculated Length: <strong className="text-white font-mono">{calcLength} m</strong>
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
                              value={draft.fromChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'fromChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              disabled={!!draft.savedEntryId}
                              placeholder="e.g. 140000"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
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
                              value={draft.toChainageM}
                              onChange={(e) =>
                                updateDraftField(
                                  draft.localId,
                                  'toChainageM',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              disabled={!!draft.savedEntryId}
                              placeholder="e.g. 140200"
                              min={130560}
                              max={206220}
                              required
                              className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Row 4: Dimensions & Achieved Today */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Width (m) {requiresWidth && '*'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={draft.widthM}
                            onChange={(e) =>
                              updateDraftField(
                                draft.localId,
                                'widthM',
                                e.target.value === '' ? '' : Number(e.target.value)
                              )
                            }
                            disabled={!requiresWidth || !!draft.savedEntryId}
                            placeholder={requiresWidth ? 'e.g. 3.5' : 'N/A'}
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-40"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Depth (mm) {requiresDepth && '*'}
                          </label>
                          <input
                            type="number"
                            value={draft.depthMm}
                            onChange={(e) =>
                              updateDraftField(
                                draft.localId,
                                'depthMm',
                                e.target.value === '' ? '' : Number(e.target.value)
                              )
                            }
                            disabled={!requiresDepth || !!draft.savedEntryId}
                            placeholder={
                              selectedActivity?.allowedDepthsMm?.length
                                ? `${selectedActivity.allowedDepthsMm.join('/')} mm`
                                : 'N/A'
                            }
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-40"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Achieved Qty ({selectedActivity?.unit || 'Qty'}) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={draft.achievedToday}
                            onChange={(e) =>
                              updateDraftField(
                                draft.localId,
                                'achievedToday',
                                e.target.value === '' ? '' : Number(e.target.value)
                              )
                            }
                            disabled={!!draft.savedEntryId}
                            placeholder="e.g. 350"
                            required
                            className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* Remarks */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                          Remarks / Observations
                        </label>
                        <input
                          type="text"
                          value={draft.remarks}
                          onChange={(e) => updateDraftField(draft.localId, 'remarks', e.target.value)}
                          disabled={!!draft.savedEntryId}
                          placeholder="Optional notes or traffic handling details..."
                          className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599] disabled:opacity-50"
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

              {/* Edit Reason when editing single entry */}
              {isEditing && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <label className="block text-xs font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span>Reason for Modification * (Required for Compliance Audit Trail)</span>
                  </label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g. Corrected chainage starting point from field survey log..."
                    required
                    minLength={5}
                    maxLength={500}
                    className="w-full px-3 py-2 bg-[#141C2B] border border-amber-500/40 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <p className="text-[11px] text-amber-300/70">
                    This modification will be permanently logged in the compliance audit trail.
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  {entries.length} {entries.length === 1 ? 'work location ready' : 'work locations ready in this session'}
                </span>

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
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-bold text-sm tracking-wide transition-all shadow-lg shadow-[#00E599]/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingAll ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Validating & Saving {entries.length} Entries...</span>
                      </>
                    ) : (
                      <span>
                        {isEditing
                          ? 'Save Changes & Review Photos →'
                          : entries.length > 1
                          ? `Save All ${entries.length} Entries & Proceed to Photos →`
                          : 'Save Entry & Proceed to Photos →'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* =========================================================================
              STEP 2: BEFORE & AFTER PHOTO COMPLIANCE PER ENTRY
              ========================================================================= */}
          {currentStep === 2 && (
            <div className="space-y-6">
              {/* Overall Multi-Entry Summary Header */}
              <div className="p-4 rounded-2xl bg-slate-900 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-[#00E599]" />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Submission Summary ({entries.length} {entries.length === 1 ? 'Entry' : 'Entries'})
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {entries.filter((e) => e.verificationStatus?.isVerified).length} of {entries.length} Fully Verified
                  </span>
                </div>

                {/* Summary Table */}
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141C2B] text-slate-400 font-semibold border-b border-white/10">
                      <tr>
                        <th className="px-3 py-2.5">Entry #</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Activity</th>
                        <th className="px-3 py-2.5">Side / Lane</th>
                        <th className="px-3 py-2.5">Chainage Range</th>
                        <th className="px-3 py-2.5">Length</th>
                        <th className="px-3 py-2.5">Achieved Qty</th>
                        <th className="px-3 py-2.5 text-center">Before Photos</th>
                        <th className="px-3 py-2.5 text-center">After Photos</th>
                        <th className="px-3 py-2.5 text-center">Compliance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {entries.map((entry, idx) => {
                        const act = activities.find((a) => a._id === entry.activityId);
                        const len =
                          typeof entry.fromChainageM === 'number' && typeof entry.toChainageM === 'number'
                            ? entry.toChainageM - entry.fromChainageM
                            : 0;
                        const isVer = entry.verificationStatus?.isVerified;
                        const beforeCount = entry.verificationStatus?.before?.uploadedCount ?? 0;
                        const afterCount = entry.verificationStatus?.after?.uploadedCount ?? 0;

                        return (
                          <tr key={entry.localId} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 font-bold text-[#00E599]">Entry {idx + 1}</td>
                            <td className="px-3 py-2 text-slate-300 font-sans">{entry.workDate}</td>
                            <td className="px-3 py-2 text-white font-sans">{act?.name || 'Activity'}</td>
                            <td className="px-3 py-2 text-slate-300">
                              {entry.side} ({entry.lane})
                            </td>
                            <td className="px-3 py-2 text-cyan-300">
                              {formatChainagePlus(Number(entry.fromChainageM) / 1000)} -{' '}
                              {formatChainagePlus(Number(entry.toChainageM) / 1000)}
                            </td>
                            <td className="px-3 py-2 text-slate-300">{len} m</td>
                            <td className="px-3 py-2 text-white font-bold">
                              {entry.achievedToday} {act?.unit || ''}
                            </td>
                            <td className="px-3 py-2 text-center text-slate-300">
                              {beforeCount > 0 ? (
                                <span className="text-emerald-400 font-bold">{beforeCount} photos</span>
                              ) : entry.verificationStatus?.before?.hasUnavailableReason ? (
                                <span className="text-amber-400">Reason</span>
                              ) : (
                                <span className="text-slate-500">0</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center text-slate-300">
                              {afterCount > 0 ? (
                                <span className="text-emerald-400 font-bold">{afterCount} photos</span>
                              ) : entry.verificationStatus?.after?.hasUnavailableReason ? (
                                <span className="text-amber-400">Reason</span>
                              ) : (
                                <span className="text-slate-500">0</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center font-sans">
                              {isVer ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-[#00E599]" /> Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                                  <AlertTriangle className="w-3 h-3 text-amber-400" /> Pending
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Photo Upload Section for Each Saved Entry */}
              <div className="space-y-6">
                {entries.map((entry, idx) => {
                  const act = activities.find((a) => a._id === entry.activityId);
                  const isVer = entry.verificationStatus?.isVerified;

                  return (
                    <div
                      key={entry.localId}
                      data-photo-card={idx + 1}
                      className="p-4 sm:p-5 rounded-2xl bg-[#0E1524] border border-white/10 space-y-4 shadow-lg shadow-black/40"
                    >
                      {/* Entry Header Capsule */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10 text-xs">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <span className="px-2.5 py-1 rounded-lg bg-[#00E599]/20 border border-[#00E599]/40 text-[#00E599] font-mono font-bold text-xs uppercase tracking-wider">
                            Entry {idx + 1}
                          </span>
                          <span className="font-bold text-white text-sm">
                            {act?.name || 'Maintenance Activity'}
                          </span>
                          <span className="text-slate-400">
                            • {entry.side} ({entry.lane}) • Ch. {entry.fromChainageM}m to {entry.toChainageM}m (
                            {formatChainagePlus(Number(entry.fromChainageM) / 1000)} to{' '}
                            {formatChainagePlus(Number(entry.toChainageM) / 1000)})
                          </span>
                          {entry.savedEntryId && (
                            <span className="font-mono text-[11px] text-slate-500">
                              (ID: #{entry.savedEntryId.slice(-6)})
                            </span>
                          )}
                        </div>

                        {/* Verification Status Pill */}
                        <div>
                          {isVer ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                              <CheckCircle2 className="w-4 h-4 text-[#00E599]" />
                              <span>COMPLIANCE VERIFIED</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                              <AlertTriangle className="w-4 h-4 text-amber-400" />
                              <span>VERIFICATION PENDING</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Photo Sections */}
                      {entry.isLoadingPhotos && (!entry.photos || entry.photos.length === 0) ? (
                        <div className="p-8 text-center text-slate-400 flex items-center justify-center gap-2">
                          <Loader2 className="w-5 h-5 animate-spin text-[#00E599]" />
                          <span>Loading photo records for Entry {idx + 1}...</span>
                        </div>
                      ) : entry.savedEntryId ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* BEFORE WORK SECTION */}
                          <PhotoSection
                            stage="BEFORE"
                            entryId={entry.savedEntryId}
                            activityName={act?.name}
                            activityCode={act?.code}
                            photos={entry.photos}
                            verification={entry.verificationStatus?.before || defaultStageVerification}
                            onPhotosUpdated={() => {
                              fetchPhotosForEntry(entry.localId, entry.savedEntryId!);
                              onEntryCreatedOrUpdated();
                            }}
                          />

                          {/* AFTER WORK SECTION */}
                          <PhotoSection
                            stage="AFTER"
                            entryId={entry.savedEntryId}
                            activityName={act?.name}
                            activityCode={act?.code}
                            photos={entry.photos}
                            verification={entry.verificationStatus?.after || defaultStageVerification}
                            onPhotosUpdated={() => {
                              fetchPhotosForEntry(entry.localId, entry.savedEntryId!);
                              onEntryCreatedOrUpdated();
                            }}
                          />
                        </div>
                      ) : (
                        <div className="p-4 text-center text-rose-400 text-xs">
                          Entry is not yet saved to the database.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Finish Actions */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  All work entries are securely saved in MongoDB. Photos can be reviewed or completed anytime from the Daily Submissions table.
                </span>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-[#00E599] hover:bg-[#00F5A3] text-black text-sm font-bold transition-all shadow-md shadow-[#00E599]/20 cursor-pointer"
                >
                  Done / Close
                </button>
              </div>
            </div>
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
