import React, { useState, useRef, useEffect, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, Search, ChevronDown, Info, X, Calendar, Clock } from 'lucide-react';
import { Tooltip } from './Tooltip';

interface CopyButtonProps {
  text: string | number;
  className?: string;
  iconSize?: number;
}

export const CopyButton: React.FC<CopyButtonProps> = ({ text, className = '', iconSize = 14 }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (text) {
      navigator.clipboard.writeText(text.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Tooltip content="Copiar" position="bottom">
      <button
        type="button"
        onClick={handleCopy}
        className={`p-1.5 text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 transition-colors rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100 focus:opacity-100 ${className}`}
      >
        {copied ? <Check size={iconSize} className="text-emerald-500" /> : <Copy size={iconSize} />}
      </button>
    </Tooltip>
  );
};

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  tooltip?: string;
  copyable?: boolean;
  error?: string;
  containerClassName?: string;
  icon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  tooltip,
  copyable = false,
  error,
  className = '',
  containerClassName = '',
  icon,
  ...props
}) => {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    if (props.value) {
      navigator.clipboard.writeText(props.value.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <div className="flex items-center gap-1.5 h-5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">{label}</label>
          {tooltip && (
            <Tooltip content={tooltip} position="top">
              <Info size={12} className="text-slate-400 hover:text-indigo-500 cursor-help transition-colors" />
            </Tooltip>
          )}
        </div>
      )}
      {props.disabled ? (
        <div className="relative group flex items-center min-h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50">
          {icon && (
            <div className="mr-2 text-slate-400 dark:text-slate-500">
              {icon}
            </div>
          )}
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
            {props.value || '-'}
          </span>
          {props.value && (
            <Tooltip content="Copiar" position="bottom">
              <button
                type="button"
                onClick={handleCopy}
                className="ml-auto p-1.5 text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 transition-colors rounded-md hover:bg-white dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100"
              >
                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </Tooltip>
          )}
        </div>
      ) : (
        <div className="relative group/date group">
          {icon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none">
              {icon}
            </div>
          )}
          <input
            ref={inputRef}
            className={`w-full h-10 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all
              ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'}
              ${icon ? 'pl-10' : ''}
              ${copyable || props.type === 'month' || props.type === 'date' || props.type === 'time' ? 'pr-9' : ''}
              ${props.type === 'month' ? 'text-transparent cursor-pointer' : 'text-slate-900 dark:text-slate-100'}
              ${props.type === 'month' || props.type === 'date' || props.type === 'time' ? 'dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:pointer-events-none' : ''}
              ${className}
            `}
            {...props}
            onClick={(e) => {
              if (props.type === 'month' && inputRef.current && typeof inputRef.current.showPicker === 'function') {
                try {
                  inputRef.current.showPicker();
                } catch {
                  // ignore if unsupported or already open
                }
              }
              props.onClick?.(e);
            }}
            title={(props.type === 'month' || props.type === 'date' || props.type === 'time') ? "" : props.title}
          />
          {props.type === 'month' && (
            <div className={`absolute left-[1px] top-[1px] bottom-[1px] right-9 bg-white dark:bg-slate-900 flex items-center pointer-events-none rounded-l-lg ${icon ? 'pl-10' : 'pl-3'}`}>
              <span className="text-[12px] font-medium text-slate-900 dark:text-slate-100">
                {props.value ? `${String(props.value).split('-')[1]}/${String(props.value).split('-')[0]}` : ''}
              </span>
            </div>
          )}
          {copyable && props.value && (
            <Tooltip content="Copiar" position="top">
              <button
                type="button"
                onClick={handleCopy}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-900 dark:text-slate-500 dark:hover:text-white transition-colors rounded-md hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </Tooltip>
          )}
          {(props.type === 'month' || props.type === 'date' || props.type === 'time') && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center z-10">
              <Tooltip
                content={
                  props.type === 'month'
                    ? 'Mostrar seletor de mês'
                    : props.type === 'time'
                      ? 'Mostrar seletor de horário'
                      : 'Mostrar seletor de datas'
                }
                position="top"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (inputRef.current) {
                      if (typeof inputRef.current.showPicker === 'function') {
                        try {
                          inputRef.current.showPicker();
                        } catch {
                          inputRef.current.focus();
                        }
                      } else {
                        inputRef.current.focus();
                      }
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                >
                  {props.type === 'time' ? <Clock size={15} /> : <Calendar size={15} />}
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  containerClassName?: string;
}

export const Textarea: React.FC<TextareaProps> = ({
  label,
  error,
  className = '',
  containerClassName = '',
  ...props
}) => {
  const hasCustomMinHeight = className.includes('min-h-');
  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && <label className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</label>}
      {props.disabled ? (
        <div className={`relative group flex items-start px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50 ${hasCustomMinHeight ? '' : 'min-h-[80px]'}`}>
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-words whitespace-pre-wrap">
            {props.value || '-'}
          </span>
        </div>
      ) : (
        <textarea
          className={`w-full rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all resize-y
            ${hasCustomMinHeight ? '' : 'min-h-[80px]'}
            ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'}
            ${className}
          `}
          {...props}
        />
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  tooltip?: string;
  error?: string;
  badge?: string;
  options: { value: string | number; label: string }[];
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  options,
  badge,
  className = '',
  ...props
}) => {
  const [copied, setCopied] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleCopy = (e: React.MouseEvent, text: string) => {
    e.preventDefault();
    if (text) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const selectedOption = options.find(opt => String(opt.value) === String(props.value ?? ''));
  const displayValue = selectedOption ? selectedOption.label : '-';
  const placeholderOption = options.find(opt => opt.value === '');
  const placeholderText = placeholderOption ? placeholderOption.label : 'Selecione...';

  const updateDropdownPosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const estimatedItemH = 38;
    const dropdownH = Math.min(options.length * estimatedItemH + 12, 256);
    const width = Math.min(Math.max(rect.width, 160), window.innerWidth - 16);

    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < dropdownH && rect.top > dropdownH;

    let left = rect.left;
    if (left + width > window.innerWidth - 8) {
      left = window.innerWidth - width - 8;
    }
    if (left < 8) {
      left = 8;
    }

    setDropdownStyle({
      position: 'fixed',
      top: openUpward ? Math.max(8, rect.top - dropdownH - 4) : rect.bottom + 4,
      left,
      width,
      zIndex: 99999,
    });
  };

  const handleOpen = () => {
    updateDropdownPosition();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        !(document.getElementById('custom-select-portal')?.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleScroll = (event: Event) => {
      if (document.getElementById('custom-select-portal')?.contains(event.target as Node)) {
        return;
      }
      updateDropdownPosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updateDropdownPosition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updateDropdownPosition);
    };
  }, [isOpen, options.length]);

  const triggerChange = (val: string | number) => {
    if (props.onChange) {
      const syntheticEvent = {
        target: { value: String(val), name: props.name || '' },
        currentTarget: { value: String(val), name: props.name || '' },
        preventDefault: () => { },
        stopPropagation: () => { },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      props.onChange(syntheticEvent);
    }
    setIsOpen(false);
  };

  const dropdownContent = isOpen ? (
    <div
      id="custom-select-portal"
      style={dropdownStyle}
      className="bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
    >
      <div className="max-h-60 overflow-y-auto py-1 custom-scrollbar">
        {options.map((opt, index) => {
          const isSelected = String(opt.value) === String(props.value ?? '');
          return (
            <button
              key={`${opt.value}-${index}`}
              type="button"
              onClick={() => triggerChange(opt.value)}
              className={`w-full flex items-center justify-between text-left px-3.5 py-2 text-xs sm:text-sm transition-colors cursor-pointer ${isSelected
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <span className="truncate pr-2">{opt.label}</span>
              {isSelected && <Check size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className="flex flex-col gap-1.5 font-sans" ref={containerRef}>
      {label && (
        <div className="flex items-center gap-1.5 h-5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">{label}</label>
          {badge && (
            <span className="px-1.5 py-0.5 text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded uppercase tracking-wider">
              {badge}
            </span>
          )}
          {props.tooltip && (
            <Tooltip content={props.tooltip} position="top">
              <Info size={12} className="text-slate-400 hover:text-indigo-500 cursor-help transition-colors" />
            </Tooltip>
          )}
        </div>
      )}
      {props.disabled ? (
        <div className="relative group flex items-center min-h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
            {displayValue}
          </span>
          {displayValue !== '-' && (
            <button
              type="button"
              onClick={(e) => handleCopy(e, displayValue)}
              className="group/tooltip relative ml-auto p-1.5 text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 transition-colors rounded-md hover:bg-white dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <div className="absolute top-full right-0 mt-2 hidden group-hover/tooltip:block w-max px-2 py-1 bg-slate-900 dark:bg-slate-800 text-white text-[10px] rounded shadow-lg z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-200">
                Copiar
                <div className="absolute bottom-full right-2 border-[3px] border-transparent border-b-slate-900 dark:border-b-slate-800" />
              </div>
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => isOpen ? setIsOpen(false) : handleOpen()}
            className={`w-full h-10 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm text-left flex items-center justify-between transition-all cursor-pointer
              ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400'}
              ${isOpen ? 'ring-2 ring-indigo-500 border-transparent' : ''}
              ${className}
            `}
          >
            <span className={`truncate pr-2 ${selectedOption && selectedOption.value !== '' ? 'text-slate-900 dark:text-slate-100 font-medium' : 'text-slate-400 dark:text-slate-500 font-normal'}`}>
              {selectedOption && selectedOption.value !== '' ? selectedOption.label : placeholderText}
            </span>
            <ChevronDown size={15} className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
          </button>
          {typeof document !== 'undefined' && createPortal(dropdownContent, document.body)}
        </div>
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

interface SearchableSelectProps {
  label?: string;
  tooltip?: string;
  options: { value: string | number; label: string }[];
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  clearable?: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  options,
  value,
  onChange,
  placeholder = 'Selecione...',
  error,
  tooltip,
  className = '',
  triggerClassName = '',
  disabled,
  clearable = true
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find(opt => opt.value === value);
  const displayValue = selectedOption ? selectedOption.label : (value ? String(value) : '-');

  const handleCopy = (e: React.MouseEvent, text: string) => {
    e.preventDefault();
    if (text) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(search.toLowerCase())
  );

  // Calcula posição do dropdown baseado no botão trigger
  const updateDropdownPosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownH = 280; // altura estimada máxima
    const DROPDOWN_MIN_W = 260;
    const width = Math.min(Math.max(rect.width, DROPDOWN_MIN_W), window.innerWidth - 16);

    // Decide se abre para baixo ou para cima
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < dropdownH && rect.top > dropdownH;

    // Garante que não saia da tela pela direita
    let left = rect.left;
    if (left + width > window.innerWidth - 8) {
      left = window.innerWidth - width - 8;
    }
    if (left < 8) {
      left = 8;
    }

    setDropdownStyle({
      position: 'fixed',
      top: openUpward ? rect.top - dropdownH : rect.bottom + 4,
      left,
      width,
      zIndex: 99999,
    });
  };

  const handleOpen = () => {
    updateDropdownPosition();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        !(document.getElementById('searchable-select-portal')?.contains(target))
      ) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleScroll = () => {
      updateDropdownPosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updateDropdownPosition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updateDropdownPosition);
    };
  }, [isOpen]);

  const dropdownContent = isOpen ? (
    <div
      id="searchable-select-portal"
      style={dropdownStyle}
      className="bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
    >
      {/* Campo de busca — ESTÁTICO, fora do scroll */}
      <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 glass-card-inset">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            className="w-full h-8 pl-9 pr-3 text-sm bg-slate-50 dark:bg-slate-800 glass-chat-field border-none rounded-md focus:ring-1 focus:ring-indigo-500 outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
      </div>

      {/* Lista rolável */}
      <div className="max-h-52 overflow-y-auto py-1 custom-scrollbar">
        {clearable && !!value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setIsOpen(false);
              setSearch('');
            }}
            className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-2"
          >
            <X size={13} />
            <span>Nenhum (Limpar seleção)</span>
          </button>
        )}
        {filteredOptions.length > 0 ? (
          filteredOptions.map((opt, index) => (
            <button
              key={`${opt.value}-${index}`}
              type="button"
              onClick={() => {
                onChange(opt.value.toString());
                setIsOpen(false);
                setSearch('');
              }}
              className={`w-full text-left px-4 py-2.5 text-sm hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors
                ${opt.value === value
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-500/5 font-medium'
                  : 'text-slate-700 dark:text-slate-200'
                }`}
            >
              {opt.label}
            </button>
          ))
        ) : (
          <div className="px-4 py-3 text-sm text-slate-500 text-center">Nenhum resultado</div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`} ref={containerRef}>
      {label && (
        <div className="flex items-center gap-1.5 h-5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">{label}</label>
          {tooltip && (
            <Tooltip content={tooltip} position="top">
              <Info size={12} className="text-slate-400 hover:text-indigo-500 cursor-help transition-colors" />
            </Tooltip>
          )}
        </div>
      )}
      {disabled ? (
        <div className={`relative group flex items-center min-h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50 ${triggerClassName}`}>
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
            {displayValue}
          </span>
          {displayValue !== '-' && (
            <button
              type="button"
              onClick={(e) => handleCopy(e, displayValue)}
              className="group/tooltip relative ml-auto p-1.5 text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 transition-colors rounded-md hover:bg-white dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <div className="absolute top-full right-0 mt-2 hidden group-hover/tooltip:block w-max px-2 py-1 bg-slate-900 dark:bg-slate-800 text-white text-[10px] rounded shadow-lg z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-200">
                Copiar
                <div className="absolute bottom-full right-2 border-[3px] border-transparent border-b-slate-900 dark:border-b-slate-800" />
              </div>
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => isOpen ? (setIsOpen(false), setSearch('')) : handleOpen()}
            className={`w-full h-10 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm text-left flex items-center justify-between transition-all
              ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'}
              ${isOpen ? 'ring-2 ring-indigo-500 border-transparent' : ''}
              ${triggerClassName}
            `}
          >
            <span className={selectedOption ? 'text-slate-900 dark:text-slate-100 truncate pr-2' : 'text-slate-400'}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {clearable && !!value && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange('');
                    setIsOpen(false);
                    setSearch('');
                  }}
                  className="p-1 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  title="Remover seleção"
                >
                  <X size={14} />
                </span>
              )}
              <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {typeof document !== 'undefined' && createPortal(dropdownContent, document.body)}
        </div>
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

interface ToggleProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  error?: string;
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({
  label,
  value,
  onChange,
  error,
  disabled
}) => {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</label>
      <div className="flex items-center gap-3 h-10">
        {disabled ? (
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 px-3 py-1.5 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50">
            {value ? 'Sim' : 'Não'}
          </span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onChange(!value)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${value ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
                }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${value ? 'translate-x-5' : 'translate-x-0'
                  }`}
              />
            </button>
            <span className={`text-sm font-medium ${value ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}`}>
              {value ? 'Sim' : 'Não'}
            </span>
          </>
        )}
      </div>
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

interface GroupedSelectProps {
  label?: string;
  groups: { category: string; options: { value: string | number; label: string }[] }[];
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  className?: string;
  disabled?: boolean;
}

export const GroupedSelect: React.FC<GroupedSelectProps> = ({
  label,
  groups,
  value,
  onChange,
  placeholder = 'Selecione...',
  error,
  className = '',
  disabled
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  let selectedOption: { value: string | number; label: string } | undefined;
  for (const group of groups) {
    const opt = group.options.find(o => o.value === value);
    if (opt) {
      selectedOption = opt;
      break;
    }
  }
  const displayValue = selectedOption ? selectedOption.label : placeholder;

  const updateDropdownPosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownH = 280;
    const DROPDOWN_MIN_W = 260;
    const width = Math.min(Math.max(rect.width, DROPDOWN_MIN_W), window.innerWidth - 16);

    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < dropdownH && rect.top > dropdownH;

    let left = rect.left;
    if (left + width > window.innerWidth - 8) {
      left = window.innerWidth - width - 8;
    }
    if (left < 8) {
      left = 8;
    }

    setDropdownStyle({
      position: 'fixed',
      top: openUpward ? rect.top - dropdownH : rect.bottom + 4,
      left,
      width,
      zIndex: 9999,
    });
  };

  const handleOpen = () => {
    updateDropdownPosition();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        !(document.getElementById('grouped-select-portal')?.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleScroll = () => {
      updateDropdownPosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updateDropdownPosition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updateDropdownPosition);
    };
  }, [isOpen]);

  const dropdownContent = isOpen ? (
    <div
      id="grouped-select-portal"
      style={dropdownStyle}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
    >
      <div className="max-h-64 overflow-y-auto custom-scrollbar">
        <button
          type="button"
          onClick={() => {
            onChange('');
            setIsOpen(false);
          }}
          className={`w-full text-left px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors border-b border-slate-100 dark:border-slate-800 ${!value
            ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold'
            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
        >
          {placeholder ? `Sem filtro / ${placeholder}` : 'Todos (Sem filtro)'}
        </button>

        {groups.map((group) => (
          <div key={group.category}>
            <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest bg-slate-200 dark:bg-slate-800 sticky top-0 z-10 border-y border-slate-300 dark:border-slate-700/50">
              {group.category}
            </div>
            {group.options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value.toString() === value.toString() ? '' : opt.value.toString());
                  setIsOpen(false);
                }}
                className={`w-full text-left px-4 py-2 text-sm transition-colors ${opt.value.toString() === value.toString()
                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`} ref={containerRef}>
      {label && (
        <div className="flex items-center gap-1.5 h-5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">{label}</label>
        </div>
      )}
      {disabled ? (
        <div className="relative group flex items-center min-h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
            {displayValue}
          </span>
        </div>
      ) : (
        <div className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => isOpen ? setIsOpen(false) : handleOpen()}
            className={`w-full h-10 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm text-left flex items-center justify-between transition-all
              ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'}
              ${isOpen ? 'ring-2 ring-indigo-500 border-transparent' : ''}
            `}
          >
            <span className={selectedOption ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400'}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
          {typeof document !== 'undefined' && createPortal(dropdownContent, document.body)}
        </div>
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};

export interface MultiSelectProps {
  label?: string;
  tooltip?: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  error?: string;
  className?: string;
  disabled?: boolean;
}

export const MultiSelect: React.FC<MultiSelectProps> = ({
  label,
  options,
  value,
  onChange,
  placeholder = 'Selecione...',
  error,
  tooltip,
  className = '',
  disabled
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedOptions = options.filter(opt => value.includes(String(opt.value)));
  const displayValue = selectedOptions.length > 0
    ? (selectedOptions.length === 1 ? selectedOptions[0].label : `${selectedOptions.length} selecionados`)
    : '-';

  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(search.toLowerCase())
  );

  const updateDropdownPosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownH = 280;
    const DROPDOWN_MIN_W = 260;
    const width = Math.min(Math.max(rect.width, DROPDOWN_MIN_W), window.innerWidth - 16);

    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < dropdownH && rect.top > dropdownH;

    let left = rect.left;
    if (left + width > window.innerWidth - 8) {
      left = window.innerWidth - width - 8;
    }
    if (left < 8) {
      left = 8;
    }

    setDropdownStyle({
      position: 'fixed',
      top: openUpward ? rect.top - dropdownH : rect.bottom + 4,
      left,
      width,
      zIndex: 9999,
    });
  };

  const handleOpen = () => {
    updateDropdownPosition();
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        !(document.getElementById('multi-select-portal')?.contains(target))
      ) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleScroll = () => {
      updateDropdownPosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updateDropdownPosition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updateDropdownPosition);
    };
  }, [isOpen]);

  const toggleOption = (optValue: string) => {
    if (value.includes(optValue)) {
      onChange(value.filter(v => v !== optValue));
    } else {
      onChange([...value, optValue]);
    }
  };

  const dropdownContent = isOpen ? (
    <div
      id="multi-select-portal"
      style={dropdownStyle}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
    >
      <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            className="w-full h-8 pl-9 pr-3 text-sm bg-slate-50 dark:bg-slate-800 border-none rounded-md focus:ring-1 focus:ring-indigo-500 outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          <span>{value.length} de {options.length} selecionados</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(options.map(o => String(o.value)))}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
            >
              Marcar Todos
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-rose-500 hover:underline font-semibold cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      <div className="max-h-52 overflow-y-auto py-1 custom-scrollbar">
        {filteredOptions.length > 0 ? (
          filteredOptions.map((opt) => {
            const isSelected = value.includes(String(opt.value));
            return (
              <button
                key={opt.value}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  toggleOption(String(opt.value));
                }}
                className={`w-full flex items-center justify-between px-4 py-2 text-sm hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors
                  ${isSelected
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-500/5 font-medium'
                    : 'text-slate-700 dark:text-slate-200'
                  }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                    {isSelected && <Check size={10} strokeWidth={3} />}
                  </div>
                  <span className="truncate">{opt.label}</span>
                </div>
              </button>
            );
          })
        ) : (
          <div className="px-4 py-3 text-sm text-slate-500 text-center">Nenhum resultado</div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`} ref={containerRef}>
      {label && (
        <div className="flex items-center gap-1.5 h-5">
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">{label}</label>
          {tooltip && (
            <Tooltip content={tooltip} position="top">
              <Info size={12} className="text-slate-400 hover:text-indigo-500 cursor-help transition-colors" />
            </Tooltip>
          )}
        </div>
      )}
      {disabled ? (
        <div className="relative group flex items-center min-h-[40px] px-3 py-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-lg border border-slate-100 dark:border-slate-800/50">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
            {displayValue}
          </span>
        </div>
      ) : (
        <div className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => isOpen ? (setIsOpen(false), setSearch('')) : handleOpen()}
            className={`w-full min-h-[40px] rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm text-left flex items-center justify-between transition-all
              ${error ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'}
              ${isOpen ? 'ring-2 ring-indigo-500 border-transparent' : ''}
            `}
          >
            <div className="flex flex-wrap gap-1 pr-6 flex-1 max-h-24 overflow-y-auto custom-scrollbar">
              {selectedOptions.length > 0 ? (
                selectedOptions.map(opt => (
                  <span key={opt.value} className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 rounded text-[11px] font-medium truncate max-w-[150px]">
                    <span className="truncate">{opt.label}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => { e.stopPropagation(); toggleOption(String(opt.value)); }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); toggleOption(String(opt.value)); } }}
                      className="hover:text-indigo-900 dark:hover:text-indigo-100 p-0.5 rounded-full hover:bg-indigo-100 dark:hover:bg-indigo-500/30 transition-colors shrink-0 cursor-pointer"
                      title="Remover"
                    >
                      <X size={10} />
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-slate-400">{placeholder}</span>
              )}
            </div>
            <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
          {typeof document !== 'undefined' && createPortal(dropdownContent, document.body)}
        </div>
      )}
      {error && <span className="text-xs text-red-500">{error}</span>}
    </div>
  );
};