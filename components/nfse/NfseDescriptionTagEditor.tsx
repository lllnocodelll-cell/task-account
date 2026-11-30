import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Calendar, CalendarClock, Check, ChevronDown, Sparkles, Tag, Trash2, X } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import { NFSE_DESCRIPTION_TAGS, NfseDescriptionTagKey } from './nfseTypes';
import {
  formatDateBrMask,
  formatMonthYearExtended,
  formatMonthYearMask,
} from './nfseCalculations';

export interface NfseTagValues {
  competencia: string;     // MM/AAAA
  periodo: string;         // MM/AAAA -> formatado em extenso
  vencimento: string;      // DD/MM/AAAA
  razao_prestador: string; // Razão Social do Prestador
}

interface DescriptionSegment {
  text: string;
  isTag: boolean;
  tagKey?: NfseDescriptionTagKey;
  rawTag?: string;
  start: number;
  end: number;
}

interface ActivePopoverState {
  tagKey: NfseDescriptionTagKey;
  rawTag: string;
  start: number;
  end: number;
  rect: DOMRect;
}

const TAG_TOKEN_REGEX = /(\{(?:competencia|periodo|vencimento|razao_prestador)\})/gi;

const normalizeTagKey = (rawTag: string): NfseDescriptionTagKey => {
  return rawTag.replace(/[{}]/g, '').toLowerCase() as NfseDescriptionTagKey;
};

const getTagMeta = (tagKey: NfseDescriptionTagKey) => {
  return NFSE_DESCRIPTION_TAGS.find((t) => t.key === tagKey) || NFSE_DESCRIPTION_TAGS[0];
};

const getTagIcon = (tagKey: NfseDescriptionTagKey, size = 11) => {
  switch (tagKey) {
    case 'competencia':
      return <Calendar size={size} className="shrink-0" />;
    case 'periodo':
      return <Sparkles size={size} className="shrink-0" />;
    case 'vencimento':
      return <CalendarClock size={size} className="shrink-0" />;
    case 'razao_prestador':
      return <Building2 size={size} className="shrink-0" />;
  }
};

const parseDescriptionSegments = (text: string): DescriptionSegment[] => {
  if (!text) return [];
  const segments: DescriptionSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(TAG_TOKEN_REGEX)) {
    const matchText = match[0];
    const index = match.index ?? 0;

    if (index > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, index),
        isTag: false,
        start: lastIndex,
        end: index,
      });
    }

    segments.push({
      text: matchText,
      isTag: true,
      tagKey: normalizeTagKey(matchText),
      rawTag: matchText,
      start: index,
      end: index + matchText.length,
    });

    lastIndex = index + matchText.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex),
      isTag: false,
      start: lastIndex,
      end: text.length,
    });
  }

  return segments;
};

const getTagDisplayValue = (tagKey: NfseDescriptionTagKey, values: NfseTagValues): string => {
  switch (tagKey) {
    case 'competencia':
      return values.competencia || '00/0000';
    case 'periodo':
      return values.periodo ? formatMonthYearExtended(values.periodo) : 'Mês/Ano';
    case 'vencimento':
      return values.vencimento || '00/00/0000';
    case 'razao_prestador':
      return values.razao_prestador || 'Razão Social Prestador';
  }
};

interface NfseTagEditPopoverProps {
  anchorRect: DOMRect;
  tagKey: NfseDescriptionTagKey;
  initialValue: string;
  onClose: () => void;
  onSavePreviewOnly: (formattedInput: string) => void;
  onApplyIntoText?: (resolvedText: string, formattedInput: string) => void;
  onRemoveTag?: () => void;
  previewOnlyLabel?: string;
}

