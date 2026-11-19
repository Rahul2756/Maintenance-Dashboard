import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AuthenticatedImage } from './AuthenticatedImage';
import {
  HardHat,
  PlusCircle,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Calendar,
  Layers,
  MapPin,
  FileText,
  Clock,
  Filter,
  Loader2,
  Camera,
  AlertCircle,
  LogIn,
} from 'lucide-react';

interface FieldWorkEntriesModuleProps {
  onOpenNewEntry: () => void;
  onOpenEntryPhotos: (entryId: string) => void;
  refreshTrigger: number;
}

export const FieldWorkEntriesModule: React.FC<FieldWorkEntriesModuleProps> = ({
  onOpenNewEntry,
  onOpenEntryPhotos,
  refreshTrigger,
}) => {
  const { apiFetch, isAuthenticated, user, openLoginModal } = useAuth();

  const [entries, setEntries] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [sideFilter, setSideFilter] = useState<'ALL' | 'LHS' | 'RHS'>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Expanded row tracking
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [entryPhotosMap, setEntryPhotosMap] = useState<Record<string, { photos: any[]; verification: any }>>({});
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  // Fetch Work Entries
  const fetchEntries = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    let query = '?limit=50';
    if (sideFilter !== 'ALL') query += `&side=${sideFilter}`;
    if (dateFilter) query += `&workDate=${dateFilter}`;

    try {
      const res = await apiFetch(`/api/work-entries${query}`);
      const fetchedEntries = Array.isArray(res.data) ? res.data : [];
      setEntries(fetchedEntries);
    } catch (err: any) {
      setError(err.message || 'Failed to load daily work entries.');
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, sideFilter, dateFilter]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries, refreshTrigger]);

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

  const handleNewClick = () => {
    if (!isAuthenticated) {
      openLoginModal();
    } else {
      onOpenNewEntry();
    }
  };

  return (
    <div className="w-full space-y-5 font-sans">
      {/* Top Banner & Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#060D17]/90 border border-white/10 backdrop-blur-md shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00E599]/20 to-[#00E599]/5 border border-[#00E599]/30 flex items-center justify-center text-[#00E599]">
            <HardHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white tracking-tight leading-tight">
              Daily Field Work Entries & Compliance Log
            </h2>
            <p className="text-xs text-slate-400">
              Corridor maintenance submissions with independent Before & After photo verification
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Side Filter */}
          <div className="flex items-center bg-[#141C2B] border border-white/10 rounded-xl p-0.5 text-xs">
            {(['ALL', 'LHS', 'RHS'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSideFilter(s)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  sideFilter === s
                    ? 'bg-[#00E599] text-black shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#141C2B] border border-white/10 rounded-xl text-xs text-white">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent text-white focus:outline-none text-xs"
            />
            {dateFilter && (
              <button onClick={() => setDateFilter('')} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            )}
          </div>

          {/* Refresh */}
          <button
            onClick={fetchEntries}
            disabled={isLoading}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Refresh Entries"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#00E599]' : ''}`} />
          </button>

          {/* New Entry Button */}
          <button
            onClick={handleNewClick}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E599] hover:bg-[#00F5A3] text-black text-xs font-bold transition-all shadow-md shadow-[#00E599]/20 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Daily Work Entry</span>
          </button>
        </div>
      </div>

      {/* Unauthenticated notice banner if user is viewing logged-out */}
      {!isAuthenticated && (
        <div className="p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5 text-cyan-200">
            <LogIn className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              You are viewing field entries in read-only mode. Sign in as <strong>Team Lead</strong> or <strong>Admin</strong> to submit entries and attach Before/After photos.
            </span>
          </div>
          <button
            onClick={openLoginModal}
            className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {/* Content Area */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3 bg-[#060D17]/60 rounded-2xl border border-white/10">
          <Loader2 className="w-6 h-6 animate-spin text-[#00E599]" />
          <span className="text-sm">Loading field work entries from live database...</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3 bg-[#060D17]/60 rounded-2xl border border-white/10">
          <HardHat className="w-8 h-8 text-slate-500" />
          <p className="text-sm text-slate-300 font-semibold">No daily work entries found matching filters.</p>
          <p className="text-xs text-slate-500">Click &quot;New Daily Work Entry&quot; above to submit highway maintenance progress.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const isExpanded = expandedEntryId === entry._id;
            const details = entryPhotosMap[entry._id];
            const isVerified = details?.verification?.isVerified;

            return (
              <div
                key={entry._id}
                className={`rounded-2xl border transition-all overflow-hidden ${
                  isExpanded ? 'bg-[#08111F] border-[#00E599]/40 shadow-xl' : 'bg-[#060D17]/80 border-white/10 hover:border-white/20'
                }`}
              >
                {/* Entry Row Summary */}
                <div
                  onClick={() => toggleRowExpand(entry._id)}
                  className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer select-none"
                >
                  {/* Left Column: Date & Activity */}
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-[#141C2B] border border-white/10 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] text-slate-400 uppercase leading-none font-semibold">
                        {new Date(entry.workDate).toLocaleString('en-US', { month: 'short' })}
                      </span>
                      <span className="text-base font-extrabold text-white font-mono leading-tight">
                        {entry.workDate.split('-')[2] || ''}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{entry.activityName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-slate-300">
                          {entry.side} - {entry.lane}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-3 mt-1 font-mono">
                        <span>Ch. {entry.fromChainageM}m → {entry.toChainageM}m ({entry.lengthM}m)</span>
                        <span className="text-slate-600">•</span>
                        <span className="text-slate-300 font-sans">
                          Lead: <strong>{entry.teamLeadId?.fullName || entry.teamLeadId?.email || 'Assigned Lead'}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Quantity & Photo Status */}
                  <div className="flex items-center gap-4 sm:gap-6">
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Achieved Qty</span>
                      <span className="text-base sm:text-lg font-extrabold text-[#00E599] font-mono leading-tight">
                        {entry.achievedToday} {entry.unit}
                      </span>
                    </div>

                    {/* Verification Status Pill */}
                    <div>
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                          <CheckCircle2 className="w-4 h-4 text-[#00E599]" />
                          <span className="hidden sm:inline">Verified</span>
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEntryPhotos(entry._id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                          title="Click to view or upload Before/After photos"
                        >
                          <Camera className="w-4 h-4 text-amber-400" />
                          <span>Photos</span>
                        </button>
                      )}
                    </div>

                    {/* Expand Arrow */}
                    <div className="text-slate-500">
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Details & Photos Accordion */}
                {isExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-white/10 bg-[#040810]/70 space-y-4">
                    {isLoadingDetails && !details ? (
                      <div className="py-6 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#00E599]" />
                        <span>Loading photo verification records...</span>
                      </div>
                    ) : (
                      <>
                        {/* Specs Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-[#0F172A] border border-white/10 text-xs">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase">Width</span>
                            <span className="text-white font-mono font-bold">{entry.widthM ? `${entry.widthM} m` : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase">Depth</span>
                            <span className="text-white font-mono font-bold">
                              {entry.depthM ? `${Number(entry.depthM).toFixed(3)} m` : (entry.depthMm ? `${(Number(entry.depthMm) > 1 ? Number(entry.depthMm) / 1000 : Number(entry.depthMm)).toFixed(3)} m` : 'N/A')}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase">Calculated Qty</span>
                            <span className="text-white font-mono font-bold">{entry.calculatedQty ? `${entry.calculatedQty} ${entry.unit}` : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase">Variance</span>
                            <span className="text-white font-mono font-bold">{entry.varianceQty ?? 0} {entry.unit}</span>
                          </div>
                        </div>

                        {entry.remarks && (
                          <p className="text-xs text-slate-300 italic bg-white/5 p-2 rounded-lg border border-white/5">
                            Note: {entry.remarks}
                          </p>
                        )}

                        {/* Photo Galleries (Before & After) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                          {/* Before Photos */}
                          <div className="p-3 rounded-xl bg-[#0B1320] border border-white/10 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-400" />
                                Before Work Stage
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {details?.photos?.filter((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED').length || 0} Photo(s)
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {details?.photos
                                ?.filter((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED')
                                .map((p) => (
                                  <div key={p._id} className="relative rounded-lg overflow-hidden border border-white/10 aspect-video bg-black">
                                    <AuthenticatedImage
                                      src={`/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(p.storageKey)}`}
                                      alt={p.originalFileName}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                ))}
                            </div>

                            {details?.photos?.find((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'NOT_AVAILABLE') && (
                              <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300">
                                <strong>Unavailable Reason: </strong>
                                {details.photos.find((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'NOT_AVAILABLE').unavailableReason}
                              </div>
                            )}
                          </div>

                          {/* After Photos */}
                          <div className="p-3 rounded-xl bg-[#0B1320] border border-white/10 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#00E599] flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#00E599]" />
                                After Work Stage
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {details?.photos?.filter((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED').length || 0} Photo(s)
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {details?.photos
                                ?.filter((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED')
                                .map((p) => (
                                  <div key={p._id} className="relative rounded-lg overflow-hidden border border-white/10 aspect-video bg-black">
                                    <AuthenticatedImage
                                      src={`/api/work-entries/${entry._id}/photos/file/${encodeURIComponent(p.storageKey)}`}
                                      alt={p.originalFileName}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                ))}
                            </div>

                            {details?.photos?.find((p) => p.photoType === 'AFTER' && p.uploadStatus === 'NOT_AVAILABLE') && (
                              <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300">
                                <strong>Unavailable Reason: </strong>
                                {details.photos.find((p) => p.photoType === 'AFTER' && p.uploadStatus === 'NOT_AVAILABLE').unavailableReason}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Button to reopen photo compliance */}
                        <div className="flex justify-end pt-2">
                          <button
                            onClick={() => onOpenEntryPhotos(entry._id)}
                            className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <Camera className="w-3.5 h-3.5 text-[#00E599]" />
                            <span>Manage / Upload Photos</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
