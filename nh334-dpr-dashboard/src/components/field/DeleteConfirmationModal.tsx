import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  AlertTriangle,
  X,
  Trash2,
  Calendar,
  Layers,
  MapPin,
  Loader2,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';
import { formatChainagePlus } from '../../utils/excelParser';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: any | null;
  onDeleted: () => void;
}

export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  isOpen,
  onClose,
  entry,
  onDeleted,
}) => {
  const { apiFetch } = useAuth();
  const [deletionReason, setDeletionReason] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !entry) return null;

  const fromM = entry.fromChainageM ?? 0;
  const toM = entry.toChainageM ?? 0;
  const fromChFmt = formatChainagePlus(fromM / 1000);
  const toChFmt = formatChainagePlus(toM / 1000);
  const lengthM = entry.lengthM ?? Math.max(0, toM - fromM);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deletionReason.trim().length < 5) {
      setError('A valid deletion reason of at least 5 characters is mandatory.');
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      await apiFetch(`/api/work-entries/${entry._id}`, {
        method: 'DELETE',
        body: JSON.stringify({ deletionReason: deletionReason.trim() }),
      });

      setDeletionReason('');
      onDeleted();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete work entry.');
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#0B111E] border border-rose-500/30 rounded-2xl shadow-2xl shadow-rose-950/40 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rose-500/20 bg-rose-950/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">
                Confirm Work Entry Deletion
              </h3>
              <p className="text-xs text-rose-300/80">Soft-delete from active progress</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleDelete} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Entry Information Capsule */}
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Work Date:
              </span>
              <span className="font-mono font-bold text-white">{entry.workDate}</span>
            </div>

            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <Layers className="w-3.5 h-3.5 text-[#00E599]" />
                Activity:
              </span>
              <span className="font-semibold text-white">{entry.activityName}</span>
            </div>

            <div className="flex items-center justify-between pb-2 border-b border-white/5">
              <span className="flex items-center gap-1.5 text-slate-400 font-medium">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                Chainage & Stretch:
              </span>
              <span className="font-mono text-cyan-300 font-semibold">
                Ch. {fromChFmt} → {toChFmt} ({lengthM}m)
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-medium">Side / Lane / Quantity:</span>
              <span className="font-mono text-white">
                {entry.side} • {entry.lane} &bull; {entry.achievedToday} {entry.unit}
              </span>
            </div>
          </div>

          {/* Soft-Delete Policy Notice */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-300">Soft-Deletion Notice: </span>
              This submission will be immediately retired from live progress metrics, S-curves, and strip charts.
              All associated Before/After photo proof and audit records remain securely archived for administrative compliance.
            </div>
          </div>

          {/* Mandatory Reason Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Reason for Deletion <span className="text-rose-400">*</span>
            </label>
            <textarea
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              placeholder="Explain why this entry is being deleted (e.g., entered on wrong date, duplicate field log, accidental submission)..."
              required
              minLength={5}
              maxLength={500}
              rows={3}
              className="w-full px-3.5 py-2.5 bg-[#141C2B] border border-white/15 focus:border-rose-500 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
            <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
              <span>Minimum 5 characters required</span>
              <span>{deletionReason.length}/500</span>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-white/10 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isDeleting || deletionReason.trim().length < 5}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-rose-600/20 transition-all cursor-pointer"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Deleting Entry...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Confirm Deletion</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default DeleteConfirmationModal;
