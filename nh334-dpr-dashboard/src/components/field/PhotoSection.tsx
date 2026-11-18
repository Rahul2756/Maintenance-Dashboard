import React, { useState, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AuthenticatedImage } from './AuthenticatedImage';
import { PhotoLightboxModal } from './PhotoLightboxModal';
import {
  Upload,
  Camera,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  AlertCircle,
  FileText,
  RotateCcw,
  Maximize2,
} from 'lucide-react';

interface StageVerification {
  isSatisfied: boolean;
  uploadedCount: number;
  hasUnavailableReason: boolean;
  unavailableReason: string | null;
}

export function getEvidenceCategoriesForActivity(code?: string, name?: string): string[] {
  const str = (code || name || '').trim().toUpperCase();
  if (str === 'BC' || str.includes('BITUMINOUS CONCRETE')) {
    return ['Laying Temperature', 'Laying Thickness', 'Pavement Width', 'Other'];
  }
  if (str === 'MILLING' || str.includes('MILL')) {
    return ['Milling Thickness', 'Milling Width'];
  }
  if (str === 'DBM' || str.includes('DENSE BITUMINOUS')) {
    return ['Laying Temperature', 'Laying Thickness', 'Pavement Width'];
  }
  if (str.includes('TC') || str.includes('TACK')) {
    return ['Quality Checking'];
  }
  return ['Quality Checking', 'Work Execution', 'Other'];
}

interface PhotoSectionProps {
  stage: 'BEFORE' | 'AFTER';
  entryId: string;
  activityName?: string;
  activityCode?: string;
  photos: any[];
  verification: StageVerification;
  onPhotosUpdated: () => void;
  onEnsureEntryId?: () => Promise<string | null>;
}

