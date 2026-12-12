import React from 'react';

interface NfseLucideIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

/**
 * Ícone tipográfico limpo (sem borda) com o texto "NFSe" em negrito no padrão currentColor.
 */
export const NfseLucideIcon: React.FC<NfseLucideIconProps> = ({
  size = 20,
  className = '',
  ...props
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    overflow="visible"
    className={`lucide lucide-nfse ${className}`.trim()}
    aria-hidden="true"
    {...props}
  >
    <text
      x="12"
      y="12.5"
      textAnchor="middle"
      dominantBaseline="central"
      fill="currentColor"
      fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif"
      fontSize="12.5"
      fontWeight="900"
      letterSpacing="-0.6"
    >
      NFSe
    </text>
  </svg>
);
