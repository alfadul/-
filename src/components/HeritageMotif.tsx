import React from 'react';

export const BookEmblemSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="4" y="4" width="56" height="56" rx="12" fill="#F3EFE6" stroke="#9A3412" strokeWidth="1.5" />
    {/* Nubian arch motif */}
    <path
      d="M16 48V28C16 19.163 23.163 12 32 12C40.837 12 48 19.163 48 28V48"
      stroke="#1C1917"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Stylized date palm & Nile waves */}
    <path d="M32 42V23" stroke="#9A3412" strokeWidth="1.75" strokeLinecap="round" />
    <path d="M32 24C27 20 22 21 20 24" stroke="#9A3412" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M32 24C37 20 42 21 44 24" stroke="#9A3412" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M32 23C28 17 24 16 21 18" stroke="#9A3412" strokeWidth="1.35" strokeLinecap="round" />
    <path d="M32 23C36 17 40 16 43 18" stroke="#9A3412" strokeWidth="1.35" strokeLinecap="round" />
    <path
      d="M14 45C19 43 24 47 32 45C40 43 45 47 50 45"
      stroke="#1E3A8A"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M18 50C23 48.5 27 51.5 32 50C37 48.5 41 51.5 46 50"
      stroke="#1E3A8A"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />
  </svg>
);

export const ArchivalHeroIllustration: React.FC = () => (
  <svg
    viewBox="0 0 360 220"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full h-auto max-w-[340px]"
    aria-hidden="true"
  >
    <rect x="8" y="8" width="344" height="204" rx="8" fill="#F3EFE6" stroke="#D6CEBE" strokeWidth="1.2" />
    <rect x="16" y="16" width="328" height="188" rx="4" stroke="#E5DEC9" strokeWidth="1" />

    {/* Distant desert horizon & Qubba domes (المسوداب والفكي توم) */}
    <path d="M24 148H336" stroke="#C5B9A5" strokeWidth="1" />
    <path
      d="M72 148V124H106V148M76 124C76 109 102 109 102 124"
      fill="#EBE6DF"
      stroke="#78716C"
      strokeWidth="1.2"
    />
    <path d="M89 112V104M85 107H93" stroke="#9A3412" strokeWidth="1.2" strokeLinecap="round" />

    <path
      d="M246 148V128H274V148M249 128C249 116 271 116 271 128"
      fill="#EBE6DF"
      stroke="#78716C"
      strokeWidth="1.2"
    />
    <path d="M260 118V111" stroke="#9A3412" strokeWidth="1.2" strokeLinecap="round" />

    {/* Sagiya wheel (الساقية) */}
    <circle cx="144" cy="130" r="19" stroke="#78350F" strokeWidth="1.4" />
    <circle cx="144" cy="130" r="5" fill="#FBF9F5" stroke="#78350F" strokeWidth="1.2" />
    <path d="M144 111V149M125 130H163M130.5 116.5L157.5 143.5M157.5 116.5L130.5 143.5" stroke="#78350F" strokeWidth="1" opacity="0.75" />

    {/* Date palms along the Nile */}
    <path d="M204 148C202 118 206 90 212 66" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M212 66C198 58 184 62 176 72" stroke="#14532D" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M212 66C202 52 188 50 180 56" stroke="#14532D" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M212 66C226 58 240 62 248 72" stroke="#14532D" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M212 66C222 52 236 50 244 56" stroke="#14532D" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M212 66C212 50 214 44 218 40" stroke="#14532D" strokeWidth="1.5" strokeLinecap="round" />

    <path d="M226 148C226 126 229 108 232 90" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M232 90C222 84 212 86 207 93" stroke="#14532D" strokeWidth="1.35" strokeLinecap="round" />
    <path d="M232 90C242 84 252 86 257 93" stroke="#14532D" strokeWidth="1.35" strokeLinecap="round" />

    {/* Nile river currents & traditional boat */}
    <path
      d="M24 164C76 156 122 172 180 164C238 156 286 172 336 164"
      stroke="#1E3A8A"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M24 180C82 172 132 188 190 180C248 172 292 188 336 180"
      stroke="#1E3A8A"
      strokeWidth="1.15"
      strokeLinecap="round"
      opacity="0.65"
    />
    <path d="M168 158H206L198 166H174L168 158Z" fill="#9A3412" opacity="0.85" />
    <path d="M188 158V135L201 153H188Z" fill="#FBF9F5" stroke="#9A3412" strokeWidth="1.1" />
  </svg>
);
