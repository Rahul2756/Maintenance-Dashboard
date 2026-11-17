import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AuthenticatedImage } from '../field/AuthenticatedImage';
import { ActualDPRRow } from '../../types/dpr';
import { formatChainageKm, formatChainagePlus } from '../../utils/excelParser';
import {
  X,
  Camera,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Calendar,
  Layers,
  MapPin,
  User,
  Clock,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  HardHat,
  FileText,
  Loader2,
  Download,
} from 'lucide-react';

interface AdminPhotoViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  row: ActualDPRRow | null;
}

export const AdminPhotoViewerModal: React.FC<AdminPhotoViewerModalProps> = ({
  isOpen,
  onClose,
  row,
}) => {
  const { apiFetch } = useAuth();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<any>(null);

  // Enlarged photo preview state
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);

  // Fetch photos whenever modal opens with a valid entry ID
  useEffect(() => {
    if (!isOpen || !row) {
      setPhotos([]);
      setVerificationStatus(null);
      setError(null);
      setSelectedPhotoIndex(null);
      return;
    }

    const entryId = row.workEntryId || (row.id.startsWith('tl-entry-') ? row.id.replace('tl-entry-', '') : null);

    if (!entryId) {
      setIsLoading(false);
      setPhotos([]);
      setVerificationStatus(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    apiFetch(`/api/work-entries/${entryId}/photos`)
      .then((res) => {
        if (res && res.data) {
          setPhotos(res.data.photos || []);
          setVerificationStatus(res.data.verificationStatus || null);
        } else {
          setPhotos([]);
        }
      })
      .catch((err) => {
        console.warn('Failed to load photos for entry:', entryId, err);
        setError(err.message || 'Failed to retrieve photo proof from backend.');
        setPhotos([]);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen, row, apiFetch]);

  // Handle ESC key to close modal or close enlarged preview
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        if (selectedPhotoIndex !== null) {
          setSelectedPhotoIndex(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedPhotoIndex, onClose]);

  if (!isOpen || !row) return null;

  const entryId = row.workEntryId || (row.id.startsWith('tl-entry-') ? row.id.replace('tl-entry-', '') : null);
  const fromM = row.rawFromChainage || Math.round((row.fromChainage || 0) * 1000);
  const toM = row.rawToChainage || Math.round((row.toChainage || 0) * 1000);
  const fromChFmt = formatChainagePlus(fromM / 1000);
  const toChFmt = formatChainagePlus(toM / 1000);
  const lenM = row.lengthM || Math.abs(toM - fromM);

  const beforeUploaded = photos.filter((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'UPLOADED');
  const afterUploaded = photos.filter((p) => p.photoType === 'AFTER' && p.uploadStatus === 'UPLOADED');
  const beforeUnavailable = photos.find((p) => p.photoType === 'BEFORE' && p.uploadStatus === 'NOT_AVAILABLE');
  const afterUnavailable = photos.find((p) => p.photoType === 'AFTER' && p.uploadStatus === 'NOT_AVAILABLE');

  // Group photos by evidence category
  const groupPhotosByCategory = (photoList: any[]) => {
    const groups: Record<string, any[]> = {};
    photoList.forEach((p) => {
      const cat = p.evidenceCategory || 'General Evidence';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });
    return groups;
  };

  const beforeGroups = groupPhotosByCategory(beforeUploaded);
  const afterGroups = groupPhotosByCategory(afterUploaded);

  const allUploadedPhotos = [...beforeUploaded, ...afterUploaded];
  const isVerified = verificationStatus?.isVerified ?? (beforeUploaded.length > 0 && afterUploaded.length > 0);

  const activeEnlargedPhoto = selectedPhotoIndex !== null ? allUploadedPhotos[selectedPhotoIndex] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl bg-[#0B111E] border border-white/10 rounded-2xl shadow-2xl shadow-black/80 flex flex-col max-h-[92vh] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0E1726]/80 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-bold text-white tracking-wide">
                  Field Photo Verification Proof
                </h3>
                {isVerified ? (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified Proof</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Pending Compliance</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Before & After execution proof for {row.activity} stretch on NH-334
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Work Entry Details Summary Bar */}
        <div className="px-6 py-3.5 bg-black/40 border-b border-white/5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-xs font-mono">
          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Work Date</span>
            <span className="text-slate-200 font-bold flex items-center gap-1 mt-0.5">
              <Calendar className="w-3 h-3 text-cyan-400" />
              {row.date}
            </span>
          </div>

          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Activity</span>
            <span className="text-cyan-300 font-bold block mt-0.5">
              {row.activity}
            </span>
          </div>

          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Side & Lane</span>
            <span className="text-slate-200 font-semibold block mt-0.5">
              {row.side} • {row.lane || 'MCW'}
            </span>
          </div>

          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Chainage Span</span>
            <span className="text-white font-bold block mt-0.5 truncate" title={`${fromChFmt} → ${toChFmt}`}>
              {fromChFmt} → {toChFmt}
            </span>
          </div>

          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Achieved Output</span>
            <span className="text-emerald-400 font-bold block mt-0.5">
              {row.achievedToday.toLocaleString()} {row.unit || 'sqm'}
            </span>
          </div>

          <div>
            <span className="text-slate-500 text-[10px] uppercase block">Team Lead</span>
            <span className="text-slate-300 font-semibold flex items-center gap-1 mt-0.5 truncate" title={row.teamLeadName || 'Field Team'}>
              <HardHat className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">{row.teamLeadName || 'Field Team'}</span>
            </span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
              <span className="text-xs text-slate-400 font-mono">
                Retrieving authenticated photo proof from secure storage...
              </span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-mono space-y-1">
              <div className="flex items-center gap-2 font-bold text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Error Loading Photo Records</span>
              </div>
              <p>{error}</p>
            </div>
          ) : !entryId ? (
            <div className="p-8 text-center text-slate-400 text-xs font-mono bg-white/[0.02] border border-white/5 rounded-xl space-y-2">
              <Camera className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-slate-300 font-bold">Historical Excel Record</div>
              <p className="max-w-md mx-auto text-slate-500">
                This entry originates from historical Excel DPR data. Photo proof upload is supported for live Team Lead submissions through the Field Work Portal.
              </p>
            </div>
          ) : (
            <>
              {/* Photo Comparison Split Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 1. BEFORE Photos Column */}
                <div className="space-y-3 p-4 rounded-xl bg-[#080E18] border border-cyan-500/20 shadow-inner">
                  <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50" />
                      <h4 className="text-xs font-bold text-cyan-200 uppercase font-mono tracking-wider">
                        Before Execution Stage
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-500/30">
                      {beforeUploaded.length} {beforeUploaded.length === 1 ? 'Photo' : 'Photos'}
                    </span>
                  </div>

                  {beforeUploaded.length > 0 ? (
                    <div className="space-y-4">
                      {Object.entries(beforeGroups).map(([categoryName, groupPhotos]) => (
                        <div key={categoryName} className="space-y-2 p-2.5 rounded-lg bg-black/40 border border-cyan-500/10">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[11px] font-bold text-cyan-300 uppercase font-mono tracking-wider flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                              <span>{categoryName}</span>
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-500/30 font-semibold">
                              {groupPhotos.length} {groupPhotos.length === 1 ? 'photo' : 'photos'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {groupPhotos.map((photo) => {
                              const globalIdx = allUploadedPhotos.findIndex((p) => p._id === photo._id);
                              return (
                                <div
                                  key={photo._id}
                                  className="group relative rounded-xl overflow-hidden border border-white/10 bg-black aspect-video cursor-pointer hover:border-cyan-400/60 transition-all shadow-md"
                                  onClick={() => setSelectedPhotoIndex(globalIdx)}
                                >
                                  <AuthenticatedImage
                                    src={`/api/work-entries/${entryId}/photos/file/${encodeURIComponent(photo.storageKey)}`}
                                    alt={photo.originalFileName || 'Before work photo'}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />

                                  {/* Evidence Category Badge */}
                                  <div className="absolute top-1.5 left-1.5 z-10 max-w-[90%]">
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-black/85 backdrop-blur-xs text-[9px] font-bold text-cyan-300 border border-cyan-500/40 shadow truncate">
                                      {photo.evidenceCategory || 'General Evidence'}
                                    </span>
                                  </div>

                                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                                    <span className="self-end px-1.5 py-0.5 rounded bg-black/60 text-[10px] text-cyan-300 font-mono flex items-center gap-1">
                                      <Maximize2 className="w-3 h-3" />
                                      <span>Click to Enlarge</span>
                                    </span>
                                    <div className="text-[10px] font-mono text-slate-300 truncate">
                                      <div>{photo.originalFileName}</div>
                                      {photo.evidenceDescription && (
                                        <div className="text-[9px] text-cyan-300 truncate italic">
                                          Note: {photo.evidenceDescription}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : beforeUnavailable ? (
                    <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-mono space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Before Photos Not Available</span>
                      </div>
                      <p className="text-slate-300">
                        <strong>Reason:</strong> {beforeUnavailable.unavailableReason}
                      </p>
                      {beforeUnavailable.unavailableNotes && (
                        <p className="text-slate-400 text-[11px]">
                          <strong>Notes:</strong> {beforeUnavailable.unavailableNotes}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-500 font-mono bg-white/[0.01] rounded-lg border border-white/5">
                      No Before Photos Uploaded
                    </div>
                  )}
                </div>

                {/* 2. AFTER Photos Column */}
                <div className="space-y-3 p-4 rounded-xl bg-[#080E18] border border-emerald-500/20 shadow-inner">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-500/20">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
                      <h4 className="text-xs font-bold text-emerald-200 uppercase font-mono tracking-wider">
                        After Completion Stage
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/30">
                      {afterUploaded.length} {afterUploaded.length === 1 ? 'Photo' : 'Photos'}
                    </span>
                  </div>

                  {afterUploaded.length > 0 ? (
                    <div className="space-y-4">
                      {Object.entries(afterGroups).map(([categoryName, groupPhotos]) => (
                        <div key={categoryName} className="space-y-2 p-2.5 rounded-lg bg-black/40 border border-emerald-500/10">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[11px] font-bold text-emerald-300 uppercase font-mono tracking-wider flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              <span>{categoryName}</span>
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 font-semibold">
                              {groupPhotos.length} {groupPhotos.length === 1 ? 'photo' : 'photos'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {groupPhotos.map((photo) => {
                              const globalIdx = allUploadedPhotos.findIndex((p) => p._id === photo._id);
                              return (
                                <div
                                  key={photo._id}
                                  className="group relative rounded-xl overflow-hidden border border-white/10 bg-black aspect-video cursor-pointer hover:border-emerald-400/60 transition-all shadow-md"
                                  onClick={() => setSelectedPhotoIndex(globalIdx)}
                                >
                                  <AuthenticatedImage
                                    src={`/api/work-entries/${entryId}/photos/file/${encodeURIComponent(photo.storageKey)}`}
                                    alt={photo.originalFileName || 'After work photo'}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  />

                                  {/* Evidence Category Badge */}
                                  <div className="absolute top-1.5 left-1.5 z-10 max-w-[90%]">
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-black/85 backdrop-blur-xs text-[9px] font-bold text-emerald-300 border border-emerald-500/40 shadow truncate">
                                      {photo.evidenceCategory || 'General Evidence'}
                                    </span>
                                  </div>

                                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                                    <span className="self-end px-1.5 py-0.5 rounded bg-black/60 text-[10px] text-emerald-300 font-mono flex items-center gap-1">
                                      <Maximize2 className="w-3 h-3" />
                                      <span>Click to Enlarge</span>
                                    </span>
                                    <div className="text-[10px] font-mono text-slate-300 truncate">
                                      <div>{photo.originalFileName}</div>
                                      {photo.evidenceDescription && (
                                        <div className="text-[9px] text-emerald-300 truncate italic">
                                          Note: {photo.evidenceDescription}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : afterUnavailable ? (
                    <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-mono space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>After Photos Not Available</span>
                      </div>
                      <p className="text-slate-300">
                        <strong>Reason:</strong> {afterUnavailable.unavailableReason}
                      </p>
                      {afterUnavailable.unavailableNotes && (
                        <p className="text-slate-400 text-[11px]">
                          <strong>Notes:</strong> {afterUnavailable.unavailableNotes}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-500 font-mono bg-white/[0.01] rounded-lg border border-white/5">
                      No After Photos Uploaded
                    </div>
                  )}
                </div>
              </div>

              {/* Remarks Section */}
              {row.remarks && (
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 text-xs font-mono space-y-1">
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">Field Team Remarks</span>
                  <p className="text-slate-300 italic">"{row.remarks}"</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-white/10 bg-[#0E1726]/80 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            <span>NH-334 Verified Highway Maintenance System</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 hover:text-white font-semibold transition-colors cursor-pointer"
          >
            Close Viewer
          </button>
        </div>
      </div>

      {/* Enlarged Full-Resolution Lightbox Overlay */}
      {activeEnlargedPhoto && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/95 backdrop-blur-lg"
          onClick={() => setSelectedPhotoIndex(null)}
        >
          <div
            className="relative max-w-5xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar with Stage, Category & Close */}
            <div className="w-full flex items-center justify-between text-white font-mono text-xs mb-3 px-2 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-1 rounded-md font-bold uppercase tracking-wider ${
                    activeEnlargedPhoto.photoType === 'BEFORE'
                      ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/40'
                      : 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {activeEnlargedPhoto.photoType} Work Stage ({selectedPhotoIndex! + 1} of {allUploadedPhotos.length})
                </span>

                {activeEnlargedPhoto.evidenceCategory && (
                  <span className="px-2.5 py-1 rounded-md font-bold text-xs bg-cyan-950/90 text-cyan-200 border border-cyan-500/40 flex items-center gap-1">
                    <span className="text-slate-400 font-normal">Evidence:</span>
                    <span>{activeEnlargedPhoto.evidenceCategory}</span>
                    {activeEnlargedPhoto.evidenceDescription && (
                      <span className="text-cyan-300 font-normal">({activeEnlargedPhoto.evidenceDescription})</span>
                    )}
                  </span>
                )}
              </div>

              <button
                onClick={() => setSelectedPhotoIndex(null)}
                aria-label="Close enlarged preview"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* High-Resolution Photo */}
            <div className="relative rounded-xl overflow-hidden border border-white/20 bg-black max-h-[75vh] flex items-center justify-center shadow-2xl">
              <AuthenticatedImage
                src={`/api/work-entries/${entryId}/photos/file/${encodeURIComponent(activeEnlargedPhoto.storageKey)}`}
                alt={activeEnlargedPhoto.originalFileName || 'Enlarged photo'}
                className="max-h-[75vh] max-w-full object-contain"
              />

              {/* Prev / Next Navigation Buttons */}
              {allUploadedPhotos.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setSelectedPhotoIndex((prev) =>
                        prev !== null && prev > 0 ? prev - 1 : allUploadedPhotos.length - 1
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-black/70 hover:bg-black text-white border border-white/20 cursor-pointer"
                    title="Previous Photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <button
                    onClick={() =>
                      setSelectedPhotoIndex((prev) =>
                        prev !== null && prev < allUploadedPhotos.length - 1 ? prev + 1 : 0
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-black/70 hover:bg-black text-white border border-white/20 cursor-pointer"
                    title="Next Photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Photo Metadata Bar */}
            <div className="mt-3 text-center text-xs font-mono text-slate-400 space-x-3">
              <span>{activeEnlargedPhoto.originalFileName}</span>
              {activeEnlargedPhoto.evidenceCategory && (
                <span className="text-cyan-300 font-semibold">• Category: {activeEnlargedPhoto.evidenceCategory}</span>
              )}
              {activeEnlargedPhoto.fileSizeBytes && (
                <span>• {(activeEnlargedPhoto.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
              )}
              {activeEnlargedPhoto.createdAt && (
                <span>• {new Date(activeEnlargedPhoto.createdAt).toLocaleString()}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default AdminPhotoViewerModal;
