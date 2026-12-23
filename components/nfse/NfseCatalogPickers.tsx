import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import {
  extractItemSubitemFromCTribNac,
  findNationalServiceByCode,
  getCorrelatedCClassTribForService,
  getCorrelatedIndOpForService,
  getCorrelatedNbsForService,
  isIndOpDisallowedForCst,
  NFSE_ALL_NBS_CODES,
  NFSE_CATALOG_METADATA,
  NFSE_CCLASSTRIB_CODES,
  NFSE_CST_CODES,
  NFSE_INDOP_CODES,
  NFSE_NATIONAL_SERVICES,
  NfseCClassTribItem,
  NfseCstItem,
  NfseIndOpItem,
  NfseNationalServiceItem,
  NfseNbsCorrelationItem,
} from './nfseNationalCatalog';

const normalizeSearch = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const usePopoverPosition = (
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLDivElement | null>,
  minWidth = 360
) => {
  const [coords, setCoords] = useState({ top: 0, left: 0, width: minWidth, openUpward: false });

  useEffect(() => {
    if (!isOpen || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const desiredWidth = Math.min(Math.max(rect.width, minWidth), viewportW - 24);
      const maxLeft = Math.max(12, viewportW - desiredWidth - 12);
      const left = Math.min(Math.max(12, rect.left), maxLeft);
      const spaceBelow = viewportH - rect.bottom;
      const openUpward = spaceBelow < 320 && rect.top > spaceBelow;
      const top = openUpward ? Math.max(12, rect.top - 6) : rect.bottom + 6;
      setCoords({ top, left, width: desiredWidth, openUpward });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, triggerRef, minWidth]);

  return coords;
};

interface NfseNationalServicePickerProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectService: (service: NfseNationalServiceItem) => void;
  placeholder?: string;
}

