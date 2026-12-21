import React from 'react';

type LogoVariant = 'horizontal-color' | 'horizontal-cian' | 'vertical-color' | 'isotipo-cian';

interface IotekLogoProps {
  variant?: LogoVariant;
  className?: string;
}

/**
 * Isotipo oficial 2D IOTEK (anillo central + 3 brazos a 120° exactos + 3 nodos).
 * Sin sombras, sin degradés, geometría plana.
 */
function Isotipo({
  color = '#29A8DC',
  className = 'h-9 w-9',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Anillo central */}
      <circle cx="52" cy="50" r="20" stroke={color} strokeWidth="9.5" />
      {/* Brazo izquierdo (180°) */}
      <line
        x1="32"
        y1="50"
        x2="16"
        y2="50"
        stroke={color}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <circle cx="14" cy="50" r="7.5" fill={color} />
      {/* Brazo superior derecho (-60°) */}
      <line
        x1="62"
        y1="32.7"
        x2="70"
        y2="18.8"
        stroke={color}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <circle cx="71.5" cy="16.2" r="7.5" fill={color} />
      {/* Brazo inferior derecho (+60°) */}
      <line
        x1="62"
        y1="67.3"
        x2="70"
        y2="81.2"
        stroke={color}
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <circle cx="71.5" cy="83.8" r="7.5" fill={color} />
    </svg>
  );
}

/**
 * Wordmark IOTEK geométrico fiel al manual de marca.
 */
function Wordmark({
  color = '#071A2B',
  className = 'h-6',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 190 42" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* I */}
      <rect x="0" y="3" width="8" height="36" fill={color} />
      {/* O */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M36 2C24.4 2 16 9.8 16 21C16 32.2 24.4 40 36 40C47.6 40 56 32.2 56 21C56 9.8 47.6 2 36 2ZM36 9.5C29 9.5 24.2 14.3 24.2 21C24.2 27.7 29 32.5 36 32.5C43 32.5 47.8 27.7 47.8 21C47.8 14.3 43 9.5 36 9.5Z"
        fill={color}
      />
      {/* T */}
      <path d="M60 3H92V10.5H80V39H72V10.5H60V3Z" fill={color} />
      {/* E */}
      <path d="M98 3H126V10.5H106V17H123V24.5H106V31.5H126.5V39H98V3Z" fill={color} />
      {/* K */}
      <path d="M134 3H142V18.5L157.5 3H167.5L150.5 20L168.5 39H158L142 22V39H134V3Z" fill={color} />
    </svg>
  );
}

export function IotekLogo({ variant = 'horizontal-color', className = '' }: IotekLogoProps) {
  if (variant === 'isotipo-cian') {
    return <Isotipo color="#29A8DC" className={className || 'h-8 w-8'} />;
  }

  if (variant === 'vertical-color') {
    return (
      <div className={`inline-flex flex-col items-center gap-4 ${className}`}>
        <Isotipo color="#29A8DC" className="h-28 w-28" />
        <Wordmark color="#071A2B" className="h-10" />
      </div>
    );
  }

  const wordmarkColor = variant === 'horizontal-cian' ? '#FFFFFF' : '#071A2B';

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <Isotipo color="#29A8DC" className="h-9 w-9 shrink-0" />
      <Wordmark color={wordmarkColor} className="h-5.5 shrink-0" />
    </div>
  );
}