export const PhotoSection: React.FC<PhotoSectionProps> = ({
  stage,
  entryId,
  activityName,
  activityCode,
  photos,
  verification,
  onPhotosUpdated,
  onEnsureEntryId,
}) => {
  const { apiFetch } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Evidence category state
  const [evidenceCategory, setEvidenceCategory] = useState<string>('');
  const [evidenceDescription, setEvidenceDescription] = useState<string>('');

  // Upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const allowedCategories = getEvidenceCategoriesForActivity(activityCode, activityName);
  const isOtherCategory = evidenceCategory === 'Other';
  const isDescriptionValid = !isOtherCategory || evidenceDescription.trim().length >= 3;
  const canSelectPhotos = Boolean(evidenceCategory) && isDescriptionValid && !isUploading;

  // Optional GPS state
  const [gps, setGps] = useState<{ latitude: number; longitude: number; accuracyM: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Unavailable reason state
  const [showReasonForm, setShowReasonForm] = useState<boolean>(false);
  const [reasonText, setReasonText] = useState<string>('');
  const [reasonNotes, setReasonNotes] = useState<string>('');
  const [isSubmittingReason, setIsSubmittingReason] = useState<boolean>(false);
  const [reasonError, setReasonError] = useState<string | null>(null);

  // Enlarged lightbox preview state
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number>(0);

  const handleOpenLightbox = (index: number) => {
    setSelectedPhotoIndex(index);
    setIsLightboxOpen(true);
  };

  // Filter photos relevant to this stage
  const stagePhotos = photos.filter((p) => p.photoType === stage && p.uploadStatus === 'UPLOADED');
  const stageUnavailable = photos.find((p) => p.photoType === stage && p.uploadStatus === 'NOT_AVAILABLE');

  // Handle local file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      setSelectedFiles((prev) => [...prev, ...files].slice(0, 10)); // max 10
      setUploadError(null);
    }
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Optional GPS Capture
  const handleCaptureGPS = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          latitude: parseFloat(pos.coords.latitude.toFixed(6)),
          longitude: parseFloat(pos.coords.longitude.toFixed(6)),
          accuracyM: Math.round(pos.coords.accuracy),
        });
        setIsLocating(false);
      },
      (err) => {
        setGpsError(err.message || 'GPS permission denied or unavailable.');
        setIsLocating(false);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Submit Photo Upload
  const handleUploadSubmit = async () => {
    if (!evidenceCategory) {
      setUploadError('Please select an evidence category before uploading.');
      return;
    }

    if (evidenceCategory === 'Other' && evidenceDescription.trim().length < 3) {
      setUploadError('Please enter at least 3 characters for description when selecting Other.');
      return;
    }

    if (selectedFiles.length === 0) {
      setUploadError('Please select at least one photo to upload.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append('photoType', stage);
    formData.append('evidenceCategory', evidenceCategory);
    if (evidenceCategory === 'Other' && evidenceDescription.trim()) {
      formData.append('evidenceDescription', evidenceDescription.trim());
    }
    if (gps) {
      formData.append('latitude', gps.latitude.toString());
      formData.append('longitude', gps.longitude.toString());
      formData.append('accuracyM', gps.accuracyM.toString());
    }

    selectedFiles.forEach((file) => {
      formData.append('photos', file);
    });

    try {
      let targetEntryId = entryId;
      if (!targetEntryId && onEnsureEntryId) {
        targetEntryId = (await onEnsureEntryId()) || '';
      }
      if (!targetEntryId) {
        setUploadError('Please complete required location details first.');
        setIsUploading(false);
        return;
      }

      await apiFetch(`/api/work-entries/${targetEntryId}/photos`, {
        method: 'POST',
        body: formData,
      });

      setSelectedFiles([]);
      setEvidenceCategory('');
      setEvidenceDescription('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      onPhotosUpdated();
    } catch (err: any) {
      setUploadError(err.message || 'Photo upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  // Submit Unavailable Reason
  const handleReasonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reasonText.trim().length < 3) {
      setReasonError('A valid reason of at least 3 characters is mandatory.');
      return;
    }

    setIsSubmittingReason(true);
    setReasonError(null);

    try {
      let targetEntryId = entryId;
      if (!targetEntryId && onEnsureEntryId) {
        targetEntryId = (await onEnsureEntryId()) || '';
      }
      if (!targetEntryId) {
        setReasonError('Please complete required location details first.');
        setIsSubmittingReason(false);
        return;
      }

      await apiFetch(`/api/work-entries/${targetEntryId}/photos/unavailable`, {
        method: 'POST',
        body: JSON.stringify({
          photoType: stage,
          reason: reasonText.trim(),
          notes: reasonNotes.trim(),
        }),
      });

      setShowReasonForm(false);
      setReasonText('');
      setReasonNotes('');
      onPhotosUpdated();
    } catch (err: any) {
      setReasonError(err.message || 'Failed to submit unavailable reason.');
    } finally {
      setIsSubmittingReason(false);
    }
  };

  const isSatisfied = verification.isSatisfied;
  const stageTitle = stage === 'BEFORE' ? 'Before Work Photos' : 'After Work Photos';

  return (
    <div
      data-stage={stage}
      className={`p-4 rounded-xl border transition-all ${isSatisfied ? 'bg-[#06151E]/60 border-emerald-500/30' : 'bg-[#0B121E] border-white/10'}`}
    >
      {/* Stage Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${stage === 'BEFORE' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-[#00E599]'}`}>
            {stage === 'BEFORE' ? 'B' : 'A'}
          </div>
          <div>
            <h4 className="text-sm font-bold text-white leading-tight">{stageTitle}</h4>
            <p className="text-[11px] text-slate-400">
              {stage === 'BEFORE' ? 'Pre-execution site state' : 'Post-execution completed state'}
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div>
          {isSatisfied ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00E599]" />
              {stagePhotos.length > 0 ? `${stagePhotos.length} Photo(s) Attached` : 'Reason Recorded'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              Stage Pending
            </span>
          )}
        </div>
      </div>

      {/* Unavailable Reason Banner if previously submitted */}
      {stageUnavailable && (
        <div className="mt-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs flex items-start gap-2">
          <FileText className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold text-amber-300">Photo Unavailable Reason: </span>
            <span className="text-slate-300">{stageUnavailable.unavailableReason}</span>
            {stageUnavailable.unavailableNotes && (
              <p className="text-[11px] text-slate-400 mt-0.5 italic">Note: {stageUnavailable.unavailableNotes}</p>
            )}
          </div>
        </div>
      )}

      {/* Existing Uploaded Photos Gallery */}
      {stagePhotos.length > 0 && (
        <div className="mt-3">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
            Uploaded Photos ({stagePhotos.length})
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {stagePhotos.map((p, index) => (
              <div
                key={p._id}
                onClick={() => handleOpenLightbox(index)}
                className="relative group rounded-lg overflow-hidden border border-white/10 hover:border-[#00E599]/60 bg-slate-950 aspect-video cursor-pointer shadow-md hover:shadow-lg hover:shadow-[#00E599]/10 transition-all"
                title={`Click to view enlarged ${stage.toLowerCase()} photo: ${p.originalFileName || ''}`}
              >
                <AuthenticatedImage
                  src={`/api/work-entries/${entryId}/photos/file/${encodeURIComponent(p.storageKey)}`}
                  alt={p.originalFileName || 'Work photo'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />

                {/* Evidence Category Badge */}
                <div className="absolute top-1.5 left-1.5 z-10 max-w-[90%]">
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-black/85 backdrop-blur-xs text-[9px] font-bold text-cyan-300 border border-cyan-500/40 shadow truncate">
                    {p.evidenceCategory || 'Evidence'}
                  </span>
                </div>

                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-white text-xs font-semibold backdrop-blur-[1px]">
                  <Maximize2 className="w-4 h-4 text-[#00E599]" />
                  <span>Enlarge</span>
                </div>
                <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/80 backdrop-blur-xs text-[10px] text-slate-300">
                  <div className="truncate font-mono">{p.originalFileName}</div>
                  {p.evidenceCategory && (
                    <div className="text-[9px] text-cyan-300/90 truncate font-mono mt-0.5">
                      {p.evidenceCategory}
                      {p.evidenceDescription ? ` (${p.evidenceDescription})` : ''}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload Box & Actions */}
      <div className="mt-3 pt-3 border-t border-white/5 space-y-3">
        {uploadError && (
          <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{uploadError}</span>
            </div>
            <button
              onClick={handleUploadSubmit}
              disabled={isUploading || selectedFiles.length === 0}
              className="px-2 py-1 rounded bg-rose-500/30 hover:bg-rose-500/40 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Selected files preview queue */}
        {selectedFiles.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Selected to Upload ({selectedFiles.length}):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {selectedFiles.map((f, i) => (
                <div key={i} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/10 text-xs text-white">
                  <span className="truncate max-w-[130px]">{f.name}</span>
                  <span className="text-[10px] text-slate-400">({Math.round(f.size / 1024)} KB)</span>
                  <button
                    onClick={() => removeSelectedFile(i)}
                    className="text-slate-400 hover:text-rose-400 p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Activity-Based Photo Evidence Category Selector */}
        <div className="p-3 rounded-lg bg-black/40 border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5 uppercase tracking-wider font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>Evidence Category *</span>
            </label>
            <span className="text-[10px] text-slate-400 font-mono">
              Activity: <span className="text-white font-semibold">{activityName || activityCode || 'General'}</span>
            </span>
          </div>

          <select
            value={evidenceCategory}
            onChange={(e) => {
              setEvidenceCategory(e.target.value);
              if (e.target.value !== 'Other') {
                setEvidenceDescription('');
              }
              setUploadError(null);
            }}
            className="w-full px-3 py-1.5 bg-[#141C2B] border border-cyan-500/30 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="">-- Select Evidence Category * --</option>
            {allowedCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {/* Conditional "Other" Description Input */}
          {evidenceCategory === 'Other' && (
            <div className="space-y-1 pt-1">
              <label className="text-[10px] text-amber-300 font-semibold flex items-center gap-1">
                <span>Inspection / Evidence Description * (min 3 chars):</span>
              </label>
              <input
                type="text"
                value={evidenceDescription}
                onChange={(e) => {
                  setEvidenceDescription(e.target.value);
                  setUploadError(null);
                }}
                placeholder="Enter specific check (e.g. Joint density, core sample)..."
                minLength={3}
                maxLength={500}
                required
                className="w-full px-3 py-1.5 bg-[#0F172A] border border-amber-500/40 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          )}

          {/* Category Helper / Gating Notice */}
          {!canSelectPhotos && (
            <p className="text-[10px] text-amber-400/90 italic flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" />
              {!evidenceCategory
                ? 'Select an evidence category above to enable photo selection & camera.'
                : 'Enter at least 3 characters for description to enable photo selection.'}
            </p>
          )}
        </div>

        {/* Drag/Drop or Select Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
          />

          <button
            type="button"
            disabled={!canSelectPhotos}
            onClick={() => canSelectPhotos && fileInputRef.current?.click()}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
              canSelectPhotos
                ? 'bg-white/10 hover:bg-white/15 text-white cursor-pointer border-white/10'
                : 'bg-white/5 text-slate-500 cursor-not-allowed border-white/5 opacity-50'
            }`}
          >
            <Upload className={`w-3.5 h-3.5 ${canSelectPhotos ? 'text-[#00E599]' : 'text-slate-500'}`} />
            <span>Select Photos</span>
          </button>

          {/* Camera input for mobile devices */}
          <label
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
              canSelectPhotos
                ? 'bg-white/10 hover:bg-white/15 text-white cursor-pointer border-white/10'
                : 'bg-white/5 text-slate-500 cursor-not-allowed border-white/5 opacity-50'
            }`}
          >
            <Camera className={`w-3.5 h-3.5 ${canSelectPhotos ? 'text-cyan-400' : 'text-slate-500'}`} />
            <span>Camera</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={!canSelectPhotos}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {/* Optional GPS Button */}
          <button
            type="button"
            onClick={handleCaptureGPS}
            disabled={isLocating}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${gps ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'}`}
            title="Attach device GPS to photos"
          >
            <MapPin className={`w-3.5 h-3.5 ${gps ? 'text-[#00E599]' : 'text-slate-400'}`} />
            {isLocating ? (
              <span className="flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Locating...
              </span>
            ) : gps ? (
              <span>GPS: {gps.latitude.toFixed(4)}, {gps.longitude.toFixed(4)} (±{gps.accuracyM}m)</span>
            ) : (
              <span>Attach GPS</span>
            )}
          </button>

          {selectedFiles.length > 0 && (
            <button
              type="button"
              onClick={handleUploadSubmit}
              disabled={isUploading}
              className="ml-auto flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00E599] hover:bg-[#00F5A3] text-black text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <span>Upload ({selectedFiles.length})</span>
              )}
            </button>
          )}
        </div>

        {gpsError && (
          <p className="text-[11px] text-amber-400/90 italic">{gpsError}</p>
        )}

        {/* Unavailable Reason Toggle & Form */}
        <div className="pt-2">
          {!showReasonForm ? (
            <button
              type="button"
              onClick={() => setShowReasonForm(true)}
              className="text-[11px] text-slate-400 hover:text-amber-300 underline underline-offset-2 transition-colors cursor-pointer"
            >
              Unable to take {stage.toLowerCase()} photos? Submit official reason
            </button>
          ) : (
            <form onSubmit={handleReasonSubmit} className="p-3 rounded-lg bg-slate-900 border border-white/10 space-y-2 mt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Record Reason for Photo Unavailability</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowReasonForm(false)}
                  className="text-slate-400 hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {reasonError && (
                <div className="p-2 rounded bg-rose-500/20 text-rose-300 text-xs">
                  {reasonError}
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Reason (e.g., Heavy rain, camera equipment damaged, dusk)..."
                  required
                  minLength={3}
                  className="w-full px-3 py-1.5 bg-[#141C2B] border border-white/15 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <input
                  type="text"
                  value={reasonNotes}
                  onChange={(e) => setReasonNotes(e.target.value)}
                  placeholder="Additional notes / inspector name (optional)..."
                  maxLength={500}
                  className="w-full px-3 py-1.5 bg-[#141C2B] border border-white/15 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowReasonForm(false)}
                  className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReason}
                  className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                >
                  {isSubmittingReason ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                  <span>Submit Reason</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      {/* Centered Enlarged Photo Lightbox Preview */}
      <PhotoLightboxModal
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        entryId={entryId}
        photos={stagePhotos}
        initialIndex={selectedPhotoIndex}
      />
    </div>
  );
};
