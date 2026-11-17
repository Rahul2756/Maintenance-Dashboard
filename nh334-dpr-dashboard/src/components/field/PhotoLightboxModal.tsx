import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Loader2,
  MapPin,
} from 'lucide-react';

export interface LightboxPhoto {
  _id: string;
  storageKey: string;
  originalFileName?: string;
  photoType: 'BEFORE' | 'AFTER';
  fileSizeBytes?: number;
  mimeType?: string;
  createdAt?: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAccuracyM?: number;
  evidenceCategory?: string | null;
  evidenceDescription?: string | null;
}

interface PhotoLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  entryId: string;
  photos: LightboxPhoto[];
  initialIndex: number;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  isOpen,
  onClose,
  entryId,
  photos,
  initialIndex,
}) => {
  const { apiFetch } = useAuth();
  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [zoom, setZoom] = useState<number>(1);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Sync index when initialIndex changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(initialIndex >= 0 && initialIndex < photos.length ? initialIndex : 0);
      setZoom(1);
    }
  }, [isOpen, initialIndex, photos.length]);

  const currentPhoto = photos[currentIndex] || null;

  // Fetch authenticated image blob
  const loadPhotoBlob = useCallback(async () => {
    if (!isOpen || !currentPhoto || !entryId) return;

    setIsLoading(true);
    setError(null);

    const photoUrl = `/api/work-entries/${entryId}/photos/file/${encodeURIComponent(currentPhoto.storageKey)}`;

    try {
      const blob = await apiFetch(photoUrl, { responseType: 'blob' });
      const objectUrl = URL.createObjectURL(blob);
      setBlobUrl(objectUrl);
      setIsLoading(false);
    } catch (err: any) {
      console.warn('[PhotoLightboxModal] Failed to load photo blob:', err);
      setError(err.message || 'Failed to load photo from server. Please verify your connection or session.');
      setBlobUrl(null);
      setIsLoading(false);
    }
  }, [isOpen, currentPhoto, entryId, apiFetch]);

  useEffect(() => {
    loadPhotoBlob();

    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [loadPhotoBlob]);

  // Reset zoom when navigating to another photo
  const handleNext = useCallback(() => {
    if (photos.length <= 1) return;
    setZoom(1);
    setCurrentIndex((prev) => (prev < photos.length - 1 ? prev + 1 : 0));
  }, [photos.length]);

  const handlePrev = useCallback(() => {
    if (photos.length <= 1) return;
    setZoom(1);
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
  }, [photos.length]);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(Number((prev + 0.25).toFixed(2)), 3.0));
  const handleZoomOut = () => setZoom((prev) => Math.max(Number((prev - 0.25).toFixed(2)), 0.5));
  const handleResetZoom = () => setZoom(1);

  // Keyboard shortcut listener (Escape to close, Left/Right arrow keys for navigation)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  if (!isOpen || !currentPhoto) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl bg-[#090F1A] border border-white/15 rounded-2xl shadow-2xl shadow-black/90 flex flex-col max-h-[92vh] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Navigation & Controls Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#0E1726]/90 backdrop-blur-md">
          {/* Stage & Index Tag */}
          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                currentPhoto.photoType === 'BEFORE'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-emerald-500/20 text-[#00E599] border border-emerald-500/40'
              }`}
            >
              {currentPhoto.photoType} WORK STAGE
            </span>
            {currentPhoto.evidenceCategory && (
              <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 font-mono">
                {currentPhoto.evidenceCategory}
                {currentPhoto.evidenceDescription ? `: ${currentPhoto.evidenceDescription}` : ''}
              </span>
            )}
            {photos.length > 1 && (
              <span className="text-xs font-mono text-slate-400">
                Photo {currentIndex + 1} of {photos.length}
              </span>
            )}
          </div>

          {/* Zoom Controls & Close Button */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-white/5 border border-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                title="Zoom Out (-)"
                className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                title="Reset Zoom to 100%"
                className="px-2 py-1 text-xs font-mono text-slate-300 hover:text-white hover:bg-white/10 rounded cursor-pointer transition-colors"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 3.0}
                title="Zoom In (+)"
                className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset Zoom"
                  className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close enlarged preview"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Image Stage */}
        <div className="relative flex-1 bg-black/60 min-h-[360px] sm:min-h-[460px] max-h-[72vh] flex items-center justify-center overflow-hidden p-4">
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-[#00E599]" />
              <span className="text-xs font-mono">Loading full-resolution photo...</span>
            </div>
          )}

          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 border border-rose-500/30 rounded-xl max-w-md">
              <AlertCircle className="w-10 h-10 text-rose-400 mb-2" />
              <h4 className="text-sm font-bold text-white mb-1">Image Loading Error</h4>
              <p className="text-xs text-rose-300 mb-4">{error}</p>
              <button
                type="button"
                onClick={loadPhotoBlob}
                className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-semibold text-rose-200 flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Loading</span>
              </button>
            </div>
          )}

          {!isLoading && !error && blobUrl && (
            <div className="relative w-full h-full flex items-center justify-center overflow-auto">
              <img
                src={blobUrl}
                alt={currentPhoto.originalFileName || 'Work photo'}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: 'transform 0.15s ease-out',
                }}
                className="max-h-[66vh] max-w-full object-contain select-none shadow-2xl rounded-lg"
              />
            </div>
          )}

          {/* Left / Right Navigation Chevrons */}
          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                title="Previous Photo (Left Arrow)"
                className="absolute left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 hover:bg-black text-white border border-white/20 hover:border-white/40 shadow-xl transition-all cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                title="Next Photo (Right Arrow)"
                className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 hover:bg-black text-white border border-white/20 hover:border-white/40 shadow-xl transition-all cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Bottom Metadata Bar */}
        <div className="px-6 py-3 border-t border-white/10 bg-[#0B111E] text-xs font-mono text-slate-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-semibold text-white">{currentPhoto.originalFileName}</span>
            {currentPhoto.fileSizeBytes && (
              <span className="text-slate-400">
                • {(currentPhoto.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
              </span>
            )}
            {currentPhoto.createdAt && (
              <span className="text-slate-400">
                • {new Date(currentPhoto.createdAt).toLocaleString()}
              </span>
            )}
            {currentPhoto.gpsLatitude && currentPhoto.gpsLongitude && (
              <span className="inline-flex items-center gap-1 text-cyan-400">
                <MapPin className="w-3.5 h-3.5" />
                GPS: {currentPhoto.gpsLatitude.toFixed(6)}, {currentPhoto.gpsLongitude.toFixed(6)}
              </span>
            )}
          </div>

          <div className="text-[11px] text-slate-500">
            Esc to close • Arrows to navigate • +/- to zoom
          </div>
        </div>
      </div>
    </div>
  );
};

export default PhotoLightboxModal;