const NfseTagEditPopover: React.FC<NfseTagEditPopoverProps> = ({
  anchorRect,
  tagKey,
  initialValue,
  onClose,
  onSavePreviewOnly,
  onApplyIntoText,
  onRemoveTag,
  previewOnlyLabel = 'Manter tag dinâmica',
}) => {
  const [draft, setDraft] = useState(initialValue);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const meta = getTagMeta(tagKey);

  useEffect(() => {
    setDraft(initialValue);
  }, [initialValue, tagKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const popoverStyle = useMemo<React.CSSProperties>(() => {
    const width = 300;
    const estimatedHeight = 205;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;

    let left = anchorRect.left;
    if (left + width > vw - 12) {
      left = vw - width - 12;
    }
    if (left < 12) left = 12;

    const spaceBelow = vh - anchorRect.bottom;
    const openUpward = spaceBelow < estimatedHeight && anchorRect.top > estimatedHeight;
    const top = openUpward
      ? Math.max(12, anchorRect.top - estimatedHeight - 6)
      : Math.min(vh - estimatedHeight - 12, anchorRect.bottom + 6);

    return {
      position: 'fixed',
      top,
      left,
      width,
      zIndex: 10050,
    };
  }, [anchorRect]);

  const handleDraftChange = (raw: string) => {
    if (tagKey === 'competencia' || tagKey === 'periodo') {
      setDraft(formatMonthYearMask(raw));
      return;
    }
    if (tagKey === 'vencimento') {
      setDraft(formatDateBrMask(raw));
      return;
    }
    setDraft(raw);
  };

  const resolvedValue = useMemo(() => {
    if (tagKey === 'periodo') {
      return draft ? formatMonthYearExtended(draft) : '';
    }
    return draft;
  }, [draft, tagKey]);

  const inputPlaceholder =
    tagKey === 'competencia' || tagKey === 'periodo'
      ? '00/0000'
      : tagKey === 'vencimento'
        ? '00/00/0000'
        : 'Digite o nome do prestador...';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (onApplyIntoText) {
      onApplyIntoText(resolvedValue || draft, draft);
    } else {
      onSavePreviewOnly(draft);
    }
    onClose();
  };

  return createPortal(
    <div
      ref={popoverRef}
      style={popoverStyle}
      className="rounded-xl bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 animate-in fade-in zoom-in-95 duration-100"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
            {getTagIcon(tagKey, 13)}
          </span>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
              {meta.label}
            </span>
            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-400 block leading-none mt-0.5">
              {meta.tag}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 block mb-1">
            {tagKey === 'competencia' || tagKey === 'periodo'
              ? 'Competência (MM/AAAA)'
              : tagKey === 'vencimento'
                ? 'Data de Vencimento (DD/MM/AAAA)'
                : 'Texto da Razão Social'}
          </label>
          <input
            ref={inputRef}
            type="text"
            inputMode={tagKey === 'razao_prestador' ? 'text' : 'numeric'}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder={inputPlaceholder}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono tabular-nums"
          />
          {tagKey === 'periodo' && draft && (
            <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1 font-medium">
              Exibe na nota: <strong>{resolvedValue}</strong>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-1">
          {onRemoveTag ? (
            <Tooltip content="Remover esta tag da descrição" position="top">
              <button
                type="button"
                onClick={() => {
                  onRemoveTag();
                  onClose();
                }}
                className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-transparent hover:border-rose-200 dark:hover:border-rose-500/30 transition-colors cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5">
            {onApplyIntoText && (
              <Tooltip content="Mantém a tag dinâmica no modelo e atualiza só a simulação" position="top">
                <button
                  type="button"
                  onClick={() => {
                    if (draft.trim()) onSavePreviewOnly(draft);
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {previewOnlyLabel}
                </button>
              </Tooltip>
            )}
            <button
              type="submit"
              disabled={!draft.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-sm transition-colors cursor-pointer"
            >
              <Check size={12} />
              <span>{onApplyIntoText ? 'Aplicar na descrição' : 'Atualizar'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
};

interface NfseDescriptionTagEditorProps {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  tagValues: NfseTagValues;
  onChangeTagValues: React.Dispatch<React.SetStateAction<NfseTagValues>>;
  placeholder?: string;
}

export const NfseDescriptionTagEditor: React.FC<NfseDescriptionTagEditorProps> = ({
  label = 'Descrição Padrão da NFS-e',
  value,
  onChange,
  tagValues,
  onChangeTagValues,
  placeholder,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activePopover, setActivePopover] = useState<ActivePopoverState | null>(null);

  const segments = useMemo(() => parseDescriptionSegments(value), [value]);
  const hasTags = useMemo(() => segments.some((s) => s.isTag), [segments]);

  const handleInsertTag = (tag: string) => {
    const el = textareaRef.current;
    const currentText = value || '';

    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const before = currentText.slice(0, start);
      const after = currentText.slice(end);
      const needsLeadingSpace = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n');
      const needsTrailingSpace = after.length > 0 && !after.startsWith(' ') && !after.startsWith('\n') && !after.startsWith('.');
      const inserted = `${needsLeadingSpace ? ' ' : ''}${tag}${needsTrailingSpace ? ' ' : ''}`;
      const nextValue = `${before}${inserted}${after}`;
      onChange(nextValue);

      requestAnimationFrame(() => {
        el.focus();
        const cursorPos = start + inserted.length;
        el.setSelectionRange(cursorPos, cursorPos);
      });
      return;
    }

    const separator = currentText && !currentText.endsWith(' ') && !currentText.endsWith('\n') ? ' ' : '';
    onChange(`${currentText}${separator}${tag}`);
  };

  const handleChipClick = (seg: DescriptionSegment, e: React.MouseEvent<HTMLButtonElement>) => {
    if (!seg.tagKey || !seg.rawTag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setActivePopover({
      tagKey: seg.tagKey,
      rawTag: seg.rawTag,
      start: seg.start,
      end: seg.end,
      rect,
    });
  };

  const updateSingleTagValue = (tagKey: NfseDescriptionTagKey, formattedInput: string) => {
    onChangeTagValues((prev) => ({
      ...prev,
      [tagKey]: formattedInput,
    }));
  };

  const handleApplyIntoText = (resolvedText: string, formattedInput: string) => {
    if (!activePopover) return;
    updateSingleTagValue(activePopover.tagKey, formattedInput);
    const nextText =
      value.slice(0, activePopover.start) + resolvedText + value.slice(activePopover.end);
    onChange(nextText);
  };

  const handleRemoveTagOccurrence = () => {
    if (!activePopover) return;
    const before = value.slice(0, activePopover.start);
    const after = value.slice(activePopover.end);
    const cleaned =
      before.endsWith(' ') && after.startsWith(' ')
        ? `${before}${after.slice(1)}`
        : `${before}${after}`;
    onChange(cleaned);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Tags dinâmicas para inserir na descrição:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {NFSE_DESCRIPTION_TAGS.map((t) => (
            <Tooltip key={t.key} content={`${t.label} (ex.: ${t.example})`} position="top">
              <button
                type="button"
                onClick={() => handleInsertTag(t.tag)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
              >
                <Tag size={10} />
                {t.tag}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {label && (
          <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">
            {label}
          </label>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-surface overflow-hidden">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full min-h-[96px] p-3 text-sm bg-white/75 dark:bg-slate-900/50 glass-chat-field text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none resize-y block"
          />

          {hasTags && (
            <div className="px-3.5 py-2.5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/35 glass-card-inset space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                  Tags na descrição — clique no botão para editar ou substituir o valor
                </span>
              </div>
              <div className="text-xs leading-7 text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                {segments.map((seg, idx) => {
                  if (!seg.isTag || !seg.tagKey) {
                    return <span key={`txt-${idx}`}>{seg.text}</span>;
                  }
                  const meta = getTagMeta(seg.tagKey);
                  const displayVal = getTagDisplayValue(seg.tagKey, tagValues);
                  return (
                    <Tooltip
                      key={`tag-${seg.start}-${idx}`}
                      content={`Clique para alterar ${meta.label.toLowerCase()}`}
                      position="top"
                    >
                      <button
                        type="button"
                        onClick={(e) => handleChipClick(seg, e)}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 mx-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/90 dark:border-indigo-500/40 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 shadow-sm transition-all cursor-pointer align-baseline"
                      >
                        {getTagIcon(seg.tagKey, 11)}
                        <span>{meta.label}:</span>
                        <span className="font-mono font-bold text-indigo-900 dark:text-white">
                          {displayVal}
                        </span>
                        <ChevronDown size={11} className="opacity-70" />
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {activePopover && (
        <NfseTagEditPopover
          anchorRect={activePopover.rect}
          tagKey={activePopover.tagKey}
          initialValue={tagValues[activePopover.tagKey] || ''}
          onClose={() => setActivePopover(null)}
          onSavePreviewOnly={(formatted) => updateSingleTagValue(activePopover.tagKey, formatted)}
          onApplyIntoText={handleApplyIntoText}
          onRemoveTag={handleRemoveTagOccurrence}
          previewOnlyLabel="Só na prévia"
        />
      )}
    </div>
  );
};

interface NfseEmissionTagChipsProps {
  template: string;
  competence: string; // YYYY-MM
  dueDate: string;    // YYYY-MM-DD
  emitterName: string;
  onChangeCompetence: (nextIsoMonth: string) => void;
  onChangeDueDate: (nextIsoDate: string) => void;
}

export const NfseEmissionTagChips: React.FC<NfseEmissionTagChipsProps> = ({
  template,
  competence,
  dueDate,
  emitterName,
  onChangeCompetence,
  onChangeDueDate,
}) => {
  const [activeChip, setActiveChip] = useState<{
    tagKey: 'competencia' | 'periodo' | 'vencimento';
    rect: DOMRect;
  } | null>(null);

  const detectedKeys = useMemo(() => {
    const keys: ('competencia' | 'periodo' | 'vencimento')[] = [];
    if (/\{competencia\}/i.test(template)) keys.push('competencia');
    if (/\{periodo\}|\{mes_ano\}/i.test(template)) keys.push('periodo');
    if (/\{vencimento\}/i.test(template)) keys.push('vencimento');
    return keys;
  }, [template]);

  if (detectedKeys.length === 0) return null;

  const compMmYyyy = /^\d{4}-\d{2}$/.test(competence)
    ? `${competence.slice(5, 7)}/${competence.slice(0, 4)}`
    : '';
  const dueDdMmYyyy = /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
    ? `${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)}/${dueDate.slice(0, 4)}`
    : '';

  const tagValues: NfseTagValues = {
    competencia: compMmYyyy,
    periodo: compMmYyyy,
    vencimento: dueDdMmYyyy,
    razao_prestador: emitterName,
  };

  const handleSaveChip = (formattedInput: string) => {
    if (!activeChip) return;
    if (activeChip.tagKey === 'competencia' || activeChip.tagKey === 'periodo') {
      const m = /^(\d{2})\/(\d{4})$/.exec(formattedInput.trim());
      if (m) {
        const monthNum = parseInt(m[1], 10);
        if (monthNum >= 1 && monthNum <= 12) {
          onChangeCompetence(`${m[2]}-${m[1]}`);
        }
      }
      return;
    }
    if (activeChip.tagKey === 'vencimento') {
      const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(formattedInput.trim());
      if (d) {
        onChangeDueDate(`${d[3]}-${d[2]}-${d[1]}`);
      }
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {detectedKeys.map((key) => {
        const meta = getTagMeta(key);
        const displayVal = getTagDisplayValue(key, tagValues);
        return (
          <Tooltip key={key} content={`Clique para alterar ${meta.label.toLowerCase()} na descrição`} position="top">
            <button
              type="button"
              onClick={(e) => setActiveChip({ tagKey: key, rect: e.currentTarget.getBoundingClientRect() })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/35 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-all cursor-pointer"
            >
              {getTagIcon(key, 11)}
              <span>{meta.label}:</span>
              <span className="font-mono font-bold text-indigo-900 dark:text-white">{displayVal}</span>
              <ChevronDown size={11} className="opacity-70" />
            </button>
          </Tooltip>
        );
      })}

      {activeChip && (
        <NfseTagEditPopover
          anchorRect={activeChip.rect}
          tagKey={activeChip.tagKey}
          initialValue={tagValues[activeChip.tagKey] || ''}
          onClose={() => setActiveChip(null)}
          onSavePreviewOnly={handleSaveChip}
        />
      )}
    </div>
  );
};
