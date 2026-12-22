import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import {
  BRAZIL_UF_LIST,
  IbgeMunicipality,
  loadIbgeMunicipalities,
  loadMunicipalitiesByUfFallback,
  searchIbgeMunicipalities,
} from './nfseMunicipalities';

interface NfseMunicipalityPickerProps {
  label?: string;
  city: string;
  state: string;
  ibge: string;
  hasError?: boolean;
  placeholder?: string;
  headerAction?: React.ReactNode;
  onSelect: (municipality: { city: string; state: string; ibge: string }) => void;
  onClear?: () => void;
}

const usePopoverPosition = (
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLDivElement | null>,
  minWidth = 380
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
      const openUpward = spaceBelow < 340 && rect.top > spaceBelow;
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

export const NfseMunicipalityPicker: React.FC<NfseMunicipalityPickerProps> = ({
  label,
  city,
  state,
  ibge,
  hasError = false,
  placeholder = 'Buscar município (ex.: Campinas, Curitiba ou IBGE)...',
  headerAction,
  onSelect,
  onClear,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [municipalities, setMunicipalities] = useState<IbgeMunicipality[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFallbackMode, setIsFallbackMode] = useState(false);
  const [showManualEditor, setShowManualEditor] = useState(false);
  const [manualCity, setManualCity] = useState(city);
  const [manualState, setManualState] = useState(state);
  const [manualIbge, setManualIbge] = useState(ibge);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const coords = usePopoverPosition(isOpen, triggerRef, 420);

  const cleanIbge = (ibge || '').replace(/\D/g, '');
  const hasValue = Boolean(city.trim() || state.trim() || cleanIbge);
  const isIbgeValid = cleanIbge.length === 7;

  const fetchList = async () => {
    setIsLoading(true);
    setLoadError(null);
    setIsFallbackMode(false);
    try {
      const list = await loadIbgeMunicipalities();
      setMunicipalities(list);
    } catch {
      setIsFallbackMode(true);
      setLoadError('API do IBGE indisponível no momento. Selecione uma UF acima ou edite manualmente.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setStateFilter('');
    setShowManualEditor(false);
    setManualCity(city);
    setManualState(state);
    setManualIbge(cleanIbge);
    setHighlightedIndex(0);

    if (municipalities.length === 0) {
      void fetchList();
    }

    const timer = setTimeout(() => searchInputRef.current?.focus(), 35);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Se entrou em fallback (IBGE fora do ar) e o usuário escolheu uma UF, carrega via BrasilAPI
  useEffect(() => {
    if (!isOpen || !isFallbackMode || !stateFilter) return;
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    loadMunicipalitiesByUfFallback(stateFilter)
      .then((items) => {
        if (!cancelled) setMunicipalities(items);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Serviço de consulta indisponível. Utilize a edição manual abaixo.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isFallbackMode, stateFilter]);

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

  const filteredList = useMemo(
    () => searchIbgeMunicipalities(municipalities, query, stateFilter, 60),
    [municipalities, query, stateFilter]
  );

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, stateFilter]);

  const handleSelectItem = (item: IbgeMunicipality) => {
    onSelect({
      city: item.name,
      state: item.state,
      ibge: item.ibge,
    });
    setIsOpen(false);
  };

  const handleApplyManual = () => {
    onSelect({
      city: manualCity.trim(),
      state: manualState.trim().toUpperCase().slice(0, 2),
      ibge: manualIbge.replace(/\D/g, '').slice(0, 7),
    });
    setIsOpen(false);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.min(prev + 1, Math.max(0, filteredList.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filteredList[highlightedIndex]) {
      e.preventDefault();
      handleSelectItem(filteredList[highlightedIndex]);
    }
  };

  return (
    <div className="w-full" ref={triggerRef}>
      {(label || headerAction) && (
        <div className="flex items-center justify-between gap-2 mb-1">
          {label ? (
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
              {label}
            </label>
          ) : (
            <span />
          )}
          {headerAction}
        </div>
      )}

      {/* Campo Único Minimalista */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border transition-all glass-chat-field flex items-center justify-between gap-2 cursor-pointer select-none ${
          isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
            : hasError
              ? 'border-amber-400 dark:border-amber-500/70 hover:border-amber-500'
              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <MapPin
            size={14}
            className={
              hasError
                ? 'text-amber-500 dark:text-amber-400 shrink-0'
                : hasValue
                  ? 'text-indigo-500 dark:text-indigo-400 shrink-0'
                  : 'text-slate-400 shrink-0'
            }
          />
          {hasValue ? (
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {city.trim() || 'Sem município'}
              {state.trim() ? ` / ${state.trim().toUpperCase()}` : ''}
            </span>
          ) : (
            <span className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 truncate">
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasValue && (
            isIbgeValid ? (
              <span className="font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                IBGE {cleanIbge}
              </span>
            ) : (
              <Tooltip content="Código IBGE ausente ou incompleto (7 dígitos). Clique para selecionar o município." position="top">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/35">
                  <AlertTriangle size={10} />
                  <span>Sem IBGE</span>
                </span>
              </Tooltip>
            )
          )}

          {hasValue && onClear && (
            <Tooltip content="Limpar município" position="top">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            </Tooltip>
          )}

          <ChevronDown
            size={15}
            className={`text-slate-400 transition-transform duration-150 ${isOpen ? 'rotate-180 text-indigo-500' : ''}`}
          />
        </div>
      </div>

      {/* Popover via Portal */}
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
              zIndex: 10000,
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[380px] animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Busca + Filtro Rápido de UF */}
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 space-y-2">
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Digite o nome da cidade, UF ou código IBGE..."
                  className="w-full h-9 pl-8 pr-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {query && (
                  <Tooltip content="Limpar busca" position="top">
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </Tooltip>
                )}
              </div>

              {/* Faixa horizontal rolável de UFs */}
              <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setStateFilter('')}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 transition-colors cursor-pointer ${
                    stateFilter === ''
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  Todas
                </button>
                {BRAZIL_UF_LIST.map((uf) => (
                  <button
                    key={uf}
                    type="button"
                    onClick={() => setStateFilter((prev) => (prev === uf ? '' : uf))}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 transition-colors cursor-pointer ${
                      stateFilter === uf
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {uf}
                  </button>
                ))}
              </div>
            </div>

            {/* Corpo: Lista de Municípios ou Editor Manual */}
            {showManualEditor ? (
              <div className="p-3 space-y-2.5 bg-white dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    Preenchimento manual (offline / exceção)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowManualEditor(false)}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Voltar à busca IBGE
                  </button>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-6">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Município
                    </label>
                    <input
                      type="text"
                      value={manualCity}
                      onChange={(e) => setManualCity(e.target.value)}
                      placeholder="Ex.: São Paulo"
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      UF
                    </label>
                    <input
                      type="text"
                      value={manualState}
                      onChange={(e) => setManualState(e.target.value.toUpperCase().slice(0, 2))}
                      placeholder="SP"
                      className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Código IBGE
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualIbge}
                      onChange={(e) => setManualIbge(e.target.value.replace(/\D/g, '').slice(0, 7))}
                      placeholder="7 dígitos"
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleApplyManual}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
                  >
                    Aplicar local manual
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800/70">
                {isLoading ? (
                  <div className="py-8 px-4 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                    <Loader2 size={18} className="animate-spin text-indigo-500" />
                    <span className="text-xs font-medium">Carregando municípios oficiais do IBGE...</span>
                  </div>
                ) : loadError && filteredList.length === 0 ? (
                  <div className="p-4 text-center space-y-2">
                    <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">{loadError}</p>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => void fetchList()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        <span>Tentar novamente</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowManualEditor(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 cursor-pointer"
                      >
                        <Pencil size={12} />
                        <span>Digitar manualmente</span>
                      </button>
                    </div>
                  </div>
                ) : filteredList.length === 0 ? (
                  <div className="py-7 px-4 text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Nenhum município encontrado para "{query}"
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Verifique a grafia ou remova o filtro de UF.
                    </p>
                  </div>
                ) : (
                  filteredList.map((item, idx) => {
                    const isSelected = cleanIbge === item.ibge;
                    const isHighlighted = idx === highlightedIndex;
                    return (
                      <button
                        key={item.ibge}
                        type="button"
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => handleSelectItem(item)}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : isHighlighted
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-3.5 shrink-0 flex items-center justify-center">
                            {isSelected && <Check size={13} className="text-indigo-600 dark:text-indigo-400" />}
                          </span>
                          <span className="text-xs font-semibold truncate">{item.name}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 shrink-0">
                            {item.state}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                          {item.ibge}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Rodapé informativo + acesso ao modo manual */}
            {!showManualEditor && (
              <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                <span className="truncate">
                  {municipalities.length > 0
                    ? `Base oficial IBGE (${municipalities.length.toLocaleString('pt-BR')} municípios)`
                    : 'Base oficial IBGE'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowManualEditor(true)}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                >
                  <Pencil size={10} />
                  <span>Digitar manualmente</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
