import React from 'react';

interface GoogleMapsPinLogoProps {
  className?: string;
}

/**
 * Recognizable multicolor Google Maps pin icon for visitor navigation triggers.
 */
export const GoogleMapsPinLogo: React.FC<GoogleMapsPinLogoProps> = ({
  className = 'w-5 h-5',
}) => {
  return (
    <svg
      viewBox="0 0 48 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Top-left & crown: Red */}
      <path
        d="M24 2C12.95 2 4 10.95 4 22c0 3.74 1.03 7.24 2.82 10.24L18.2 20.86A7.5 7.5 0 0 1 28.4 12.1L34.7 5.8C31.6 3.4 27.95 2 24 2Z"
        fill="#EA4335"
      />
      {/* Top-right: Blue */}
      <path
        d="M34.7 5.8L28.4 12.1a7.5 7.5 0 0 1 2.02 10.96L41.88 31.6C43.23 28.7 44 25.44 44 22c0-6.7-3.3-12.63-8.35-16.25l-.95.05Z"
        fill="#4285F4"
      />
      {/* Mid-left: Yellow */}
      <path
        d="M6.82 32.24c2.17 3.63 5.27 7.73 8.46 12.06L26.5 33.08A7.5 7.5 0 0 1 18.2 20.86L6.82 32.24Z"
        fill="#FBBC04"
      />
      {/* Bottom & right stem: Green */}
      <path
        d="M15.28 44.3C19.2 49.64 22.86 55.28 24 61.5c1.66-8.3 8.95-17.28 14.34-24.75a31.6 31.6 0 0 0 3.54-5.15L30.42 23.06A7.5 7.5 0 0 1 26.5 33.08L15.28 44.3Z"
        fill="#34A853"
      />
      {/* Center white ring */}
      <circle cx="24" cy="22" r="7.5" fill="#FFFFFF" />
    </svg>
  );
};
