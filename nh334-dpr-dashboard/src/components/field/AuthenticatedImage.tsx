import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ImageOff, Loader2 } from 'lucide-react';

interface AuthenticatedImageProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export const AuthenticatedImage: React.FC<AuthenticatedImageProps> = ({
  src,
  alt,
  className = '',
  onClick,
}) => {
  const { apiFetch } = useAuth();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;
    let localBlobUrl: string | null = null;

    setIsLoading(true);
    setHasError(false);

    apiFetch(src, { responseType: 'blob' })
      .then((blob: Blob) => {
        if (!isCancelled) {
          localBlobUrl = URL.createObjectURL(blob);
          setBlobUrl(localBlobUrl);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.warn('[AuthenticatedImage] Error loading image:', src, err);
          setHasError(true);
          setIsLoading(false);
        }
      });

    // Cleanup: Systematically revoke previous blob URL to avoid browser memory leaks
    return () => {
      isCancelled = true;
      if (localBlobUrl) {
        URL.revokeObjectURL(localBlobUrl);
      }
    };
  }, [src, apiFetch]);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center bg-slate-900 border border-white/10 rounded-lg animate-pulse text-slate-500 ${className}`}>
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (hasError || !blobUrl) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-900/80 border border-rose-500/20 rounded-lg text-slate-400 p-2 text-center ${className}`}>
        <ImageOff className="w-5 h-5 text-rose-400 mb-1" />
        <span className="text-[10px] text-slate-400">Preview unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={alt}
      className={`${className} cursor-pointer hover:opacity-95 transition-opacity`}
      onClick={onClick}
    />
  );
};