export const NfseNationalServicePicker: React.FC<NfseNationalServicePickerProps> = ({
  label = 'Código Nacional (cTribNac) *',
  value,
  onChange,
  onSelectService,
  placeholder = 'Ex.: 17.19.01',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 460);

  const selectedService = useMemo(() => findNationalServiceByCode(value), [value]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const filteredServices = useMemo(() => {
    const q = normalizeSearch(query);
    const qDigits = query.replace(/\D/g, '');
    if (!q) return NFSE_NATIONAL_SERVICES.slice(0, 80);

    const terms = q.split(/\s+/).filter(Boolean);
    return NFSE_NATIONAL_SERVICES.filter((item) => {
      if (qDigits && (item.digits.includes(qDigits) || item.code.includes(query.trim()))) {
        return true;
      }
      const haystack = normalizeSearch(`${item.code} ${item.description} ${item.groupTitle}`);
      return terms.every((term) => haystack.includes(term));
    }).slice(0, 80);
  }, [query]);

  return (
    <div className="w-full" ref={triggerRef}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {label}
        </label>
        <Tooltip
          content={`Tabela oficial Sefin Nacional (${NFSE_CATALOG_METADATA.totalServices} códigos — Anexo B ${NFSE_CATALOG_METADATA.anexoBVersion})`}
          position="top"
        >
          <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-help shrink-0">
            Tabela Sefin
          </span>
        </Tooltip>
      </div>

      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-3 pr-16 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all glass-chat-field"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <Tooltip content="Limpar código" position="top">
              <button
                type="button"
                onClick={() => onChange('')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Buscar na lista oficial Sefin Nacional" position="top">
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
            >
              <Search size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {selectedService && (
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {selectedService.description}
        </p>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 99999,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[380px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por código (17.19.01) ou atividade (contabilidade, sistemas...)"
                  className="w-full h-9 pl-8 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
                <span>
                  Anexo B {NFSE_CATALOG_METADATA.anexoBVersion} • {NFSE_CATALOG_METADATA.totalServices} serviços
                </span>
                <span>Mostrando {filteredServices.length}</span>
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredServices.length === 0 ? (
                <div className="p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum serviço encontrado para &ldquo;{query}&rdquo; na tabela oficial.
                  </p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange(query.trim());
                        setIsOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Usar código manualmente: <span className="font-mono">{query.trim()}</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredServices.map((item) => {
                  const isSelected = value.replace(/\D/g, '') === item.digits;
                  const nbsCount = getCorrelatedNbsForService(item.code).length;
                  return (
                    <button
                      key={item.digits}
                      type="button"
                      onClick={() => {
                        onSelectService(item);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/15'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-bold">
                        {item.code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                          {item.description}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="truncate max-w-[260px]">
                            Item {item.groupCode}: {item.groupTitle}
                          </span>
                          {nbsCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                              {nbsCount} NBS
                            </span>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <Check size={14} className="shrink-0 mt-1 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface NfseNbsCorrelationPickerProps {
  label?: string;
  cTribNac: string;
  value: string;
  onChange: (value: string) => void;
  onSelectCorrelation: (item: NfseNbsCorrelationItem) => void;
  placeholder?: string;
}

export const NfseNbsCorrelationPicker: React.FC<NfseNbsCorrelationPickerProps> = ({
  label = 'Código NBS',
  cTribNac,
  value,
  onChange,
  onSelectCorrelation,
  placeholder = 'Ex.: 1.1302.21.00',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 460);

  const itemSubitem = useMemo(() => extractItemSubitemFromCTribNac(cTribNac), [cTribNac]);
  const correlatedItems = useMemo(() => getCorrelatedNbsForService(cTribNac), [cTribNac]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const filteredCorrelated = useMemo(() => {
    const q = normalizeSearch(query);
    const qDigits = query.replace(/\D/g, '');
    if (!q) return correlatedItems;
    const terms = q.split(/\s+/).filter(Boolean);
    return correlatedItems.filter((item) => {
      if (qDigits && (item.nbsDigits.includes(qDigits) || item.nbs.includes(query.trim()))) {
        return true;
      }
      const haystack = normalizeSearch(`${item.nbs} ${item.description} ${item.indOp} ${item.cClassTrib}`);
      return terms.every((t) => haystack.includes(t));
    });
  }, [correlatedItems, query]);

  const filteredAllNbs = useMemo(() => {
    const q = normalizeSearch(query);
    const qDigits = query.replace(/\D/g, '');
    const correlatedSet = new Set(correlatedItems.map((c) => c.nbsDigits));

    if (!q && correlatedItems.length > 0) return [];
    if (!q) return NFSE_ALL_NBS_CODES.slice(0, 60);

    const terms = q.split(/\s+/).filter(Boolean);
    return NFSE_ALL_NBS_CODES.filter((item) => {
      if (correlatedSet.has(item.digits)) return false;
      if (qDigits && (item.digits.includes(qDigits) || item.code.includes(query.trim()))) {
        return true;
      }
      const haystack = normalizeSearch(`${item.code} ${item.description}`);
      return terms.every((t) => haystack.includes(t));
    }).slice(0, 50);
  }, [correlatedItems, query]);

  const valueDigits = value.replace(/\D/g, '');

  return (
    <div className="w-full" ref={triggerRef}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {label}
        </label>
        {correlatedItems.length > 0 && (
          <Tooltip
            content={`${correlatedItems.length} código(s) NBS correlacionado(s) ao item ${itemSubitem} no Anexo VIII (${NFSE_CATALOG_METADATA.anexoVIIIVersion})`}
            position="top"
          >
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-help shrink-0">
              <Sparkles size={10} />
              {correlatedItems.length} sugerido{correlatedItems.length > 1 ? 's' : ''}
            </span>
          </Tooltip>
        )}
      </div>

      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-3 pr-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all glass-chat-field"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <Tooltip content="Limpar NBS" position="top">
              <button
                type="button"
                onClick={() => onChange('')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Selecionar NBS (Anexo VIII / NBS 2.0)" position="top">
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronDown size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 99999,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[380px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar NBS correlacionado ou buscar em toda tabela NBS 2.0..."
                  className="w-full h-9 pl-8 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
                <span>Anexo VIII {NFSE_CATALOG_METADATA.anexoVIIIVersion}</span>
                <span>NBS 2.0 ({NFSE_CATALOG_METADATA.totalNbsCodes} códigos)</span>
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar">
              {filteredCorrelated.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-emerald-50/80 dark:bg-emerald-500/10 border-b border-emerald-200/70 dark:border-emerald-500/20 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles size={11} />
                    <span>Correlacionados ao item {itemSubitem} (Anexo VIII)</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredCorrelated.map((item) => {
                      const isSelected = valueDigits === item.nbsDigits;
                      return (
                        <button
                          key={item.nbsDigits}
                          type="button"
                          onClick={() => {
                            onSelectCorrelation(item);
                            setIsOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-500/15'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-mono text-[11px] font-bold">
                            {item.nbs}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                              {item.description}
                            </div>
                            {(item.indOp || item.cClassTrib) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                {item.indOp && (
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                                    cIndOp: {item.indOp}
                                  </span>
                                )}
                                {item.cClassTrib && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono">
                                    cClassTrib: {item.cClassTrib}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          {isSelected && (
                            <Check size={14} className="shrink-0 mt-1 text-emerald-600 dark:text-emerald-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredAllNbs.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 border-y border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Tabela Geral NBS 2.0 (Anexo B)
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredAllNbs.map((item) => {
                      const isSelected = valueDigits === item.digits;
                      return (
                        <button
                          key={item.digits}
                          type="button"
                          onClick={() => {
                            onChange(item.code);
                            setIsOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 transition-colors cursor-pointer flex items-start gap-2.5 ${
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-500/15'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-[11px] font-bold">
                            {item.code}
                          </span>
                          <span className="text-xs text-slate-700 dark:text-slate-200 leading-snug flex-1">
                            {item.description}
                          </span>
                          {isSelected && (
                            <Check size={14} className="shrink-0 mt-1 text-indigo-600 dark:text-indigo-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredCorrelated.length === 0 && filteredAllNbs.length === 0 && (
                <div className="p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum NBS encontrado para &ldquo;{query}&rdquo; na tabela oficial.
                  </p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange(query.trim());
                        setIsOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Usar NBS manualmente: <span className="font-mono">{query.trim()}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface NfseCstPickerProps {
  label?: string;
  cTribNac?: string;
  nbsCode?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectCst?: (item: NfseCstItem) => void;
  placeholder?: string;
}

export const NfseCstPicker: React.FC<NfseCstPickerProps> = ({
  label = 'CST IBS/CBS',
  cTribNac,
  nbsCode,
  value,
  onChange,
  onSelectCst,
  placeholder = 'Ex.: 000 / 200',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 360);

  const correlatedCstSet = useMemo(() => {
    const items = getCorrelatedCClassTribForService(cTribNac, nbsCode);
    return new Set(items.map((i) => i.cst));
  }, [cTribNac, nbsCode]);

  const selectedCst = useMemo(() => {
    const clean = value.replace(/\D/g, '').padStart(3, '0');
    return value.trim() ? NFSE_CST_CODES.find((c) => c.code === clean) : undefined;
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const filteredCsts = useMemo(() => {
    const q = normalizeSearch(query);
    const list = !q
      ? NFSE_CST_CODES
      : NFSE_CST_CODES.filter((item) =>
          normalizeSearch(`${item.code} ${item.description}`).includes(q)
        );
    return [...list].sort((a, b) => {
      const aCorr = correlatedCstSet.has(a.code) ? 0 : 1;
      const bCorr = correlatedCstSet.has(b.code) ? 0 : 1;
      if (aCorr !== bCorr) return aCorr - bCorr;
      return a.code.localeCompare(b.code);
    });
  }, [query, correlatedCstSet]);

  return (
    <div className="w-full" ref={triggerRef}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {label}
        </label>
        {correlatedCstSet.size > 0 && (
          <Tooltip content="CST sugerido pelo Anexo VIII para este serviço" position="top">
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-help shrink-0">
              <Sparkles size={10} />
              Anexo VIII
            </span>
          </Tooltip>
        )}
      </div>

      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-3 pr-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all glass-chat-field"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <Tooltip content="Limpar CST" position="top">
              <button
                type="button"
                onClick={() => onChange('')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Selecionar CST IBS/CBS" position="top">
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronDown size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {selectedCst && (
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {selectedCst.description}
        </p>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 99999,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[340px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar CST (000, 200, reduzida, isenção...)"
                  className="w-full h-9 pl-8 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredCsts.length === 0 ? (
                <div className="p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum CST encontrado para &ldquo;{query}&rdquo;.
                  </p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange(query.trim());
                        setIsOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Usar CST manualmente: <span className="font-mono">{query.trim()}</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredCsts.map((item) => {
                  const isSelected = value.replace(/\D/g, '') === item.code;
                  const isRecommended = correlatedCstSet.has(item.code);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        onChange(item.code);
                        onSelectCst?.(item);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 transition-colors cursor-pointer flex items-center gap-2.5 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/15'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                          isRecommended
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : 'bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300'
                        }`}
                      >
                        {item.code}
                      </span>
                      <span className="text-xs text-slate-800 dark:text-slate-100 flex-1 truncate">
                        {item.description}
                      </span>
                      {isRecommended && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                          Sugerido
                        </span>
                      )}
                      {isSelected && (
                        <Check size={14} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface NfseCClassTribPickerProps {
  label?: string;
  cTribNac?: string;
  nbsCode?: string;
  cst?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectCClassTrib: (item: NfseCClassTribItem) => void;
  placeholder?: string;
}

export const NfseCClassTribPicker: React.FC<NfseCClassTribPickerProps> = ({
  label = 'Classificação (cClassTrib)',
  cTribNac,
  nbsCode,
  cst,
  value,
  onChange,
  onSelectCClassTrib,
  placeholder = 'Ex.: 200052',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 460);

  const correlatedList = useMemo(
    () => getCorrelatedCClassTribForService(cTribNac, nbsCode),
    [cTribNac, nbsCode]
  );

  const selectedEntry = useMemo(() => {
    const clean = value.replace(/\D/g, '').padStart(6, '0');
    return value.trim() ? NFSE_CCLASSTRIB_CODES.find((c) => c.code === clean) : undefined;
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const cleanCst = (cst || '').replace(/\D/g, '').slice(0, 3);

  const { filteredCorrelated, filteredByCst, filteredOthers } = useMemo(() => {
    const q = normalizeSearch(query);
    const matches = (item: NfseCClassTribItem) => {
      if (!q) return true;
      return normalizeSearch(`${item.code} ${item.cst} ${item.description}`).includes(q);
    };

    const corr = correlatedList.filter(matches);
    const corrSet = new Set(corr.map((c) => c.code));

    const byCst = cleanCst
      ? NFSE_CCLASSTRIB_CODES.filter((item) => !corrSet.has(item.code) && item.cst === cleanCst && matches(item))
      : [];
    const byCstSet = new Set(byCst.map((c) => c.code));

    const others = NFSE_CCLASSTRIB_CODES.filter(
      (item) => !corrSet.has(item.code) && !byCstSet.has(item.code) && matches(item)
    );

    return { filteredCorrelated: corr, filteredByCst: byCst, filteredOthers: others };
  }, [correlatedList, cleanCst, query]);

  const valueDigits = value.replace(/\D/g, '');

  const renderRow = (item: NfseCClassTribItem, badgeTone: 'emerald' | 'violet' | 'slate') => {
    const isSelected = valueDigits === item.code;
    const badgeClass =
      badgeTone === 'emerald'
        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
        : badgeTone === 'violet'
        ? 'bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300'
        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200';
    return (
      <button
        key={item.code}
        type="button"
        onClick={() => {
          onSelectCClassTrib(item);
          setIsOpen(false);
        }}
        className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
          isSelected
            ? 'bg-indigo-50 dark:bg-indigo-500/15'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <div className="shrink-0 mt-0.5 flex flex-col items-start gap-1">
          <span className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold ${badgeClass}`}>
            {item.code}
          </span>
          <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">
            CST {item.cst}
          </span>
        </div>
        <span className="text-xs text-slate-800 dark:text-slate-100 leading-snug flex-1">
          {item.description}
        </span>
        {isSelected && <Check size={14} className="shrink-0 mt-1 text-indigo-600 dark:text-indigo-400" />}
      </button>
    );
  };

  return (
    <div className="w-full" ref={triggerRef}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {label}
        </label>
        {correlatedList.length > 0 && (
          <Tooltip content="Classificação tributária correlacionada no Anexo VIII" position="top">
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-help shrink-0">
              <Sparkles size={10} />
              {correlatedList.length} sugerida{correlatedList.length > 1 ? 's' : ''}
            </span>
          </Tooltip>
        )}
      </div>

      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-3 pr-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all glass-chat-field"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && (
            <Tooltip content="Limpar cClassTrib" position="top">
              <button
                type="button"
                onClick={() => onChange('')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Selecionar cClassTrib (Anexo VIII / LC 214)" position="top">
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronDown size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      {selectedEntry && (
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {selectedEntry.description}
        </p>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 99999,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[380px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cClassTrib por código (200052) ou descrição..."
                  className="w-full h-9 pl-8 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar">
              {filteredCorrelated.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-emerald-50/80 dark:bg-emerald-500/10 border-b border-emerald-200/70 dark:border-emerald-500/20 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles size={11} />
                    <span>Correlacionado ao Serviço (Anexo VIII)</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredCorrelated.map((item) => renderRow(item, 'emerald'))}
                  </div>
                </div>
              )}

              {filteredByCst.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-violet-50/80 dark:bg-violet-500/10 border-y border-violet-200/70 dark:border-violet-500/20 text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                    Compatíveis com CST {cleanCst}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredByCst.map((item) => renderRow(item, 'violet'))}
                  </div>
                </div>
              )}

              {filteredOthers.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 border-y border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Demais Classificações Tributárias (LC 214/2025)
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredOthers.map((item) => renderRow(item, 'slate'))}
                  </div>
                </div>
              )}

              {filteredCorrelated.length === 0 &&
                filteredByCst.length === 0 &&
                filteredOthers.length === 0 && (
                  <div className="p-5 text-center space-y-2.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nenhum cClassTrib encontrado para &ldquo;{query}&rdquo;.
                    </p>
                    {query.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          onChange(query.trim());
                          setIsOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Usar cClassTrib manualmente: <span className="font-mono">{query.trim()}</span>
                      </button>
                    )}
                  </div>
                )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface NfseIndOpPickerProps {
  label?: string;
  cTribNac?: string;
  nbsCode?: string;
  /** CST ou cClassTrib IBS/CBS ativo: quando pertence a 400/410/800/810/820 (ind_gIBSCBS = 0), o cIndOp é proibido (E0859). */
  cstCode?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const NfseIndOpPicker: React.FC<NfseIndOpPickerProps> = ({
  label = 'Indicador Oper. (cIndOp)',
  cTribNac,
  nbsCode,
  cstCode,
  value,
  onChange,
  placeholder = 'Ex.: 100301',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 480);

  const indOpDisallowed = useMemo(() => isIndOpDisallowedForCst(cstCode), [cstCode]);
  const cstDigits = useMemo(() => String(cstCode || '').replace(/\D/g, '').slice(0, 3), [cstCode]);

  useEffect(() => {
    if (indOpDisallowed && isOpen) setIsOpen(false);
  }, [indOpDisallowed, isOpen]);

  const correlatedList = useMemo(
    () => getCorrelatedIndOpForService(cTribNac, nbsCode),
    [cTribNac, nbsCode]
  );

  const selectedEntry = useMemo(() => {
    const clean = value.replace(/\D/g, '').padStart(6, '0');
    return value.trim() ? NFSE_INDOP_CODES.find((i) => i.code === clean) : undefined;
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const { filteredCorrelated, filteredAll } = useMemo(() => {
    const q = normalizeSearch(query);
    const matches = (item: NfseIndOpItem) => {
      if (!q) return true;
      return normalizeSearch(
        `${item.code} ${item.operationType} ${item.characteristic} ${item.incidenceLocation} ${item.legalBasis}`
      ).includes(q);
    };
    const corr = correlatedList.filter(matches);
    const corrSet = new Set(corr.map((c) => c.code));
    const all = NFSE_INDOP_CODES.filter((item) => !corrSet.has(item.code) && matches(item));
    return { filteredCorrelated: corr, filteredAll: all };
  }, [correlatedList, query]);

  const valueDigits = value.replace(/\D/g, '');

  const renderIndOpRow = (item: NfseIndOpItem, highlighted: boolean) => {
    const isSelected = valueDigits === item.code;
    return (
      <button
        key={item.code}
        type="button"
        onClick={() => {
          onChange(item.code);
          setIsOpen(false);
        }}
        className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
          isSelected
            ? 'bg-indigo-50 dark:bg-indigo-500/15'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <span
          className={`shrink-0 mt-0.5 px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold ${
            highlighted
              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
              : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
          }`}
        >
          {item.code}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
            {item.operationType}
          </div>
          {item.characteristic && (
            <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
              {item.characteristic}
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
            {item.incidenceLocation && item.incidenceLocation !== '-' && (
              <span className="px-1.5 py-0.2 rounded bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium">
                Incidência IBS: {item.incidenceLocation}
              </span>
            )}
            {item.legalBasis && (
              <span className="text-slate-400 dark:text-slate-500">{item.legalBasis}</span>
            )}
          </div>
        </div>
        {isSelected && <Check size={14} className="shrink-0 mt-1 text-indigo-600 dark:text-indigo-400" />}
      </button>
    );
  };

  return (
    <div className="w-full" ref={triggerRef}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
          {label}
        </label>
        {indOpDisallowed ? (
          <Tooltip
            content={`CST ${cstDigits} sem tributação padrão de IBS/CBS (ind_gIBSCBS = 0): a Sefin Nacional proíbe informar cIndOp (Rejeição E0859). O campo fica dispensado e é omitido automaticamente no XML.`}
            position="top"
          >
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 cursor-help shrink-0">
              Dispensado (E0859)
            </span>
          </Tooltip>
        ) : !value && correlatedList.length > 0 ? (
          <Tooltip
            content={`Aplicar sugestão oficial do Anexo VIII: ${correlatedList[0].code} — ${correlatedList[0].operationType}`}
            position="top"
          >
            <button
              type="button"
              onClick={() => onChange(correlatedList[0].code)}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
            >
              <Sparkles size={10} />
              Sugerir {correlatedList[0].code}
            </button>
          </Tooltip>
        ) : correlatedList.length > 0 ? (
          <Tooltip content="cIndOp correlacionado no Anexo VIII para este serviço" position="top">
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 cursor-help shrink-0">
              <Sparkles size={10} />
              Anexo VIII
            </span>
          </Tooltip>
        ) : null}
      </div>

      <div className="relative flex items-center">
        <input
          type="text"
          value={indOpDisallowed ? '' : value}
          disabled={indOpDisallowed}
          onChange={(e) => onChange(e.target.value)}
          placeholder={indOpDisallowed ? 'Não aplicável (omitido no XML)' : placeholder}
          className={`w-full h-10 pl-3 pr-14 rounded-xl border text-sm font-mono transition-all ${
            indOpDisallowed
              ? 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/70 text-slate-400 dark:text-slate-500 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-sans placeholder:text-xs cursor-not-allowed'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 glass-chat-field'
          }`}
        />
        {!indOpDisallowed && (
          <div className="absolute right-1.5 flex items-center gap-0.5">
            {value && (
              <Tooltip content="Limpar cIndOp" position="top">
                <button
                  type="button"
                  onClick={() => onChange('')}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
              </Tooltip>
            )}
            <Tooltip content="Selecionar cIndOp (Anexo VII NT 009)" position="top">
              <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronDown size={14} />
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      {indOpDisallowed ? (
        <p className="mt-1 text-[10px] text-amber-600/90 dark:text-amber-400/90 truncate">
          Omitido no XML para CST {cstDigits} (sem incidência IBS/CBS).
        </p>
      ) : selectedEntry ? (
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {selectedEntry.incidenceLocation && selectedEntry.incidenceLocation !== '-'
            ? `${selectedEntry.incidenceLocation} — ${selectedEntry.operationType}`
            : selectedEntry.operationType}
        </p>
      ) : null}

      {isOpen && !indOpDisallowed &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 99999,
            }}
            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[380px]"
          >
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cIndOp (100301, imóvel, tomador, prestação...)"
                  className="w-full h-9 pl-8 pr-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
                <span>Anexo VII {NFSE_CATALOG_METADATA.anexoVIIVersion}</span>
                <span>{NFSE_CATALOG_METADATA.totalIndOpCodes} códigos NFS-e</span>
              </div>
            </div>

            <div className="overflow-y-auto custom-scrollbar">
              {filteredCorrelated.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-emerald-50/80 dark:bg-emerald-500/10 border-b border-emerald-200/70 dark:border-emerald-500/20 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles size={11} />
                    <span>Correlacionado ao Serviço (Anexo VIII)</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredCorrelated.map((item) => renderIndOpRow(item, true))}
                  </div>
                </div>
              )}

              {filteredAll.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 border-y border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Tabela Oficial cIndOp — NFS-e (Anexo VII)
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredAll.map((item) => renderIndOpRow(item, false))}
                  </div>
                </div>
              )}

              {filteredCorrelated.length === 0 && filteredAll.length === 0 && (
                <div className="p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum cIndOp encontrado para &ldquo;{query}&rdquo;.
                  </p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange(query.trim());
                        setIsOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Usar cIndOp manualmente: <span className="font-mono">{query.trim()}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
