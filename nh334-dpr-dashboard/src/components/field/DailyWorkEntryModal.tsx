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
} from 'lucide-react';

interface DailyWorkEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEntryId?: string | null;
  entryToEdit?: any | null;
  onEntryCreatedOrUpdated: () => void;
}

export const DailyWorkEntryModal: React.FC<DailyWorkEntryModalProps> = ({
  isOpen,
  onClose,
  existingEntryId = null,
  entryToEdit = null,
  onEntryCreatedOrUpdated,
}) => {
  const { apiFetch, isAuthenticated, openLoginModal } = useAuth();

  // Workflow step: 1 = Entry Form, 2 = Photo Compliance
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(existingEntryId);

  // Master Data
  const [activities, setActivities] = useState<any[]>([]);
  const [project, setProject] = useState<any>(null);
  const [isLoadingMasterData, setIsLoadingMasterData] = useState<boolean>(false);

  // Form Fields
  const [workDate, setWorkDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [activityId, setActivityId] = useState<string>('');
  const [side, setSide] = useState<'LHS' | 'RHS'>('LHS');
  const [lane, setLane] = useState<'F/L' | 'S/L' | 'F/L & S/L'>('F/L');
  const [fromChainageM, setFromChainageM] = useState<number | ''>('');
  const [toChainageM, setToChainageM] = useState<number | ''>('');
  const [widthM, setWidthM] = useState<number | ''>('');
  const [depthMm, setDepthMm] = useState<number | ''>('');
  const [achievedToday, setAchievedToday] = useState<number | ''>('');
  const [remarks, setRemarks] = useState<string>('');

  // Submission & Validation States
  const [isSubmittingEntry, setIsSubmittingEntry] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editReason, setEditReason] = useState<string>('');
  const isEditing = !!entryToEdit;

  // Photo Status State for Step 2
  const [entrySummary, setEntrySummary] = useState<any>(null);
  const [photosData, setPhotosData] = useState<{ photos: any[]; verificationStatus: any } | null>(null);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState<boolean>(false);

  // Reset or initialize on open
  useEffect(() => {
    if (!isOpen) {
      setCurrentStep(1);
      setActiveEntryId(null);
      setFormError(null);
      setPhotosData(null);
      setEntrySummary(null);
      setEditReason('');
      return;
    }

    if (entryToEdit) {
      setCurrentStep(1);
      setActiveEntryId(entryToEdit._id);
      setWorkDate(entryToEdit.workDate);
      setActivityId(entryToEdit.activityId?._id || entryToEdit.activityId);
      setSide(entryToEdit.side);
      setLane(entryToEdit.lane);
      setFromChainageM(entryToEdit.fromChainageM);
      setToChainageM(entryToEdit.toChainageM);
      setWidthM(entryToEdit.widthM ?? '');
      setDepthMm(entryToEdit.depthMm ?? '');
      setAchievedToday(entryToEdit.achievedToday);
      setRemarks(entryToEdit.remarks ?? '');
      setEditReason('');
      loadMasterData();
    } else if (existingEntryId) {
      setActiveEntryId(existingEntryId);
      setCurrentStep(2);
      fetchPhotosForEntry(existingEntryId);
    } else {
      setCurrentStep(1);
      setActiveEntryId(null);
      setWorkDate(new Date().toISOString().split('T')[0]);
      setFromChainageM('');
      setToChainageM('');
      setWidthM('');
      setDepthMm('');
      setAchievedToday('');
      setRemarks('');
      setEditReason('');
      loadMasterData();
    }
  }, [isOpen, existingEntryId, entryToEdit]);

  // Load Master Data (Activities & Project Corridor)
  const loadMasterData = async () => {
    if (!isAuthenticated) return;
    setIsLoadingMasterData(true);
    try {
      const [actRes, projRes] = await Promise.all([
        apiFetch('/api/activities'),
        apiFetch('/api/project').catch(() => null),
      ]);

      if (Array.isArray(actRes.data)) {
        setActivities(actRes.data);
        if (actRes.data.length > 0 && !activityId) {
          setActivityId(actRes.data[0]._id);
        }
      }

      if (projRes?.data) {
        setProject(projRes.data);
      }
    } catch (err: any) {
      setFormError('Failed to load project master data: ' + err.message);
    } finally {
      setIsLoadingMasterData(false);
    }
  };

  // Fetch Photos & Verification Status for Active Entry
  const fetchPhotosForEntry = useCallback(
    async (entryId: string) => {
      setIsLoadingPhotos(true);
      try {
        const [photosRes, entryRes] = await Promise.all([
          apiFetch(`/api/work-entries/${entryId}/photos`),
          apiFetch(`/api/work-entries/${entryId}`).catch(() => null),
        ]);

        if (photosRes.data) {
          setPhotosData({
            photos: photosRes.data.photos || [],
            verificationStatus: photosRes.data.verificationStatus,
          });
        }
        if (entryRes?.data) {
          setEntrySummary(entryRes.data);
        }
      } catch (err: any) {
        console.warn('[DailyWorkEntryModal] Failed to fetch entry photos:', err);
      } finally {
        setIsLoadingPhotos(false);
      }
    },
    [apiFetch]
  );

  // Computed Values
  const selectedActivity = activities.find((a) => a._id === activityId);
  const requiresWidth = selectedActivity ? selectedActivity.unit !== 'Nos.' : true;
  const requiresDepth = selectedActivity ? Boolean(selectedActivity.requiresDepth) : false;
  const lengthM =
    typeof fromChainageM === 'number' && typeof toChainageM === 'number' && toChainageM > fromChainageM
      ? toChainageM - fromChainageM
      : 0;

  // Handle Work Entry Creation (Step 1)
  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    if (!activityId || fromChainageM === '' || toChainageM === '' || achievedToday === '') {
      setFormError('Please fill in all mandatory fields.');
      return;
    }

    setIsSubmittingEntry(true);
    setFormError(null);

    const payload: any = {
      workDate,
      activityId,
      side,
      lane,
      fromChainageM: Number(fromChainageM),
      toChainageM: Number(toChainageM),
      achievedToday: Number(achievedToday),
      remarks: remarks.trim(),
    };

    if (!isEditing && project?._id) {
      payload.projectId = project._id;
    }

    if (requiresWidth && widthM !== '') {
      payload.widthM = Number(widthM);
    }
    if (requiresDepth && depthMm !== '') {
      payload.depthMm = Number(depthMm);
    }

    if (isEditing && (!editReason || editReason.trim().length < 5)) {
      setFormError('A valid reason for modification (at least 5 characters) is mandatory.');
      setIsSubmittingEntry(false);
      return;
    }

    try {
      if (isEditing) {
        payload.editReason = editReason.trim();
        const res = await apiFetch(`/api/work-entries/${entryToEdit._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });

        const updatedEntry = res?.data?.entry;
        setActiveEntryId(updatedEntry?._id || entryToEdit._id);
        setEntrySummary(updatedEntry || entryToEdit);
        onEntryCreatedOrUpdated();
        setCurrentStep(2);
        fetchPhotosForEntry(updatedEntry?._id || entryToEdit._id);
      } else {
        const res = await apiFetch('/api/work-entries', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        const newEntry = res?.data?.entry;
        if (!newEntry?._id) {
          throw new Error('Server returned invalid entry data.');
        }

        // Success: Save active ID and advance to Photo Step without closing!
        setActiveEntryId(newEntry._id);
        setEntrySummary(newEntry);
        setCurrentStep(2);
        onEntryCreatedOrUpdated();
        fetchPhotosForEntry(newEntry._id);
      }
    } catch (err: any) {
      // Handles 409 Conflict (overlap) or 400 Bad Request
      setFormError(err.message || (isEditing ? 'Failed to update work entry.' : 'Failed to submit work entry.'));
    } finally {
      setIsSubmittingEntry(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl max-h-[92vh] bg-[#0A101D] border border-white/15 rounded-2xl shadow-2xl shadow-black/90 flex flex-col text-white font-sans overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#060D17]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#00E599]/15 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
              <HardHat className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                {currentStep === 1
                  ? isEditing
                    ? `Edit Daily Work Entry (${entryToEdit?.fromChainageText || ''})`
                    : 'New Daily Work Entry'
                  : 'Photo Upload & Verification Compliance'}
              </h3>
              <p className="text-xs text-slate-400">
                {currentStep === 1
                  ? isEditing
                    ? 'Step 1: Modify submitted parameters with mandatory audit reason'
                    : 'Step 1: Progress submission & chainage overlap validation'
                  : `Step 2: Before/After site verification for Entry #${activeEntryId?.slice(-6)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Indicators */}
            <div className="hidden sm:flex items-center gap-2 text-xs font-semibold mr-2">
              <span className={`px-2 py-0.5 rounded-md ${currentStep === 1 ? 'bg-[#00E599] text-black' : 'bg-white/10 text-slate-400'}`}>
                1. Entry Form
              </span>
              <span className="text-slate-600">→</span>
              <span className={`px-2 py-0.5 rounded-md ${currentStep === 2 ? 'bg-[#00E599] text-black' : 'bg-white/10 text-slate-400'}`}>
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
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {formError && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{formError}</div>
            </div>
          )}

          {/* =========================================================================
              STEP 1: DAILY WORK ENTRY FORM
              ========================================================================= */}
          {currentStep === 1 && (
            <form onSubmit={handleSaveEntry} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Work Date */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Work Date *
                  </label>
                  <input
                    type="date"
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599]"
                  />
                </div>

                {/* Activity Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Maintenance Activity *
                  </label>
                  <select
                    value={activityId}
                    onChange={(e) => setActivityId(e.target.value)}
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

              {/* Side & Lane */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Carriageway Side *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSide('LHS')}
                      className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${side === 'LHS' ? 'bg-[#00E599] text-black border-[#00E599]' : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'}`}
                    >
                      LHS (Left Hand)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSide('RHS')}
                      className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${side === 'RHS' ? 'bg-[#00E599] text-black border-[#00E599]' : 'bg-[#141C2B] text-slate-300 border-white/10 hover:bg-white/5'}`}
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
                    value={lane}
                    onChange={(e) => setLane(e.target.value as any)}
                    className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-[#00E599]"
                  >
                    <option value="F/L" className="bg-slate-900">Fast Lane (F/L)</option>
                    <option value="S/L" className="bg-slate-900">Slow Lane (S/L)</option>
                    <option value="F/L & S/L" className="bg-slate-900">Both Lanes (F/L & S/L)</option>
                  </select>
                </div>
              </div>

              {/* Chainage Boundaries */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Ruler className="w-4 h-4 text-[#00E599]" /> Chainage Boundaries (Meters)
                  </span>
                  <span className="text-slate-400">
                    Calculated Length: <strong className="text-white font-mono">{lengthM} m</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">From Chainage (m) *</label>
                    <input
                      type="number"
                      value={fromChainageM}
                      onChange={(e) => setFromChainageM(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="e.g. 140000"
                      min={130560}
                      max={206220}
                      required
                      className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">To Chainage (m) *</label>
                    <input
                      type="number"
                      value={toChainageM}
                      onChange={(e) => setToChainageM(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="e.g. 140200"
                      min={130560}
                      max={206220}
                      required
                      className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
                    />
                  </div>
                </div>
              </div>

              {/* Dimensions & Achieved Today */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Width (m) {requiresWidth && '*'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={widthM}
                    onChange={(e) => setWidthM(e.target.value === '' ? '' : Number(e.target.value))}
                    disabled={!requiresWidth}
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
                    value={depthMm}
                    onChange={(e) => setDepthMm(e.target.value === '' ? '' : Number(e.target.value))}
                    disabled={!requiresDepth}
                    placeholder={selectedActivity?.allowedDepthsMm?.length ? `${selectedActivity.allowedDepthsMm.join('/')} mm` : 'N/A'}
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
                    value={achievedToday}
                    onChange={(e) => setAchievedToday(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g. 350"
                    required
                    className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-[#00E599]"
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
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional notes or traffic handling details..."
                  className="w-full px-3 py-2 bg-[#141C2B] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599]"
                />
              </div>

              {/* Mandatory Edit Reason for Editing */}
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

              {/* Submit Action */}
              <div className="pt-3 border-t border-white/10 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEntry}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-bold text-sm tracking-wide transition-all shadow-lg shadow-[#00E599]/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEntry ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isEditing ? 'Updating Entry & Auditing...' : 'Validating Overlap & Saving...'}</span>
                    </>
                  ) : (
                    <span>{isEditing ? 'Save Changes & Review Photos →' : 'Save Entry & Proceed to Photos →'}</span>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* =========================================================================
              STEP 2: BEFORE & AFTER PHOTO COMPLIANCE
              ========================================================================= */}
          {currentStep === 2 && activeEntryId && (
            <div className="space-y-4">
              {/* Entry Header Capsule */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-slate-400">Work Entry ID: </span>
                  <span className="font-mono text-white font-semibold">#{activeEntryId.slice(-8)}</span>
                  {entrySummary && (
                    <span className="ml-3 text-slate-300">
                      <strong>{entrySummary.activityName}</strong> | {entrySummary.side} ({entrySummary.lane}) | Ch. {entrySummary.fromChainageM}m - {entrySummary.toChainageM}m
                    </span>
                  )}
                </div>

                {/* Overall Verification Status Pill */}
                {photosData?.verificationStatus && (
                  <div>
                    {photosData.verificationStatus.isVerified ? (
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
                )}
              </div>

              {isLoadingPhotos ? (
                <div className="p-8 text-center text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#00E599]" />
                  <span>Loading photo records and verification status...</span>
                </div>
              ) : photosData ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* BEFORE WORK SECTION */}
                  <PhotoSection
                    stage="BEFORE"
                    entryId={activeEntryId}
                    photos={photosData.photos}
                    verification={photosData.verificationStatus.before}
                    onPhotosUpdated={() => {
                      fetchPhotosForEntry(activeEntryId);
                      onEntryCreatedOrUpdated();
                    }}
                  />

                  {/* AFTER WORK SECTION */}
                  <PhotoSection
                    stage="AFTER"
                    entryId={activeEntryId}
                    photos={photosData.photos}
                    verification={photosData.verificationStatus.after}
                    onPhotosUpdated={() => {
                      fetchPhotosForEntry(activeEntryId);
                      onEntryCreatedOrUpdated();
                    }}
                  />
                </div>
              ) : null}

              {/* Finish Actions */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  {photosData?.verificationStatus?.isVerified
                    ? 'Both Before and After requirements are satisfied.'
                    : 'Work entry is safely saved. You can close and complete photos anytime.'}
                </span>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-[#00E599] hover:bg-[#00F5A3] text-black text-sm font-bold transition-all shadow-md shadow-[#00E599]/20 cursor-pointer"
                >
                  Done / Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
