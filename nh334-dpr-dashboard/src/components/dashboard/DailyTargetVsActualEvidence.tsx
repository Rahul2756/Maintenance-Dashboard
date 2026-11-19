import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AuthenticatedImage } from '../field/AuthenticatedImage';
import { PhotoLightboxModal } from '../field/PhotoLightboxModal';
import { formatChainagePlus, isoToDmy, dmyToIso } from '../../utils/excelParser';
import {
  Calendar,
  Layers,
  Flame,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  Camera,
  Maximize2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  TrendingUp,
  ShieldCheck,
  Columns,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

interface DailyTargetVsActualEvidenceProps {
  selectedDate: string; // ISO or DD.MM.YYYY
  onDateChange?: (date: string) => void;
  availableDates: string[];
  dailyPlannedTargets: Record<string, any>;
  onNavigateToLocation?: (entry: any) => void;
}

export const DailyTargetVsActualEvidence: React.FC<DailyTargetVsActualEvidenceProps> = ({
  selectedDate,
  onDateChange,
  availableDates,
  dailyPlannedTargets,
  onNavigateToLocation,
}) => {
  const { apiFetch } = useAuth();

  // Normalize selected date to both ISO (YYYY-MM-DD) and DMY (DD.MM.YYYY)
  const isoDate = useMemo(() => {
    if (!selectedDate) return '';
    if (selectedDate.includes('-')) return selectedDate;
    return dmyToIso(selectedDate);
  }, [selectedDate]);

  const dmyDate = useMemo(() => {
    if (!selectedDate) return '';
    if (selectedDate.includes('.')) return selectedDate;
    return isoToDmy(selectedDate);
  }, [selectedDate]);

  // Entries and Photos state for the selected date
  const [entries, setEntries] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Map of photos by entryId: { [entryId]: { photos: any[], verification: any } }
  const [photosMap, setPhotosMap] = useState<Record<string, { photos: any[]; verification: any }>>({});

  // Side-by-side comparison modal state
  const [comparisonModal, setComparisonModal] = useState<{
    isOpen: boolean;
    entry: any | null;
    beforePhoto: any | null;
    afterPhoto: any | null;
  }>({
    isOpen: false,
    entry: null,
    beforePhoto: null,
    afterPhoto: null,
  });

  // Lightbox preview state
  const [lightboxState, setLightboxState] = useState<{
    isOpen: boolean;
    photos: any[];
    initialIndex: number;
    entryId: string;
  }>({
    isOpen: false,
    photos: [],
    initialIndex: 0,
    entryId: '',
  });

  // Zoom state for side-by-side comparison modal
  const [zoomScale, setZoomScale] = useState<number>(1);

  // Fetch entries submitted for this date from MongoDB
  const fetchEntriesForDate = useCallback(async () => {
    if (!isoDate) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiFetch(`/api/work-entries?workDate=${isoDate}&limit=100`);
      const fetched = Array.isArray(res?.data) ? res.data : [];
      setEntries(fetched);

      // Fetch photos for each entry in parallel
      const photoPromises = fetched.map(async (entry: any) => {
        try {
          const pRes = await apiFetch(`/api/work-entries/${entry._id}/photos`);
          return {
            entryId: entry._id,
            photos: pRes?.data?.photos || [],
            verification: pRes?.data?.verificationStatus || null,
          };
        } catch {
          return { entryId: entry._id, photos: [], verification: null };
        }
      });

      const photoResults = await Promise.all(photoPromises);
      const newMap: Record<string, any> = {};
      photoResults.forEach((r) => {
        newMap[r.entryId] = { photos: r.photos, verification: r.verification };
      });
      setPhotosMap(newMap);
    } catch (err: any) {
      setError(err.message || 'Failed to load entries for selected date.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, isoDate]);

  useEffect(() => {
    fetchEntriesForDate();
  }, [fetchEntriesForDate]);

  // Helper to match activity names flexibly
  const matchesActivity = (e: any, key: string) => {
    const actName = String(e.activityName || e.activity || '').toLowerCase();
    if (key === 'Milling') return actName.includes('mill');
    if (key === 'Tackcoat') return actName.includes('tack') || actName.includes('tc');
    if (key === 'DBM') return actName.includes('dbm');
    if (key === 'BC') return actName.includes('bc') || actName.includes('bituminous concrete');
    return false;
  };

  // Activity calculation cards configuration derived dynamically from live date entries
  const activityMetrics = useMemo(() => {
    const activitiesList = [
      {
        key: 'Milling',
        label: 'Milling',
        unit: 'Sqm',
        color: 'text-cyan-400',
        bg: 'bg-cyan-500/10 border-cyan-500/20',
        barColor: 'bg-cyan-500',
        icon: Layers,
      },
      {
        key: 'Tackcoat',
        label: 'Tack Coat',
        unit: 'Sqm',
        color: 'text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/20',
        barColor: 'bg-amber-500',
        icon: Flame,
      },
      {
        key: 'DBM',
        label: 'Dense Bituminous Macadam (DBM)',
        unit: 'Cum',
        color: 'text-indigo-400',
        bg: 'bg-indigo-500/10 border-indigo-500/20',
        barColor: 'bg-indigo-500',
        icon: TrendingUp,
      },
      {
        key: 'BC',
        label: 'Bituminous Concrete (BC)',
        unit: 'Cum',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/20',
        barColor: 'bg-emerald-500',
        icon: ShieldCheck,
      },
    ];

    return activitiesList.map((act) => {
      // Find all non-deleted entries for this activity on this date
      const actEntries = entries.filter((e) => !e.isDeleted && matchesActivity(e, act.key));
      const hasPlan = actEntries.length > 0;

      if (!hasPlan) {
        return {
          ...act,
          isPlanned: false,
          target: null as number | null,
          achieved: null as number | null,
          balance: null as number | null,
          pct: null as number | null,
          statusLabel: 'Not Planned',
          entries: [],
        };
      }

      // Sum of valid saved Team Lead Planned Work quantities for that date and activity
      const target = actEntries.reduce((sum, e) => {
        const pQty = typeof e.plannedQty === 'number'
          ? e.plannedQty
          : typeof e.calculatedQty === 'number'
          ? e.calculatedQty
          : 0;
        return sum + pQty;
      }, 0);

      // Sum of corresponding valid Team Lead Actual Work quantities
      const achieved = actEntries.reduce((sum, e) => {
        const aQty = Number(e.achievedToday) || Number(e.actualAchievedQty) || 0;
        return sum + aQty;
      }, 0);

      const balance = Math.round((target - achieved) * 100) / 100;
      const pct = target > 0 ? Math.min(100, Math.round((achieved / target) * 1000) / 10) : achieved > 0 ? 100 : 0;
      const statusLabel =
        achieved >= target && target > 0
          ? 'Completed'
          : achieved > 0
          ? 'Partially Completed'
          : 'Planned';

      return {
        ...act,
        isPlanned: true,
        target,
        achieved,
        balance,
        pct,
        statusLabel,
        entries: actEntries,
      };
    });
  }, [entries]);

  const openComparisonModal = (entry: any, beforePhoto: any, afterPhoto: any) => {
    setComparisonModal({
      isOpen: true,
      entry,
      beforePhoto,
      afterPhoto,
    });
    setZoomScale(1);
  };

  const closeComparisonModal = () => {
    setComparisonModal({
      isOpen: false,
      entry: null,
      beforePhoto: null,
      afterPhoto: null,
    });
    setZoomScale(1);
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Top Banner: Date Selector & Target vs Actual Header */}
      <div className="p-5 rounded-2xl bg-[#070D18] border border-white/10 shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00E599]/15 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-white tracking-tight">
                  Daily Planned Target vs. Actual Submissions
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#00E599]/15 border border-[#00E599]/30 text-[#00E599] font-mono font-bold text-xs">
                  {dmyDate || isoDate}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Executive inspection of date-wise work programme targets, completed quantities, and paired Before/After photographic evidence
              </p>
            </div>
          </div>

          {/* Quick Date Switcher Controls */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-[#121A2A] px-3 py-1.5 rounded-xl border border-white/10 text-xs">
              <span className="text-slate-400">Date:</span>
              <input
                type="date"
                value={isoDate}
                onChange={(e) => onDateChange && onDateChange(e.target.value)}
                className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer"
              />
            </div>

            <button
              onClick={fetchEntriesForDate}
              disabled={isLoading}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh submissions for selected date"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#00E599]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Row 2: 4 Activity Target vs Actual KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
          {activityMetrics.map((act) => {
            const Icon = act.icon;
            const isPlanned = act.isPlanned;

            return (
              <div
                key={act.key}
                className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 shadow-md transition-all ${
                  isPlanned ? act.bg : 'bg-white/[0.02] border-white/5 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${isPlanned ? act.color : 'text-slate-500'}`} />
                    <span className="text-xs font-bold text-white uppercase tracking-wider truncate">
                      {act.label}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase font-mono font-semibold">
                    {act.unit}
                  </span>
                </div>

                {/* Values Matrix */}
                <div className="grid grid-cols-3 gap-2 text-center py-1 bg-black/25 rounded-lg border border-white/5">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block font-semibold">Target</span>
                    <span className="text-xs sm:text-sm font-mono font-bold text-white">
                      {isPlanned && act.target !== null ? act.target.toLocaleString() : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block font-semibold">Achieved</span>
                    <span className={`text-xs sm:text-sm font-mono font-bold ${isPlanned && act.achieved !== null && act.achieved > 0 ? 'text-[#00E599]' : 'text-slate-400'}`}>
                      {isPlanned && act.achieved !== null ? act.achieved.toLocaleString() : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block font-semibold">Balance</span>
                    <span className={`text-xs sm:text-sm font-mono font-bold ${isPlanned && act.balance !== null && act.balance > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
                      {isPlanned && act.balance !== null ? act.balance.toLocaleString() : '—'}
                    </span>
                  </div>
                </div>

                {/* Progress Bar & Status Badge */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400">Status</span>
                    {isPlanned ? (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        act.statusLabel === 'Completed'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : act.statusLabel === 'Partially Completed'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}>
                        {act.statusLabel} {act.pct !== null && act.pct > 0 ? `(${act.pct}%)` : ''}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-white/5 text-slate-500 border border-white/5">
                        Not Planned
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden w-full">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${isPlanned ? act.barColor : 'bg-transparent'}`}
                      style={{ width: `${isPlanned && act.pct !== null ? Math.min(100, act.pct) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Work Entries and Paired Before/After Evidence Viewer */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-[#00E599]" />
            <h3 className="text-base font-bold text-white">
              Verified Work Submissions & Photographic Proof ({entries.length})
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Comparing paired Before and After inspection records
          </span>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3 bg-[#070D18] rounded-2xl border border-white/10">
            <RefreshCw className="w-6 h-6 animate-spin text-[#00E599]" />
            <span className="text-xs font-mono">Loading daily work entries and photo proof for {dmyDate}...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3 bg-[#070D18] rounded-2xl border border-white/10">
            <Clock className="w-10 h-10 mx-auto text-slate-600" />
            <p className="text-sm font-semibold text-slate-300">No field submissions recorded for {dmyDate}</p>
            <p className="text-xs text-slate-500">
              When Team Leads record Before and After progress for this date, paired photo evidence and metrics will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {entries.map((entry, idx) => {
              const pData = photosMap[entry._id] || { photos: [], verification: null };
              const allPhotos = pData.photos || [];
              const beforePhotos = allPhotos.filter((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED');
              const afterPhotos = allPhotos.filter((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED');
              const beforeUnavailable = allPhotos.find((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'NOT_AVAILABLE');
              const afterUnavailable = allPhotos.find((p) => p.photoType === 'AFTER' && p.uploadStatus === 'NOT_AVAILABLE');
              const isVerified = pData.verification?.isVerified || entry.isVerified;

              const fromM = entry.fromChainageM;
              const toM = entry.toChainageM;
              const lenM = entry.lengthM || Math.abs(toM - fromM);

              return (
                <div
                  key={entry._id}
                  className="rounded-2xl border border-white/10 bg-[#070D18] overflow-hidden shadow-xl"
                >
                  {/* Entry Header Bar */}
                  <div className="p-4 sm:px-5 bg-[#0C1524] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 rounded-lg bg-[#00E599]/20 border border-[#00E599]/40 text-[#00E599] font-mono font-bold text-xs uppercase">
                        Submission #{idx + 1}
                      </span>
                      <span className="font-extrabold text-white text-sm">
                        {entry.activityName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300 font-semibold text-[11px]">
                        {entry.side} • {entry.lane}
                      </span>
                      <span className="font-mono text-cyan-300 font-bold">
                        KM {formatChainagePlus(fromM / 1000)} → KM {formatChainagePlus(toM / 1000)}
                        <span className="text-slate-400 font-normal text-[11px] ml-1">({lenM}m)</span>
                      </span>
                      <span className="font-mono font-bold text-white bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md text-[11px]">
                        Achieved: {entry.achievedToday} {entry.unit}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#00E599]" />
                          <span>VERIFIED COMPLIANCE</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          <span>VERIFICATION PENDING</span>
                        </span>
                      )}

                      {beforePhotos.length > 0 && afterPhotos.length > 0 && (
                        <button
                          onClick={() => openComparisonModal(entry, beforePhotos[0], afterPhotos[0])}
                          className="px-3 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Open Before & After side-by-side comparison"
                        >
                          <Columns className="w-3.5 h-3.5" />
                          <span>Compare Before & After</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Paired Evidence Body */}
                  <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* BEFORE WORK EVIDENCE */}
                    <div className="p-4 rounded-xl bg-[#0B1322] border border-white/5 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-white/5">
                        <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          Before Work Photo Proof ({beforePhotos.length})
                        </span>
                        {beforePhotos.length > 0 && (
                          <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded">
                            Proof Satisfied
                          </span>
                        )}
                      </div>

                      {beforePhotos.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {beforePhotos.map((photo, pIdx) => (
                            <div
                              key={photo._id}
                              onClick={() =>
                                setLightboxState({
                                  isOpen: true,
                                  photos: beforePhotos,
                                  initialIndex: pIdx,
                                  entryId: entry._id,
                                })
                              }
                              className="group relative rounded-xl overflow-hidden border border-white/10 bg-black aspect-video cursor-pointer hover:border-[#00E599]/60 transition-all shadow-md"
                            >
                              <AuthenticatedImage
                                src={photo.storageKey
                                  ? `/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(photo.storageKey)}`
                                  : `/api/photos/${photo._id}/file`}
                                alt={photo.originalFileName || 'Before work photo'}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />

                              {/* Evidence Category Badge */}
                              {photo.evidenceCategory && (
                                <div className="absolute top-1.5 left-1.5 z-10">
                                  <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-black/80 text-white border border-white/20 backdrop-blur-sm shadow-xs">
                                    {photo.evidenceCategory}
                                  </span>
                                </div>
                              )}

                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Maximize2 className="w-4 h-4 text-white" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : beforeUnavailable ? (
                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 space-y-1">
                          <span className="font-bold block uppercase text-[10px] tracking-wider text-amber-400">
                            Photo Unavailable (Formal Reason Submitted)
                          </span>
                          <p className="italic">"{beforeUnavailable.unavailableReason}"</p>
                        </div>
                      ) : (
                        <div className="p-6 text-center text-slate-500 text-xs font-mono bg-white/[0.01] rounded-xl border border-white/5">
                          No Before photos uploaded yet for this location.
                        </div>
                      )}
                    </div>

                    {/* AFTER WORK EVIDENCE */}
                    <div className="p-4 rounded-xl bg-[#0B1322] border border-white/5 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-white/5">
                        <span className="text-xs font-bold text-[#00E599] flex items-center gap-1.5 uppercase tracking-wider">
                          <span className="w-2 h-2 rounded-full bg-[#00E599]" />
                          After Work Photo Proof ({afterPhotos.length})
                        </span>
                        {afterPhotos.length > 0 && (
                          <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded">
                            Proof Satisfied
                          </span>
                        )}
                      </div>

                      {afterPhotos.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {afterPhotos.map((photo, pIdx) => (
                            <div
                              key={photo._id}
                              onClick={() =>
                                setLightboxState({
                                  isOpen: true,
                                  photos: afterPhotos,
                                  initialIndex: pIdx,
                                  entryId: entry._id,
                                })
                              }
                              className="group relative rounded-xl overflow-hidden border border-white/10 bg-black aspect-video cursor-pointer hover:border-cyan-400/60 transition-all shadow-md"
                            >
                              <AuthenticatedImage
                                src={photo.storageKey
                                  ? `/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(photo.storageKey)}`
                                  : `/api/photos/${photo._id}/file`}
                                alt={photo.originalFileName || 'After work photo'}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />

                              {/* Evidence Category Badge */}
                              {photo.evidenceCategory && (
                                <div className="absolute top-1.5 left-1.5 z-10">
                                  <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-black/80 text-cyan-300 border border-cyan-500/30 backdrop-blur-sm shadow-xs">
                                    {photo.evidenceCategory}
                                  </span>
                                </div>
                              )}

                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Maximize2 className="w-4 h-4 text-white" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : afterUnavailable ? (
                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 space-y-1">
                          <span className="font-bold block uppercase text-[10px] tracking-wider text-amber-400">
                            Photo Unavailable (Formal Reason Submitted)
                          </span>
                          <p className="italic">"{afterUnavailable.unavailableReason}"</p>
                        </div>
                      ) : (
                        <div className="p-6 text-center text-slate-500 text-xs font-mono bg-white/[0.01] rounded-xl border border-white/5">
                          No After photos uploaded yet for this location.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Side-by-Side Comparison Modal */}
      {comparisonModal.isOpen && comparisonModal.entry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="relative w-full max-w-6xl max-h-[95vh] bg-[#0A101D] border border-white/15 rounded-2xl shadow-2xl flex flex-col text-white font-sans overflow-hidden">
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#060D17]">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#00E599]/20 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
                  <Columns className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white leading-tight">
                    Side-by-Side Evidence Comparison: {comparisonModal.entry.activityName}
                  </h4>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {comparisonModal.entry.workDate} • {comparisonModal.entry.side} ({comparisonModal.entry.lane}) • Ch.{' '}
                    {comparisonModal.entry.fromChainageM}m to {comparisonModal.entry.toChainageM}m
                  </p>
                </div>
              </div>

              {/* Zoom & Close Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setZoomScale((prev) => Math.min(3, prev + 0.25))}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setZoomScale((prev) => Math.max(0.75, prev - 0.25))}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setZoomScale(1)}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs cursor-pointer"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={closeComparisonModal}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer ml-2"
                  title="Close comparison preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Split Comparison Viewer */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#040810]">
              {/* Before Column */}
              <div className="flex flex-col space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-amber-500/30">
                  <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    Before Work Photo
                  </span>
                  {comparisonModal.beforePhoto?.evidenceCategory && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Category: {comparisonModal.beforePhoto.evidenceCategory}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-h-[350px] bg-black/60 rounded-xl border border-white/10 flex items-center justify-center overflow-hidden p-2">
                  {comparisonModal.beforePhoto ? (
                    <div style={{ transform: `scale(${zoomScale})`, transition: 'transform 0.2s ease-out' }}>
                      <AuthenticatedImage
                        src={comparisonModal.beforePhoto.storageKey
                          ? `/api/work-entries/${comparisonModal.entry?._id || comparisonModal.beforePhoto.workEntryId}/photos/file/${encodeURIComponent(comparisonModal.beforePhoto.storageKey)}`
                          : `/api/photos/${comparisonModal.beforePhoto._id}/file`}
                        alt="Before photo preview"
                        className="max-h-[60vh] max-w-full object-contain rounded-lg shadow-lg"
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 font-mono">No Before photo available</span>
                  )}
                </div>
              </div>

              {/* After Column */}
              <div className="flex flex-col space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-[#00E599]/30">
                  <span className="text-xs font-bold text-[#00E599] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00E599]" />
                    After Work Photo
                  </span>
                  {comparisonModal.afterPhoto?.evidenceCategory && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#00E599]/20 text-[#00E599] border border-[#00E599]/30">
                      Category: {comparisonModal.afterPhoto.evidenceCategory}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-h-[350px] bg-black/60 rounded-xl border border-white/10 flex items-center justify-center overflow-hidden p-2">
                  {comparisonModal.afterPhoto ? (
                    <div style={{ transform: `scale(${zoomScale})`, transition: 'transform 0.2s ease-out' }}>
                      <AuthenticatedImage
                        src={comparisonModal.afterPhoto.storageKey
                          ? `/api/work-entries/${comparisonModal.entry?._id || comparisonModal.afterPhoto.workEntryId}/photos/file/${encodeURIComponent(comparisonModal.afterPhoto.storageKey)}`
                          : `/api/photos/${comparisonModal.afterPhoto._id}/file`}
                        alt="After photo preview"
                        className="max-h-[60vh] max-w-full object-contain rounded-lg shadow-lg"
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 font-mono">No After photo available</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for individual photo full-screen inspection */}
      {lightboxState.isOpen && (
        <PhotoLightboxModal
          isOpen={lightboxState.isOpen}
          onClose={() => setLightboxState({ isOpen: false, photos: [], initialIndex: 0, entryId: '' })}
          photos={lightboxState.photos}
          initialIndex={lightboxState.initialIndex}
          entryId={lightboxState.entryId}
        />
      )}
    </div>
  );
};
