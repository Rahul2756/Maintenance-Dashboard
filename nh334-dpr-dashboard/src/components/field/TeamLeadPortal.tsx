import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { DailyWorkEntryModal } from './DailyWorkEntryModal';
import { DeleteConfirmationModal } from './DeleteConfirmationModal';
import { AuthenticatedImage } from './AuthenticatedImage';
import { PhotoLightboxModal } from './PhotoLightboxModal';
import {
  HardHat,
  PlusCircle,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Calendar,
  Layers,
  MapPin,
  Clock,
  Camera,
  FileText,
  Route,
  UploadCloud,
  Edit3,
  Trash2,
  Maximize2,
  ArrowRight,
} from 'lucide-react';

export const TeamLeadPortal: React.FC = () => {
  const { user, logout, apiFetch } = useAuth();

  const [entries, setEntries] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [sideFilter, setSideFilter] = useState<'ALL' | 'LHS' | 'RHS'>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Modals state
  const [isEntryModalOpen, setIsEntryModalOpen] = useState<boolean>(false);
  const [selectedEntryIdForPhotos, setSelectedEntryIdForPhotos] = useState<string | null>(null);
  const [entryToEdit, setEntryToEdit] = useState<any | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<any | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);

  // Expanded row details
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [entryPhotosMap, setEntryPhotosMap] = useState<Record<string, { photos: any[]; verification: any }>>({});
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  // Enlarged lightbox preview state
  const [lightboxState, setLightboxState] = useState<{
    isOpen: boolean;
    entryId: string;
    photos: any[];
    initialIndex: number;
  }>({
    isOpen: false,
    entryId: '',
    photos: [],
    initialIndex: 0,
  });

  // Fetch entries belonging to this Team Lead
  const fetchMyEntries = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    let query = '?limit=50';
    if (sideFilter !== 'ALL') query += `&side=${sideFilter}`;
    if (dateFilter) query += `&workDate=${dateFilter}`;

    try {
      const res = await apiFetch(`/api/work-entries${query}`);
      const fetched = Array.isArray(res.data) ? res.data : [];
      setEntries(fetched);
    } catch (err: any) {
      setError(err.message || 'Failed to load your daily work entries.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, sideFilter, dateFilter]);

  useEffect(() => {
    fetchMyEntries();
  }, [fetchMyEntries]);

  // Load photos for expanded row
  const toggleRowExpand = async (entryId: string) => {
    if (expandedEntryId === entryId) {
      setExpandedEntryId(null);
      return;
    }

    setExpandedEntryId(entryId);

    if (!entryPhotosMap[entryId]) {
      setIsLoadingDetails(true);
      try {
        const res = await apiFetch(`/api/work-entries/${entryId}/photos`);
        if (res.data) {
          setEntryPhotosMap((prev) => ({
            ...prev,
            [entryId]: {
              photos: res.data.photos || [],
              verification: res.data.verificationStatus,
            },
          }));
        }
      } catch (err) {
        console.warn('Failed to load photos for entry:', entryId, err);
      } finally {
        setIsLoadingDetails(false);
      }
    }
  };

  const handleOpenNewEntry = () => {
    setSelectedEntryIdForPhotos(null);
    setEntryToEdit(null);
    setIsEntryModalOpen(true);
  };

  const handleCompletePhotos = (entryId: string) => {
    setSelectedEntryIdForPhotos(entryId);
    setEntryToEdit(null);
    setIsEntryModalOpen(true);
  };

  const handleOpenEdit = (entry: any) => {
    setSelectedEntryIdForPhotos(null);
    setEntryToEdit(entry);
    setIsEntryModalOpen(true);
  };

  const handleOpenDelete = (entry: any) => {
    setEntryToDelete(entry);
    setIsDeleteModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white font-sans flex flex-col">
      {/* Team Lead Dedicated Header */}
      <header className="w-full bg-[#050B16] border-b border-white/10 px-4 sm:px-8 py-4 sticky top-0 z-40 backdrop-blur-md shadow-xl">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          {/* Logo & Section Identity */}
          <div className="flex items-center gap-4">
            <div className="h-12 px-3 py-1 bg-white rounded-xl shadow-md border border-white/20 flex items-center justify-center shrink-0">
              <img
                src="/cubetech-logo.png"
                alt="Cube Highways"
                className="h-full w-auto max-h-9 object-contain"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00E599]/15 border border-[#00E599]/30 text-[#00E599] text-[10px] font-bold uppercase tracking-wider mb-0.5">
                <Route className="w-3 h-3" />
                <span>Field Operations Portal</span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                NH-334 Muzaffarnagar – Haridwar (KM 130+560 to KM 206+220)
              </h1>
            </div>
          </div>

          {/* User Info Capsule & Logout */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <HardHat className="w-4 h-4 text-[#00E599]" />
              </div>
              <div className="flex flex-col text-left">
                <span className="font-bold text-white leading-none">
                  {user?.fullName || user?.email}
                </span>
                <span className="text-[10px] text-emerald-400 uppercase tracking-wider mt-0.5 font-bold">
                  Field Team Lead
                </span>
              </div>
            </div>

            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-xs font-bold transition-colors cursor-pointer"
              title="Sign Out of Portal"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Field Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top Control Bar & Action */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#08101E] border border-white/10 shadow-lg">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <HardHat className="w-5 h-5 text-[#00E599]" />
              <span>Daily Progress Submissions</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Record daily work quantities and Before/After verification photos on your assigned corridor section.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchMyEntries}
              disabled={isLoading}
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs transition-colors cursor-pointer"
              title="Refresh submissions list"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#00E599]' : ''}`} />
            </button>

            <button
              onClick={handleOpenNewEntry}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg shadow-[#00E599]/25 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>New Daily Work Entry</span>
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300">
          <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
            Filters:
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Side:</span>
            <select
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value as any)}
              className="bg-[#0A1220] border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-[#00E599]"
            >
              <option value="ALL">All Sides</option>
              <option value="LHS">LHS (Left Hand Side)</option>
              <option value="RHS">RHS (Right Hand Side)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Work Date:</span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-[#0A1220] border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-[#00E599]"
            />
            {dateFilter && (
              <button
                onClick={() => setDateFilter('')}
                className="text-[10px] text-slate-400 hover:text-white underline"
              >
                Clear
              </button>
            )}
          </div>

          <div className="ml-auto text-slate-400 text-[11px] font-mono">
            Showing <strong>{entries.length}</strong> submitted entries
          </div>
        </div>

        {/* Error Notice */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Entries Table */}
        <div className="rounded-2xl border border-white/10 bg-[#060D1A] overflow-hidden shadow-2xl">
          {isLoading ? (
            <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
              <RefreshCw className="w-6 h-6 animate-spin text-[#00E599]" />
              <span className="text-xs font-mono">Loading your submitted work entries...</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-3">
              <HardHat className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-sm font-semibold text-slate-300">No daily work entries submitted yet</p>
              <p className="text-xs text-slate-500">
                Click "+ New Daily Work Entry" above to submit today's highway progress.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0B1424] text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Activity</th>
                    <th className="py-3 px-4">Carriageway</th>
                    <th className="py-3 px-4">Chainage Range</th>
                    <th className="py-3 px-4">Achieved Qty</th>
                    <th className="py-3 px-4">Photo Compliance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-200">
                  {entries.map((entry) => {
                    const isExpanded = expandedEntryId === entry._id;
                    const isVerified = entry.isVerified;

                    return (
                      <React.Fragment key={entry._id}>
                        <tr className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-white whitespace-nowrap">
                            <span className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {entry.workDate}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-white">
                            <span className="flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-[#00E599]" />
                              {entry.activityName}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] font-mono font-bold">
                              {entry.side} &bull; {entry.lane}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-300 whitespace-nowrap">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-cyan-400" />
                              KM {entry.fromChainageText || (entry.fromChainageM / 1000).toFixed(3)} → KM{' '}
                              {entry.toChainageText || (entry.toChainageM / 1000).toFixed(3)}
                              <span className="text-[10px] text-slate-500 ml-1">
                                ({entry.lengthM}m)
                              </span>
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-white whitespace-nowrap">
                            {entry.status === 'PLANNED' || entry.entryStage === 'BEFORE' ? (
                              <div>
                                <span className="text-blue-300 font-sans text-xs font-semibold">
                                  {entry.plannedQty || entry.calculatedQty || 0} {entry.unit}
                                </span>
                                <span className="text-[10px] text-blue-400 block font-normal font-sans">
                                  Planned (Pending Actual)
                                </span>
                              </div>
                            ) : entry.status === 'PARTIALLY_COMPLETED' ? (
                              <div>
                                <span className="text-amber-300 font-sans text-xs font-semibold">
                                  {entry.actualAchievedQty || entry.achievedToday} / {entry.plannedQty} {entry.unit}
                                </span>
                                <span className="text-[10px] text-amber-400 block font-normal font-sans">
                                  Pending: {entry.pendingQty} {entry.unit} ({entry.achievementPercent || 0}%)
                                </span>
                              </div>
                            ) : (
                              <div>
                                <span className="text-emerald-300 font-sans text-xs font-semibold">
                                  {entry.actualAchievedQty || entry.achievedToday} {entry.unit}
                                </span>
                                <span className="text-[10px] text-emerald-400 block font-normal font-sans">
                                  100% Completed
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {entry.status === 'PLANNED' || entry.entryStage === 'BEFORE' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/35 text-blue-300 font-bold text-[10px]">
                                <Clock className="w-3 h-3 text-blue-400" />
                                <span>PLANNED</span>
                              </span>
                            ) : entry.status === 'PARTIALLY_COMPLETED' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px]">
                                <AlertTriangle className="w-3 h-3 text-amber-400" />
                                <span>PARTIAL ({entry.achievementPercent || 0}%)</span>
                              </span>
                            ) : isVerified ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-[10px]">
                                <CheckCircle2 className="w-3 h-3 text-[#00E599]" />
                                <span>VERIFIED</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold text-[10px]">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>COMPLETED</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              onClick={() => toggleRowExpand(entry._id)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                              title="View photo proof and engineering details"
                            >
                              <span>Photos & Details</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5 text-[#00E599]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </button>

                            {entry.status === 'PLANNED' || entry.entryStage === 'BEFORE' || entry.status === 'PARTIALLY_COMPLETED' ? (
                              <button
                                onClick={() => handleOpenEdit(entry)}
                                className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#00E599]/20 to-[#00B377]/20 hover:from-[#00E599]/30 hover:to-[#00B377]/30 text-[#00E599] border border-[#00E599]/40 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                                title="Enter evening actual execution details for this plan"
                              >
                                <ArrowRight className="w-3.5 h-3.5 text-[#00E599]" />
                                <span>Enter Evening Actual Work →</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleOpenEdit(entry)}
                                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                                title="Edit this daily work entry"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit Entry</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleOpenDelete(entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                              title="Delete this daily work entry (soft delete)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Entry</span>
                            </button>
                          </td>
                        </tr>

                        {/* Expanded Photos & Technical Details Drawer */}
                        {isExpanded && (
                          <tr className="bg-[#050A14] border-b border-white/10">
                            <td colSpan={7} className="p-4 sm:p-6 space-y-4">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-white/5 border border-white/5 text-xs text-slate-300">
                                <div className="space-y-1">
                                  <span className="text-[10px] uppercase text-blue-400 font-bold block">
                                    📋 Morning Planned Execution:
                                  </span>
                                  <span className="font-mono text-white block">
                                    Ch. {entry.plannedFromChainageText || (entry.fromChainageM / 1000).toFixed(3)} → {entry.plannedToChainageText || (entry.toChainageM / 1000).toFixed(3)} ({entry.plannedLengthM || entry.lengthM}m)
                                  </span>
                                  <span className="text-[11px] text-slate-400 block font-mono">
                                    Width: {entry.plannedWidthM ?? entry.widthM ?? '3.5'}m | Depth: {entry.plannedDepthM ? `${Number(entry.plannedDepthM).toFixed(3)}m` : (entry.plannedDepthMm ? `${(Number(entry.plannedDepthMm) > 1 ? Number(entry.plannedDepthMm) / 1000 : Number(entry.plannedDepthMm)).toFixed(3)}m` : (entry.depthMm ? `${(Number(entry.depthMm) > 1 ? Number(entry.depthMm) / 1000 : Number(entry.depthMm)).toFixed(3)}m` : 'N/A'))} | Plan: <strong className="text-white">{entry.plannedQty || entry.calculatedQty || 'N/A'} {entry.unit}</strong>
                                  </span>
                                  {entry.plannedRemarks && (
                                    <span className="italic text-[11px] text-slate-400 block">
                                      Plan Note: {entry.plannedRemarks}
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-1">
                                  <span className="text-[10px] uppercase text-[#00E599] font-bold block">
                                    ⚡ Evening Actual Execution:
                                  </span>
                                  <span className="font-mono text-white block">
                                    {entry.actualFromChainageM !== null && entry.actualFromChainageM !== undefined
                                      ? `Ch. ${(entry.actualFromChainageM / 1000).toFixed(3)} → ${(entry.actualToChainageM / 1000).toFixed(3)} (${entry.actualLengthM || 0}m)`
                                      : 'Not yet recorded (Pending evening survey)'}
                                  </span>
                                  <span className="text-[11px] text-slate-400 block font-mono">
                                    Achieved: <strong className="text-[#00E599]">{entry.actualAchievedQty ?? entry.achievedToday ?? 0} {entry.unit}</strong>
                                  </span>
                                  {entry.actualRemarks && (
                                    <span className="italic text-[11px] text-slate-400 block">
                                      Field Note: {entry.actualRemarks}
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-1">
                                  <span className="text-[10px] uppercase text-amber-400 font-bold block">
                                    📊 Planned vs Actual Balance:
                                  </span>
                                  <div className="flex items-center justify-between text-xs font-mono">
                                    <span className="text-slate-400">Pending Qty:</span>
                                    <span className="font-bold text-amber-300">{entry.pendingQty ?? 0} {entry.unit}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-xs font-mono">
                                    <span className="text-slate-400">Achievement:</span>
                                    <span className="font-bold text-emerald-400">{entry.achievementPercent ?? (entry.entryStage === 'BEFORE' ? 0 : 100)}%</span>
                                  </div>
                                  <div className="flex items-center justify-between text-xs font-mono">
                                    <span className="text-slate-400">Status:</span>
                                    <span className="font-bold text-white">{entry.status || (entry.entryStage === 'BEFORE' ? 'PLANNED' : 'COMPLETED')}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Photo Gallery Previews */}
                              <div>
                                <h4 className="text-xs font-bold text-white flex items-center gap-1.5 mb-3">
                                  <Camera className="w-3.5 h-3.5 text-[#00E599]" />
                                  <span>Site Verification Photos & Official Reasons</span>
                                </h4>

                                {isLoadingDetails ? (
                                  <div className="p-6 text-center text-slate-400 flex items-center justify-center gap-2 text-xs">
                                    <RefreshCw className="w-4 h-4 animate-spin text-[#00E599]" />
                                    <span>Loading photo records...</span>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* BEFORE PHOTOS */}
                                    <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-emerald-400">BEFORE WORK</span>
                                        <span className="text-[11px] text-slate-400">
                                          {entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'BEFORE').length || 0} photos
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap gap-2 pt-1">
                                        {entryPhotosMap[entry._id]?.photos
                                          .filter((p) => p.photoType === 'BEFORE')
                                          .map((photo) =>
                                            photo.uploadStatus === 'NOT_AVAILABLE' ? (
                                              <div
                                                key={photo._id}
                                                className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs w-full"
                                              >
                                                <div className="font-bold">Photo Marked Unavailable:</div>
                                                <div className="italic text-[11px]">{photo.unavailableReason}</div>
                                              </div>
                                            ) : (
                                              <div
                                                key={photo._id}
                                                onClick={() => {
                                                  const stagePhotos = entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED') || [];
                                                  const idx = stagePhotos.findIndex((p) => p._id === photo._id);
                                                  setLightboxState({
                                                    isOpen: true,
                                                    entryId: entry._id,
                                                    photos: stagePhotos,
                                                    initialIndex: idx >= 0 ? idx : 0,
                                                  });
                                                }}
                                                className="w-24 h-24 rounded-lg overflow-hidden border border-white/15 hover:border-[#00E599]/60 bg-black relative group cursor-pointer shadow-md hover:shadow-[#00E599]/10 transition-all"
                                                title={`Click to view enlarged before photo: ${photo.originalFileName || ''}`}
                                              >
                                                <AuthenticatedImage
                                                  src={`/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(photo.storageKey)}`}
                                                  alt={photo.originalFileName || 'Before Photo'}
                                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 text-white text-[10px] font-semibold backdrop-blur-[1px]">
                                                  <Maximize2 className="w-3.5 h-3.5 text-[#00E599]" />
                                                  <span>View</span>
                                                </div>
                                              </div>
                                            )
                                          )}
                                        {(!entryPhotosMap[entry._id] ||
                                          entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'BEFORE').length === 0) && (
                                          <span className="text-xs text-slate-500 italic">No Before photos uploaded</span>
                                        )}
                                      </div>
                                    </div>

                                    {/* AFTER PHOTOS */}
                                    <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-cyan-400">AFTER WORK</span>
                                        <span className="text-[11px] text-slate-400">
                                          {entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'AFTER').length || 0} photos
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap gap-2 pt-1">
                                        {entryPhotosMap[entry._id]?.photos
                                          .filter((p) => p.photoType === 'AFTER')
                                          .map((photo) =>
                                            photo.uploadStatus === 'NOT_AVAILABLE' ? (
                                              <div
                                                key={photo._id}
                                                className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs w-full"
                                              >
                                                <div className="font-bold">Photo Marked Unavailable:</div>
                                                <div className="italic text-[11px]">{photo.unavailableReason}</div>
                                              </div>
                                            ) : (
                                              <div
                                                key={photo._id}
                                                onClick={() => {
                                                  const stagePhotos = entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED') || [];
                                                  const idx = stagePhotos.findIndex((p) => p._id === photo._id);
                                                  setLightboxState({
                                                    isOpen: true,
                                                    entryId: entry._id,
                                                    photos: stagePhotos,
                                                    initialIndex: idx >= 0 ? idx : 0,
                                                  });
                                                }}
                                                className="w-24 h-24 rounded-lg overflow-hidden border border-white/15 hover:border-[#00E599]/60 bg-black relative group cursor-pointer shadow-md hover:shadow-[#00E599]/10 transition-all"
                                                title={`Click to view enlarged after photo: ${photo.originalFileName || ''}`}
                                              >
                                                <AuthenticatedImage
                                                  src={`/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(photo.storageKey)}`}
                                                  alt={photo.originalFileName || 'After Photo'}
                                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 text-white text-[10px] font-semibold backdrop-blur-[1px]">
                                                  <Maximize2 className="w-3.5 h-3.5 text-[#00E599]" />
                                                  <span>View</span>
                                                </div>
                                              </div>
                                            )
                                          )}
                                        {(!entryPhotosMap[entry._id] ||
                                          entryPhotosMap[entry._id]?.photos.filter((p) => p.photoType === 'AFTER').length === 0) && (
                                          <span className="text-xs text-slate-500 italic">No After photos uploaded</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Work Entry & Photo Upload Modal */}
      {/* Centered Enlarged Photo Lightbox Preview */}
      <PhotoLightboxModal
        isOpen={lightboxState.isOpen}
        onClose={() => setLightboxState((prev) => ({ ...prev, isOpen: false }))}
        entryId={lightboxState.entryId}
        photos={lightboxState.photos}
        initialIndex={lightboxState.initialIndex}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setEntryToDelete(null);
        }}
        entry={entryToDelete}
        onDeleted={fetchMyEntries}
      />

      <DailyWorkEntryModal
        isOpen={isEntryModalOpen}
        onClose={() => {
          setIsEntryModalOpen(false);
          setSelectedEntryIdForPhotos(null);
          setEntryToEdit(null);
        }}
        existingEntryId={selectedEntryIdForPhotos}
        entryToEdit={entryToEdit}
        onEntryCreatedOrUpdated={fetchMyEntries}
      />
    </div>
  );
};
