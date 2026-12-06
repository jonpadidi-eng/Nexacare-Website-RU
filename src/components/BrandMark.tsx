import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';

export const DEFAULT_BRAND_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_70681f70681f7068__1__484c0186.jpg';

interface BrandMarkProps {
  logoUrl?: string;
  primaryColor: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'lockup' | 'icon';
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoUrl,
  primaryColor,
  name,
  size = 'md',
  variant = 'lockup',
}) => {
  const activeUrl = logoUrl || DEFAULT_BRAND_LOGO_URL;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [activeUrl]);

  const isDefaultLockup = activeUrl === DEFAULT_BRAND_LOGO_URL && variant !== 'icon';

  if (activeUrl && !imgError) {
    if (isDefaultLockup) {
      const lockupDimensions =
        size === 'lg'
          ? 'h-11 w-[156px] sm:w-[172px]'
          : size === 'sm'
          ? 'h-8 w-[108px]'
          : 'h-9 w-[124px] sm:w-[136px]';

      return (
        <span
          className={`inline-flex items-center justify-center ${lockupDimensions} rounded-lg shrink-0 border border-slate-200/90 bg-white overflow-hidden px-1`}
        >
          <img
            src={activeUrl}
            alt={`Brand NEXACARE — ${name}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center scale-[1.08]"
          />
        </span>
      );
    }

    const squareDimensions =
      size === 'lg' ? 'w-11 h-11' : size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';

    return (
      <img
        src={activeUrl}
        alt={`Logo ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${squareDimensions} rounded-md object-contain shrink-0 border border-slate-200 bg-white p-0.5`}
      />
    );
  }

  const fallbackDimensions =
    size === 'lg' ? 'w-11 h-11' : size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';

  return (
    <span
      className={`inline-flex items-center justify-center ${fallbackDimensions} rounded-md shrink-0 text-white`}
      style={{ backgroundColor: primaryColor }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
        <path d="M12 5v14M5 12h14" strokeLinecap="round" />
      </svg>
    </span>
  );
};

interface PemdaMarkProps {
  pemdaLogoUrl?: string;
  accentColor: string;
  pemdaName: string;
  size?: 'sm' | 'md' | 'lg';
}

export const PemdaMark: React.FC<PemdaMarkProps> = ({
  pemdaLogoUrl,
  accentColor,
  pemdaName,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [pemdaLogoUrl]);

  const boxSize = size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';
  const iconSize = size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  if (pemdaLogoUrl && !imgError) {
    return (
      <img
        src={pemdaLogoUrl}
        alt={`Logo ${pemdaName}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${boxSize} rounded-md object-contain shrink-0 border border-slate-200 bg-white p-0.5`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center ${boxSize} rounded-md shrink-0 text-white border border-black/10`}
      style={{ backgroundColor: accentColor }}
      title={`Lambang ${pemdaName}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className={iconSize} fill="none" stroke="currentColor" strokeWidth="2">
        <path
          d="M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6l7-3z"
          strokeLinejoin="round"
        />
        <path d="M12 8.2l1.1 2.2 2.4.35-1.75 1.7.41 2.42L12 13.7l-2.16 1.17.41-2.42L8.5 10.75l2.4-.35L12 8.2z" />
      </svg>
    </span>
  );
};

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 p-4 text-center`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-6 h-6 text-slate-400" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-500 line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
