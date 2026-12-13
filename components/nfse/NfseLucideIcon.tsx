import React from 'react';

interface NfseLucideIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

/**
 * Ícone oficial estilizado NFS-e Nacional (verde, amarelo e azul) com adaptação automática
 * para Light Mode (#578E5D / #E8C536 / #30448A) e Dark Mode (#6BBF73 / #F5D547 / #6B8CFF).
 */
export const NfseLucideIcon: React.FC<NfseLucideIconProps> = ({
  size = 20,
  className = '',
  ...props
}) => {
  const numericSize = typeof size === 'number' ? size : parseFloat(String(size)) || 20;
  const computedHeight = Math.round(numericSize * 0.58);
  const computedWidth = Math.round(computedHeight * (298 / 122));

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={computedWidth}
      height={computedHeight}
      viewBox="12 14 298 122"
      fill="none"
      role="img"
      aria-label="NFS-e"
      className={`shrink-0 ${className}`.trim()}
      {...props}
    >
      {/* Triângulo amarelo */}
      <path
        d="M 36 20 L 85 20 L 85 105 Z"
        className="fill-[#E8C536] dark:fill-[#F5D547]"
      />

      {/* Letra N */}
      <path
        d="M 16 26 Q 16 20 22 20 L 34 20 Q 39 20 42 25 L 82 99 L 82 26 Q 82 20 88 20 L 94 20 Q 100 20 100 26 L 100 124 Q 100 130 94 130 L 82 130 Q 77 130 74 125 L 34 51 L 34 124 Q 34 130 28 130 L 22 130 Q 16 130 16 124 Z"
        className="fill-[#578E5D] dark:fill-[#6BBF73]"
      />

      {/* Semicírculo azul */}
      <path
        d="M 56 20 A 22 22 0 0 0 100 20 Z"
        fillOpacity="0.92"
        className="fill-[#30448A] dark:fill-[#6B8CFF]"
      />

      {/* Letra F */}
      <path
        d="M 122 20 L 166 20 Q 172 20 172 26 L 172 32 Q 172 38 166 38 L 136 38 L 136 66 L 162 66 Q 168 66 168 72 L 168 78 Q 168 84 162 84 L 136 84 L 136 124 Q 136 130 130 130 L 122 130 Q 116 130 116 124 L 116 26 Q 116 20 122 20 Z"
        className="fill-[#578E5D] dark:fill-[#6BBF73]"
      />

      {/* Letra S */}
      <path
        d="M 236 35 C 228 24, 194 24, 194 48 C 194 74, 240 72, 240 101 C 240 126, 204 128, 189 115"
        strokeWidth="19"
        strokeLinecap="round"
        fill="none"
        className="stroke-[#578E5D] dark:stroke-[#6BBF73]"
      />

      {/* Letra e (eletrônica) */}
      <g className="stroke-[#30448A] fill-[#30448A] dark:stroke-[#6B8CFF] dark:fill-[#6B8CFF]">
        <path
          d="M 274 98 L 298 98 A 24 24 0 1 0 293 115"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="274" cy="98" r="7.5" stroke="none" />
        <circle cx="294" cy="115" r="6.5" stroke="none" />
      </g>
    </svg>
  );
};
