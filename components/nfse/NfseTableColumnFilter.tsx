import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ListFilter, X } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';

export interface NfseTableColumnFilterProps {
  label: string;
  isActive: boolean;
  activeCount: number;
  children: React.ReactNode;
  widthClass?: string;
  widthPx?: number;
  bodyClassName?: string;
}

export const NFSE_FILTER_INPUT_CLASS =
  'w-full h-8 text-xs px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all';

export const NfseTableColumnFilter: React.FC<NfseTableColumnFilterProps> = ({
  label,
  isActive,
  activeCount,
  children,
  widthClass = 'w-72',
  widthPx = 288,
  bodyClassName = 'space-y-2.5',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const initialAnchorPos = useRef({ top: 0, left: 0 });

  const openPanel = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    initialAnchorPos.current = { top: rect.top, left: rect.left };

    const rawLeft = rect.left;
    const left =
      rawLeft + widthPx > window.innerWidth - 8
        ? Math.max(8, window.innerWidth - widthPx - 8)
        : Math.max(8, rawLeft);

    setCoords({ top: rect.bottom + 6, left });
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        !document.getElementById('custom-select-portal')?.contains(target) &&
        !document.getElementById('grouped-select-portal')?.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node;
      if (
        (panelRef.current && panelRef.current.contains(target)) ||
        document.getElementById('custom-select-portal')?.contains(target) ||
        document.getElementById('grouped-select-portal')?.contains(target)
      ) {
        return;
      }

      if (buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        const diffTop = Math.abs(rect.top - initialAnchorPos.current.top);
        const diffLeft = Math.abs(rect.left - initialAnchorPos.current.left);
        if (diffTop < 2 && diffLeft < 2) return;
      }

      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('scroll', handleScroll, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      <Tooltip content={`Filtrar por ${label}`} position="top">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openPanel())}
          className={`relative p-1 rounded-md transition-colors cursor-pointer ${
            isActive || isOpen
              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15'
              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ListFilter size={14} strokeWidth={isActive ? 2.5 : 2} />
          {isActive && activeCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] flex items-center justify-center rounded-full text-[8px] font-black px-0.5 ring-2 ring-white dark:ring-slate-900 bg-indigo-600 text-white">
              {activeCount}
            </span>
          )}
        </button>
      </Tooltip>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: coords.top, left: coords.left }}
            className={`fixed z-[9999] ${widthClass} animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white/95 dark:bg-slate-900/95 glass-surface backdrop-blur-md border border-slate-200/80 dark:border-slate-700/60 rounded-2xl shadow-2xl ring-1 ring-black/5 dark:ring-white/5 overflow-hidden">
              <div className="flex items-center justify-between px-4 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800/60 glass-card-inset">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                  <span className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.15em]">
                    Filtrar por {label}
                  </span>
                </div>
                <Tooltip content="Fechar filtro" position="top">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </Tooltip>
              </div>
              <div className={`px-4 py-3 ${bodyClassName}`}>{children}</div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
