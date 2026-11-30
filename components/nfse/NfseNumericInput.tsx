import React, { useEffect, useState } from 'react';

interface NfseNumericInputProps {
  label?: string;
  labelAction?: React.ReactNode;
  value: number | null;
  onChange: (value: number | null) => void;
  decimals?: number;
  nullable?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
  className?: string;
}

const formatPtBrNumber = (val: number | null, decimals: number): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return '';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
};

const parsePtBrNumber = (raw: string): number | null => {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Se houver vírgula, trata ponto como separador de milhar e vírgula como decimal
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    // Se tiver mais de um ponto, ou exatamente 3 dígitos após ponto (ex: 1.500), remove pontos de milhar
    const dotParts = cleaned.split('.');
    if (dotParts.length > 2 || (dotParts.length === 2 && dotParts[1].length === 3 && dotParts[0].length >= 1)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  normalized = normalized.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

export const NfseNumericInput: React.FC<NfseNumericInputProps> = ({
  label,
  labelAction,
  value,
  onChange,
  decimals = 2,
  nullable = false,
  min = 0,
  max,
  placeholder,
  prefix,
  suffix,
  disabled = false,
  className = '',
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [displayText, setDisplayText] = useState<string>(() => formatPtBrNumber(value, decimals));

  useEffect(() => {
    if (!isFocused) {
      setDisplayText(formatPtBrNumber(value, decimals));
    }
  }, [value, decimals, isFocused]);

  const clampValue = (num: number): number => {
    let result = num;
    if (min !== undefined && result < min) result = min;
    if (max !== undefined && result > max) result = max;
    return result;
  };

  const handleFocus = () => {
    setIsFocused(true);
    if (value === null || value === undefined) {
      setDisplayText('');
    } else {
      // Remove pontos de milhar durante a edição para facilitar digitação
      setDisplayText(formatPtBrNumber(value, decimals).replace(/\./g, ''));
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Permite apenas dígitos, vírgula e ponto enquanto edita
    const sanitized = raw.replace(/[^0-9.,]/g, '');
    setDisplayText(sanitized);

    if (!sanitized.trim()) {
      onChange(nullable ? null : min ?? 0);
      return;
    }

    const parsed = parsePtBrNumber(sanitized);
    if (parsed !== null) {
      onChange(clampValue(parsed));
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parsePtBrNumber(displayText);
    if (parsed === null) {
      const fallback = nullable ? null : (min ?? 0);
      onChange(fallback);
      setDisplayText(formatPtBrNumber(fallback, decimals));
      return;
    }

    const finalVal = clampValue(parsed);
    onChange(finalVal);
    setDisplayText(formatPtBrNumber(finalVal, decimals));
  };

  return (
    <div className="flex flex-col gap-1.5 font-sans">
      {(label || labelAction) && (
        <div className="flex items-center justify-between gap-2 min-h-5">
          {label && (
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none truncate">
              {label}
            </label>
          )}
          {labelAction && <div className="shrink-0">{labelAction}</div>}
        </div>
      )}
      <div className="relative">
        {prefix && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
            {prefix}
          </span>
        )}
        <input
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={displayText}
          onFocus={handleFocus}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder ?? formatPtBrNumber(0, decimals)}
          className={`w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all tabular-nums ${
            prefix ? 'pl-9' : 'px-3'
          } ${suffix ? 'pr-8' : 'pr-3'} ${className}`}
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
};
