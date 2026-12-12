import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  XCircle,
  CheckCircle,
  RotateCcw,
  Plus,
  FileText,
  Clock,
  MoreHorizontal,
  X,
  User,
  ExternalLink,
  ListFilter,
  Pencil,
  Save,
  LayoutList,
  LayoutGrid,
  GripVertical,
  Calendar,
  AlertCircle,
  CheckSquare,
  Square,
  Info,
  Upload,
  File,
  Trash2,
  MapPin,
  GitMerge,
  Activity,
  Layers,
  Zap,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  BarChart2,
  Repeat,
  ListChecks,
  Bookmark,
  GitCompareArrows,
  FileCheck2,
  MinusCircle,
  ScanEye,
  Eye,
  SlidersHorizontal,
  Building2,
  Scale,
  CheckCircle2,
  SquarePlus,
  Pause,
  Loader2,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Lock,
  Send
} from 'lucide-react';
import { Card, MetricCard } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Task, TaskStatus, Priority, Client, TAX_REGIME_GROUPS, TAX_REGIME_LABELS } from '../types';
import { TableSkeleton, KanbanSkeleton } from '../components/ui/Skeleton';
import { Modal } from '../components/ui/Modal';
import { Input, Select, SearchableSelect, Toggle, GroupedSelect } from '../components/ui/Input';
import { supabase } from '../utils/supabaseClient';
import { triggerClientDocumentNotification } from '../utils/webPush';
import { compressFileIfNeeded } from '../utils/fileCompression';
import { calculateAdjustedDate } from '../utils/dateUtils';
import { ClientForm } from '../components/ClientForm';
import { ClientDetailsDrawer } from '../components/ClientDetailsDrawer';
import { TutorialsDrawer } from '../components/tutorials/TutorialsDrawer';
import { TaskTagEditor } from '../components/TaskTagEditor';
import { Tooltip } from '../components/ui/Tooltip';
import { Notification, NotificationType } from '../components/ui/Notification';
import { TaskInfoDrawer } from '../components/TaskInfoDrawer';
import { TaskDetailsDrawer } from '../components/TaskDetailsDrawer';
import { TaskTimer } from '../components/tasks/TaskTimer';
import TaskForm from '../components/TaskForm';
import { RotateCwFadingClock } from '../components/ui/RotateCwFadingClock';

// --- CONFIGS ---

const DF_MODELS = [
  { id: 'nfse', label: 'NFS-e', desc: 'Nota Fiscal de Serviços Eletrônica' },
  { id: 'nfe', label: 'NF-e', desc: 'Nota Fiscal Eletrônica' },
  { id: 'nfce', label: 'NFC-e', desc: 'Nota Fiscal de Consumidor Eletrônica' },
  { id: 'bpe', label: 'BP-e', desc: 'Bilhete de Passagem Eletrônico' },
  { id: 'cte', label: 'CT-e', desc: 'Conhecimento de Transporte Eletrônico' },
  { id: 'mdfe', label: 'MDF-e', desc: 'Manifesto Eletrônico de Documentos Fiscais' },
  { id: 'nf3e', label: 'NF3-e', desc: 'Nota Fiscal de Energia Elétrica Eletrônica' },
  { id: 'nfcom', label: 'NFCom', desc: 'Nota Fiscal Fatura de Serviços de Comunicação Eletrônica' },
  { id: 'nff', label: 'NFF', desc: 'Nota Fiscal Fácil' },
  { id: 'dce', label: 'DC-e', desc: 'Declaração de Conteúdo Eletrônica' },
  { id: 'nfag', label: 'NFAG', desc: 'Nota Fiscal de Água e Esgoto' },
  { id: 'nfabi', label: 'NF-e ABI', desc: 'Nota Fiscal de Alienação de Bens Imóveis' },
  { id: 'nfgas', label: 'NFGAS', desc: 'Nota Fiscal de Gás Canalizado' },
];

const SIMPLES_ANNEXES = ['Anexo I', 'Anexo II', 'Anexo III', 'Anexo IV', 'Anexo V', 'Nulo'];

const REGISTRATION_REGIME_LABELS: Record<string, string> = {
  'competencia': 'Competência',
  'caixa': 'Caixa'
};

// --- SHARED COMPONENTS ---

interface HeaderCellProps {
  label: string;
  fieldKey: string;
  filterValue?: string;
  isActive?: boolean;
  activeCount?: number;
  widthClass?: string;
  children: React.ReactNode;
  isVisible: boolean;
  onToggle: (key: string) => void;
}

const HeaderCell: React.FC<HeaderCellProps> = ({
  label,
  fieldKey,
  filterValue = '',
  isActive,
  activeCount = 0,
  widthClass,
  children,
  isVisible,
  onToggle
}) => {
  const hasFilter = isActive ?? !!filterValue;
  return (
    <th className={`px-6 py-4 align-top ${widthClass} ${isVisible || hasFilter ? 'relative z-50' : 'relative z-10'}`}>
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-2 h-6">
          <span className="truncate text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.1em]">{label}</span>
          <Tooltip content={`Filtrar por ${label}`} position="top">
            <button
              onClick={() => onToggle(fieldKey)}
              className={`relative p-1 rounded-md transition-colors ${hasFilter || isVisible
                ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
            >
              <ListFilter size={14} strokeWidth={hasFilter ? 2.5 : 2} />
              {hasFilter && activeCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] flex items-center justify-center rounded-full text-[8px] font-black px-0.5 ring-2 ring-white dark:ring-slate-900 bg-indigo-600 text-white">
                  {activeCount}
                </span>
              )}
            </button>
          </Tooltip>
        </div>
        {isVisible && children}
      </div>
    </th>
  );
};

// --- TABLE COLUMN FILTER PANEL ---
interface TableColumnFilterProps {
  label: string;
  isActive: boolean;
  activeCount: number;
  children: React.ReactNode;
  widthClass?: string;
  widthPx?: number;
  minHeightClass?: string;
  bodyClassName?: string;
}

const PANEL_WIDTH = 288; // w-72 = 18rem

const TableColumnFilter: React.FC<TableColumnFilterProps> = ({ 
  label, 
  isActive, 
  activeCount, 
  children,
  widthClass = 'w-72',
  widthPx = 288,
  minHeightClass = '',
  bodyClassName = 'space-y-2.5'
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

    // Ajuste de borda: se o painel ultrapassar a janela, ancora pela direita
    const rawLeft = rect.left;
    const left = rawLeft + widthPx > window.innerWidth
      ? window.innerWidth - widthPx - 8
      : rawLeft;

    setCoords({ top: rect.bottom + 6, left });
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current && !panelRef.current.contains(target) &&
        buttonRef.current && !buttonRef.current.contains(target) &&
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
      ) return;
      
      if (buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        const diffTop = Math.abs(rect.top - initialAnchorPos.current.top);
        const diffLeft = Math.abs(rect.left - initialAnchorPos.current.left);
        
        // Se o botão não se moveu significativamente, ignora o evento de scroll/layout
        if (diffTop < 2 && diffLeft < 2) {
          return;
        }
      }
      
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  return (
    <>
      {/* Botão trigger */}
      <Tooltip content={`Filtrar por ${label}`} position="top">
        <button
          ref={buttonRef}
          onClick={() => isOpen ? setIsOpen(false) : openPanel()}
          className={`relative p-1 rounded-md transition-colors ${isActive || isOpen
            ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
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

      {/* Painel via portal — renderizado no document.body, fora do overflow */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={panelRef}
          style={{ top: coords.top, left: coords.left }}
          className={`fixed z-[9999] ${widthClass} animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200`}
          onClick={e => e.stopPropagation()}
        >
          <div className={`bg-white/95 dark:bg-slate-900/95 glass-surface backdrop-blur-md border border-slate-200/80 dark:border-slate-700/60 rounded-2xl shadow-2xl ring-1 ring-black/5 dark:ring-white/5 overflow-hidden ${minHeightClass}`}>
            {/* Header do painel */}
            <div className="flex items-center justify-between px-4 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800/60 glass-card-inset">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                <span className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.15em]">
                  Filtrar por {label}
                </span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={12} />
              </button>
            </div>
            {/* Conteúdo dos filtros */}
            <div className={`px-4 py-3 ${bodyClassName}`}>
              {children}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};


interface ActionMenuProps {
  task: Task;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onConclude: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const ActionMenu: React.FC<ActionMenuProps> = ({ task, onStatusChange, onConclude, onEdit, onDelete }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isOpen && menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative flex justify-end items-center" ref={menuRef}>
      {/* Horizontal Expanded Menu */}
      <div 
        className={`absolute right-full mr-2 z-30 flex items-center gap-1 overflow-hidden transition-all duration-300 ease-out bg-white/80 dark:bg-slate-800/80 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-full shadow-lg ${isOpen ? 'opacity-100 translate-x-0 px-2 py-1.5 max-w-[250px]' : 'opacity-0 translate-x-4 max-w-0 pointer-events-none px-0 py-1.5 border-transparent'}`}
      >
        {task.status === TaskStatus.CONCLUIDA ? (
          <Tooltip content="Reabrir Tarefa">
            <button
              onClick={(e) => { e.stopPropagation(); onStatusChange(task.id, TaskStatus.PENDENTE); setIsOpen(false); }}
              className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 transition-colors shrink-0"
            >
              <RotateCcw size={16} />
            </button>
          </Tooltip>
        ) : (
          <>
            {task.status === TaskStatus.INICIADA && (
              <Tooltip content="Pausar Tarefa">
                <button
                  onClick={(e) => { e.stopPropagation(); onStatusChange(task.id, TaskStatus.PAUSADA); setIsOpen(false); }}
                  className="p-1.5 rounded-full hover:bg-amber-50 dark:hover:bg-amber-500/20 text-amber-500 transition-colors shrink-0"
                >
                  <Pause size={16} className="fill-current" />
                </button>
              </Tooltip>
            )}
            {task.status === TaskStatus.PAUSADA && (
              <Tooltip content="Retomar Tarefa">
                <button
                  onClick={(e) => { e.stopPropagation(); onStatusChange(task.id, TaskStatus.INICIADA); setIsOpen(false); }}
                  className="p-1.5 rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/20 text-blue-500 transition-colors shrink-0"
                >
                  <Play size={16} className="fill-current" />
                </button>
              </Tooltip>
            )}
            {(task.status === TaskStatus.PENDENTE || task.status === TaskStatus.ATRASADA) && (
              <Tooltip content="Iniciar">
                <button
                  onClick={(e) => { e.stopPropagation(); onStatusChange(task.id, TaskStatus.INICIADA); setIsOpen(false); }}
                  className="p-1.5 rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/20 text-blue-500 transition-colors shrink-0"
                >
                  <Play size={16} className="fill-current" />
                </button>
              </Tooltip>
            )}
            <Tooltip content="Concluir">
              <button
                onClick={(e) => { e.stopPropagation(); onConclude(task.id); setIsOpen(false); }}
                className="p-1.5 rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-500/20 text-emerald-500 transition-colors shrink-0"
              >
                <CheckCircle size={16} />
              </button>
            </Tooltip>
            {(task.status === TaskStatus.INICIADA || task.status === TaskStatus.PAUSADA) && (
              <>
                <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
                <Tooltip content="Cancelar (Voltar para Pendente)">
                  <button
                    onClick={(e) => { e.stopPropagation(); onStatusChange(task.id, TaskStatus.PENDENTE); setIsOpen(false); }}
                    className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
                  >
                    <XCircle size={16} />
                  </button>
                </Tooltip>
              </>
            )}
          </>
        )}
        {task.status !== TaskStatus.CONCLUIDA && (
          <>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
            <Tooltip content="Excluir Tarefa">
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(task); setIsOpen(false); }}
                className="p-1.5 rounded-full hover:bg-red-50 dark:hover:bg-red-500/20 text-red-500 transition-colors shrink-0"
              >
                <Trash2 size={16} />
              </button>
            </Tooltip>
          </>
        )}
      </div>

      {/* Main Trigger Button */}
      <Tooltip content={isOpen ? "Fechar Ações" : "Ações"} position="bottom">
        <button
          onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}
          className={`p-2 transition-all duration-300 rounded-lg ${isOpen
            ? 'bg-indigo-600 text-white rotate-90 shadow-md'
            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
        >
          {isOpen ? <X size={18} /> : <MoreHorizontal size={18} />}
        </button>
      </Tooltip>
    </div>
  );
};

interface TaskWorkflowPopoverProps {
  task: Task;
  onToggleWorkflow: (taskId: string, workflowId: string, currentStatus: boolean) => Promise<void>;
}

const TaskWorkflowPopover: React.FC<TaskWorkflowPopoverProps> = ({ task, onToggleWorkflow }) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const toggleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
    } else {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (rect) {
        // Ajuste para não sair da tela
        const panelWidth = 250;
        let left = rect.left;
        if (left + panelWidth > window.innerWidth - 20) {
          left = window.innerWidth - panelWidth - 20;
        }
        setCoords({ top: rect.top - 8, left });
        setIsOpen(true);
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) &&
          buttonRef.current && !buttonRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const completedCount = task.workflows?.filter(w => w.is_completed).length || 0;
  const totalCount = task.workflows?.length || 0;
  const isFullyCompleted = totalCount > 0 && completedCount === totalCount;

  return (
    <>
      <Tooltip content={isOpen ? null : 'Workflow (Checklist)'} position="top">
        <button
          ref={buttonRef}
          type="button"
          onClick={toggleOpen}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border transition-all duration-200 active:scale-95 group/wf ${
            isFullyCompleted 
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400' 
              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-sm glass-control-pill'
          }`}
        >
          <CheckCircle2 
            size={12} 
            className={`transition-colors ${isFullyCompleted ? "text-emerald-500" : "text-indigo-500 dark:text-indigo-400 group-hover/wf:text-indigo-600"}`} 
          />
          <span className="text-[10px] font-bold tracking-tight">{completedCount}/{totalCount}</span>
        </button>
      </Tooltip>

      {isOpen && createPortal(
        <div
          ref={panelRef}
          style={{ 
            top: coords.top, 
            left: coords.left,
            width: 250,
            height: 208,
            transform: 'translateY(-100%)' // Move para cima do ponto de referência
          }}
          className="fixed z-[9999] animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200"
          onClick={e => e.stopPropagation()}
        >
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/60 rounded-2xl shadow-2xl ring-1 ring-black/5 dark:ring-white/5 overflow-hidden flex flex-col h-full glass-surface">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/60 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30 shrink-0 glass-card-inset">
              <div className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isFullyCompleted ? 'bg-emerald-500' : 'bg-indigo-500'} animate-pulse`} />
                <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">Workflow</span>
              </div>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                isFullyCompleted 
                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30' 
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 glass-control-pill'
              }`}>
                {completedCount}/{totalCount}
              </span>
            </div>
            <div className="p-2 overflow-y-auto custom-scrollbar space-y-1 flex-1">
              {task.workflows?.map((wf) => (
                <button
                  key={wf.id}
                  disabled={task.status === TaskStatus.CONCLUIDA}
                  onClick={() => onToggleWorkflow(task.id, wf.id, wf.is_completed)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-left group/item ${
                    wf.is_completed 
                      ? 'bg-emerald-50/30 dark:bg-emerald-500/5 opacity-70 hover:opacity-100' 
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 glass-chat-item'
                  } ${task.status === TaskStatus.CONCLUIDA ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-all ${
                    wf.is_completed 
                      ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm shadow-emerald-500/20' 
                      : 'border-slate-300 dark:border-slate-600 bg-transparent group-hover/item:border-indigo-400'
                  }`}>
                    {wf.is_completed && <CheckCircle2 size={12} strokeWidth={3} />}
                  </div>
                  <div className="flex flex-col items-start gap-1">
                    <span className={`text-xs font-semibold transition-colors ${
                      wf.is_completed ? 'text-slate-500 line-through' : 'text-slate-700 dark:text-slate-200 group-hover/item:text-indigo-600 dark:group-hover/item:text-indigo-400'
                    }`}>
                      {wf.description}
                    </span>
                    {wf.is_mandatory && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 uppercase tracking-widest">
                        Obrigatório
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

// --- RESPONSIBLE FILTER PANEL ---
interface ResponsibleFilterPanelProps {
  tasks: Task[];
  selected: string[];
  onChange: (list: string[]) => void;
}

const ResponsibleFilterPanel: React.FC<ResponsibleFilterPanelProps> = ({ tasks, selected, onChange }) => {
  const [search, setSearch] = useState('');

  const responsibles = useMemo(() => {
    const allNames = tasks.flatMap(t => t.responsibles && t.responsibles.length > 0 ? t.responsibles : (t.responsible ? [t.responsible] : []));
    const unique = Array.from(new Set(allNames.filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [tasks]);

  const filtered = responsibles.filter(r => r.toLowerCase().includes(search.toLowerCase()));

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter(n => n !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  return (
    <div className="space-y-2">
      {/* Busca */}
      <input
        type="text"
        placeholder="Buscar colaborador..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="w-full text-[11px] bg-slate-50 dark:bg-slate-950 glass-chat-field border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 transition-all"
      />
      {/* Lista com scroll */}
      <div className="max-h-[160px] overflow-y-auto space-y-0.5 pr-1 custom-scrollbar">
        {filtered.length === 0 ? (
          <p className="text-[10px] text-slate-400 text-center py-3">Nenhum colaborador encontrado</p>
        ) : (
          filtered.map(name => {
            const isChecked = selected.includes(name);
            return (
              <button
                key={name}
                onClick={() => toggle(name)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-all text-left ${isChecked ? 'bg-indigo-50 dark:bg-indigo-500/10 glass-chat-item-active' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 glass-chat-item'}`}
              >
                <span className={`flex-shrink-0 w-3.5 h-3.5 rounded border flex items-center justify-center transition-all ${isChecked ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300 dark:border-slate-600'}`}>
                  {isChecked && <span className="text-[8px] text-white font-black leading-none">✓</span>}
                </span>
                <span className={`text-[11px] truncate ${isChecked ? 'font-semibold text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                  {name}
                </span>
              </button>
            );
          })
        )}
      </div>
      {/* Contador */}
      {selected.length > 0 && (
        <p className="text-[9px] text-indigo-500 dark:text-indigo-400 font-semibold text-center">
          {selected.length} selecionado{selected.length > 1 ? 's' : ''}
        </p>
      )}
    </div>
  );
};

// --- Kanban Column Filter State ---

interface KanbanColFilter {
  taskName: string;
  responsible: string;
  priority: string;
  taxRegime: string;
  clientName: string;
  dueDate: string;
  competence: string;
  clientDocument: string;
  clientCity: string;
  clientState: string;
  noMovement: boolean;
  exceededSublimit: boolean;
  notifiedExclusion: boolean;
  hasTag: boolean;
}

const getDefaultPreviousMonthCompetence = (): string => {
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${lastMonth.getFullYear()}-${(lastMonth.getMonth() + 1).toString().padStart(2, '0')}`;
};

const EMPTY_COL_FILTER: KanbanColFilter = {
  taskName: '', 
  responsible: '', 
  priority: '',
  taxRegime: '', 
  clientName: '', 
  dueDate: '',
  competence: '',
  clientDocument: '',
  clientCity: '',
  clientState: '',
  noMovement: false,
  exceededSublimit: false,
  notifiedExclusion: false,
  hasTag: false
};

const createDefaultKanbanColFilter = (): KanbanColFilter => ({
  ...EMPTY_COL_FILTER,
  competence: getDefaultPreviousMonthCompetence(),
});

// --- Kanban Column Component ---
interface KanbanColumnProps {
  title: string;
  status: TaskStatus;
  tasks: Task[];
  allTasks: Task[];
  totalTasks: number;
  maxRender?: number;
  onEdit: (task: Task) => void;
  onConclude: (id: string) => void;
  onDelete: (task: Task) => void;
  color: string;
  accentColor: string; // e.g. 'indigo' | 'amber' | 'rose' | 'emerald'
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDrop: (e: React.DragEvent, status: TaskStatus) => void;
  onNavigateToClient?: (clientId: string) => void;
  onViewTask: (task: Task) => void;
  onViewClient: (client: Client) => void;
  onViewTaskInfo: (task: Task) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onToggleWorkflow: (taskId: string, workflowId: string, currentStatus: boolean) => Promise<void>;
  clients: Client[];
  userProfile: any;
  onUpdateTag: (taskId: string, tag: string | null) => Promise<void>;
  percent: number;
  cardsMaxHeight?: string;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  title,
  status,
  tasks,
  allTasks,
  totalTasks,
  maxRender = 100,
  onEdit,
  onConclude,
  onDelete,
  color,
  accentColor,
  onDragStart,
  onDrop,
  onNavigateToClient,
  onViewTask,
  onViewClient,
  onViewTaskInfo,
  onStatusChange,
  onToggleWorkflow,
  clients,
  userProfile,
  onUpdateTag,
  percent,
  cardsMaxHeight
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [colFilter, setColFilter] = useState<KanbanColFilter>(() => createDefaultKanbanColFilter());
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterCoords, setFilterCoords] = useState<{ top: number; left: number; maxPanelH: number }>({ top: 0, left: 0, maxPanelH: 400 });
  const [expandedFilterSections, setExpandedFilterSections] = useState<Record<string, boolean>>({
    tarefa: true,
    cliente: false,
    fiscal: false
  });
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterPanelRef = useRef<HTMLDivElement>(null);

  const toggleFilterSection = (section: string) => {
    setExpandedFilterSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const openFilterPanel = () => {
    if (!filterBtnRef.current) return;
    const rect = filterBtnRef.current.getBoundingClientRect();
    const panelW = 288;
    let left = rect.left;
    const top = rect.bottom + 6;
    // Ajuste horizontal: não sai da borda direita
    if (left + panelW > window.innerWidth - 8) left = window.innerWidth - panelW - 8;
    if (left < 8) left = 8;
    // Altura máxima disponível abaixo do botão (com margem de 16px da borda)
    const maxPanelH = Math.max(200, window.innerHeight - top - 16);
    setFilterCoords({ top, left, maxPanelH });
    setIsFilterOpen(true);
  };

  // click outside fecha o painel
  useEffect(() => {
    if (!isFilterOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        filterPanelRef.current && !filterPanelRef.current.contains(target) &&
        filterBtnRef.current && !filterBtnRef.current.contains(target) &&
        !document.getElementById('custom-select-portal')?.contains(target) &&
        !document.getElementById('grouped-select-portal')?.contains(target)
      ) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isFilterOpen]);

  const activeFilterCount = Object.entries(colFilter).filter(([_, value]) => {
    return value !== '' && value !== false;
  }).length;
  const isFilterActive = activeFilterCount > 0;

  const localFilteredTasks = tasks.filter(task => {
    const dueDateMatch = !colFilter.dueDate || task.dueDate === colFilter.dueDate;
    const competenceMatch = !colFilter.competence || task.competence.toLowerCase().includes(colFilter.competence.toLowerCase());
    const docMatch = !colFilter.clientDocument || (task.clientDocument ?? '').toLowerCase().includes(colFilter.clientDocument.toLowerCase());
    const cityMatch = !colFilter.clientCity || (task.clientCity ?? '').toLowerCase().includes(colFilter.clientCity.toLowerCase());
    const stateMatch = !colFilter.clientState || task.clientState === colFilter.clientState;
    const noMovementMatch = !colFilter.noMovement || task.noMovement === true;
    const sublimitMatch = !colFilter.exceededSublimit || task.exceededSublimit === true;
    const exclusionMatch = !colFilter.notifiedExclusion || task.notifiedExclusion === true;
    const hasTagMatch = !colFilter.hasTag || !!task.temporary_tag;

    return (
      task.taskName.toLowerCase().includes(colFilter.taskName.toLowerCase()) &&
      task.responsible.toLowerCase().includes(colFilter.responsible.toLowerCase()) &&
      (colFilter.priority === '' || task.priority === colFilter.priority) &&
      (colFilter.taxRegime === '' || task.taxRegime === colFilter.taxRegime) &&
      task.clientName.toLowerCase().includes(colFilter.clientName.toLowerCase()) &&
      dueDateMatch &&
      competenceMatch &&
      docMatch &&
      cityMatch &&
      stateMatch &&
      noMovementMatch &&
      sublimitMatch &&
      exclusionMatch &&
      hasTagMatch
    );
  }).sort((a, b) => {
    const compCompare = (a.competence || '').localeCompare(b.competence || '');
    if (compCompare !== 0) return compCompare;
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });

  const macroTotalTasks = colFilter.competence
    ? allTasks.filter((t) =>
        (t.competence || '').toLowerCase().includes(colFilter.competence.toLowerCase())
      ).length
    : (allTasks.length || totalTasks);

  const visibleCount = localFilteredTasks.length;
  const macroPercent = macroTotalTasks > 0 ? Math.round((visibleCount / macroTotalTasks) * 100) : 0;
  const renderedKanbanTasks = localFilteredTasks.slice(0, maxRender);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    onDrop(e, status);
  };

  // Mapeamento de accent para classes CSS
  const accentMap: Record<string, { btn: string; badge: string; dot: string; input: string }> = {
    indigo: {
      btn: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-600 dark:text-indigo-400',
      badge: 'bg-indigo-600 text-white',
      dot: 'bg-indigo-500',
      input: 'focus:ring-indigo-500/30 focus:border-indigo-400'
    },
    amber: {
      btn: 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-400',
      badge: 'bg-amber-500 text-white',
      dot: 'bg-amber-500',
      input: 'focus:ring-amber-500/30 focus:border-amber-400'
    },
    rose: {
      btn: 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400',
      badge: 'bg-rose-500 text-white',
      dot: 'bg-rose-500',
      input: 'focus:ring-rose-500/30 focus:border-rose-400'
    },
    emerald: {
      btn: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-400',
      badge: 'bg-emerald-500 text-white',
      dot: 'bg-emerald-500',
      input: 'focus:ring-emerald-500/30 focus:border-emerald-400'
    },
  };
  const accent = accentMap[accentColor] || accentMap.indigo;

  const inputBase = `w-full text-[11px] bg-slate-50 dark:bg-slate-950 glass-chat-field border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 transition-all ${accent.input}`;

  return (
    <div
      className={`flex flex-col h-full min-h-0 rounded-xl p-3 border transition-colors duration-200
        ${isDragOver
          ? 'bg-indigo-50/50 dark:bg-indigo-900/10 border-indigo-300 dark:border-indigo-700 shadow-inner'
          : 'bg-slate-100/50 dark:bg-slate-900/50 glass-card-inset border-slate-200 dark:border-slate-800'
        }`}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >

      {/* Cabeçalho da Coluna */}
      <div className="relative mb-3 shrink-0">

        {/* Linha do cabeçalho */}
        <div className={`flex items-center justify-between px-1 pb-2 border-b-2 ${color}`}>
          <h3 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.1em]">{title}</h3>

          <div className="flex items-center gap-1.5">
            {/* Contador: X/Total macro do período */}
            <Tooltip
              content={
                isFilterActive
                  ? `${visibleCount} de ${macroTotalTasks} tarefa${macroTotalTasks === 1 ? '' : 's'}${colFilter.competence ? ` (comp. ${colFilter.competence.split('-').reverse().join('/')})` : ''}`
                  : `${visibleCount} de ${macroTotalTasks} tarefa${macroTotalTasks === 1 ? '' : 's'}`
              }
              position="top"
            >
              <span className="bg-slate-200 dark:bg-slate-800 glass-control-pill text-slate-700 dark:text-slate-300 text-[10px] px-1.5 py-0.5 rounded font-bold cursor-default">
                {`${visibleCount}/${macroTotalTasks}`}
              </span>
            </Tooltip>
            <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${accent.badge}`}>
              {macroPercent}%
            </span>

            {/* Botão de Filtro */}
            <Tooltip content="Filtrar coluna" position="top">
              <button
                ref={filterBtnRef}
                onClick={(e) => { e.stopPropagation(); isFilterOpen ? setIsFilterOpen(false) : openFilterPanel(); }}
                className={`relative p-1.5 rounded-lg border transition-all duration-200 ${
                  isFilterActive || isFilterOpen
                    ? accent.btn
                    : 'border-slate-200 dark:border-slate-700 glass-control-pill text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                }`}
              >
                <SlidersHorizontal size={12} strokeWidth={2.5} />
                {isFilterActive && (
                  <span className={`absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] flex items-center justify-center rounded-full text-[8px] font-black px-0.5 ring-2 ring-white dark:ring-slate-900 ${accent.badge}`}>
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Painel de Filtro — via portal no document.body para evitar clipping por overflow */}
        {isFilterOpen && typeof document !== 'undefined' && createPortal(
          <div
            ref={filterPanelRef}
            style={{ top: filterCoords.top, left: filterCoords.left, width: 288 }}
            className="fixed z-[9999] animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-white/95 dark:bg-slate-900/95 glass-surface backdrop-blur-md border border-slate-200/80 dark:border-slate-700/60 rounded-2xl shadow-2xl ring-1 ring-black/5 dark:ring-white/5 overflow-hidden">

              {/* Topo do painel */}
              <div className="flex items-center justify-between px-3.5 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800/60 glass-card-inset">
                <div className="flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full ${accent.dot}`} />
                  <span className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.15em]">
                    Filtrar Coluna
                  </span>
                </div>
                <button
                  onClick={() => setIsFilterOpen(false)}
                  className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X size={12} />
                </button>
              </div>

              {/* Campos de filtro */}
              <div className="px-3.5 py-3 space-y-1 overflow-y-auto custom-scrollbar" style={{ maxHeight: filterCoords.maxPanelH - 120 }}>

                {/* GRUPO: TAREFA */}
                <div>
                  <button
                    onClick={() => toggleFilterSection('tarefa')}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all duration-150 group ${
                      expandedFilterSections.tarefa
                        ? 'bg-indigo-50 dark:bg-indigo-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <FileText size={11} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
                    <span className="flex-1 text-left text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider">Tarefa</span>
                    {(colFilter.taskName || colFilter.responsible || colFilter.priority) && (
                      <span className={`w-1.5 h-1.5 rounded-full ${accent.dot} shrink-0`} />
                    )}
                    {expandedFilterSections.tarefa
                      ? <ChevronDown size={11} className="text-slate-400 shrink-0" />
                      : <ChevronRight size={11} className="text-slate-400 shrink-0" />
                    }
                  </button>

                  {expandedFilterSections.tarefa && (
                    <div className="space-y-2 mt-2 px-1 pb-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <input
                        type="text"
                        placeholder="Nome da tarefa..."
                        className={inputBase}
                        value={colFilter.taskName}
                        onChange={e => setColFilter(p => ({ ...p, taskName: e.target.value }))}
                      />
                      <input
                        type="text"
                        placeholder="Responsável..."
                        className={inputBase}
                        value={colFilter.responsible}
                        onChange={e => setColFilter(p => ({ ...p, responsible: e.target.value }))}
                      />
                      <Select
                        className="!h-8 !text-[11px] !px-2.5 !py-1.5 bg-slate-50 dark:bg-slate-950 glass-chat-field"
                        value={colFilter.priority}
                        onChange={e => setColFilter(p => ({ ...p, priority: e.target.value }))}
                        options={[
                          { value: '', label: 'Todas as Prioridades' },
                          { value: 'Alta', label: 'Prioridade Alta' },
                          { value: 'Média', label: 'Prioridade Média' },
                          { value: 'Baixa', label: 'Prioridade Baixa' },
                        ]}
                      />
                    </div>
                  )}
                </div>

                {/* Separador */}
                <div className="border-t border-slate-100 dark:border-slate-800/60" />

                {/* GRUPO: CLIENTE */}
                <div>
                  <button
                    onClick={() => toggleFilterSection('cliente')}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all duration-150 ${
                      expandedFilterSections.cliente
                        ? 'bg-blue-50 dark:bg-blue-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Building2 size={11} className="text-blue-500 dark:blue-400 shrink-0" />
                    <span className="flex-1 text-left text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider">Cliente</span>
                    {(colFilter.clientName || colFilter.clientDocument || colFilter.clientCity || colFilter.clientState) && (
                      <span className={`w-1.5 h-1.5 rounded-full ${accent.dot} shrink-0`} />
                    )}
                    {expandedFilterSections.cliente
                      ? <ChevronDown size={11} className="text-slate-400 shrink-0" />
                      : <ChevronRight size={11} className="text-slate-400 shrink-0" />
                    }
                  </button>

                  {expandedFilterSections.cliente && (
                    <div className="space-y-2 mt-2 px-1 pb-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <input
                        type="text"
                        placeholder="Nome do cliente..."
                        className={inputBase}
                        value={colFilter.clientName}
                        onChange={e => setColFilter(p => ({ ...p, clientName: e.target.value }))}
                      />
                      <input
                        type="text"
                        placeholder="CNPJ / CPF..."
                        className={inputBase}
                        value={colFilter.clientDocument}
                        onChange={e => setColFilter(p => ({ ...p, clientDocument: e.target.value }))}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Cidade..."
                          className={inputBase}
                          value={colFilter.clientCity}
                          onChange={e => setColFilter(p => ({ ...p, clientCity: e.target.value }))}
                        />
                        <Select
                          className="!h-8 !text-[11px] !px-2.5 !py-1.5 bg-slate-50 dark:bg-slate-950 glass-chat-field"
                          value={colFilter.clientState}
                          onChange={e => setColFilter(p => ({ ...p, clientState: e.target.value }))}
                          options={[
                            { value: '', label: 'UF' },
                            ...['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].map(uf => ({ value: uf, label: uf })),
                          ]}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Separador */}
                <div className="border-t border-slate-100 dark:border-slate-800/60" />

                {/* GRUPO: FISCAL E STATUS */}
                <div>
                  <button
                    onClick={() => toggleFilterSection('fiscal')}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all duration-150 ${
                      expandedFilterSections.fiscal
                        ? 'bg-amber-50 dark:bg-amber-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Scale size={11} className="text-amber-500 dark:text-amber-400 shrink-0" />
                    <span className="flex-1 text-left text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider">Fiscal e Status</span>
                    {(colFilter.taxRegime || colFilter.competence !== '' || colFilter.dueDate || colFilter.noMovement || colFilter.exceededSublimit || colFilter.notifiedExclusion) && (
                      <span className={`w-1.5 h-1.5 rounded-full ${accent.dot} shrink-0`} />
                    )}
                    {expandedFilterSections.fiscal
                      ? <ChevronDown size={11} className="text-slate-400 shrink-0" />
                      : <ChevronRight size={11} className="text-slate-400 shrink-0" />
                    }
                  </button>

                  {expandedFilterSections.fiscal && (
                    <div className="space-y-2 mt-2 px-1 pb-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <GroupedSelect
                        className="!min-h-8 !h-8 !text-[11px] !px-2.5 !py-1.5 bg-slate-50 dark:bg-slate-950 glass-chat-field"
                        value={colFilter.taxRegime}
                        onChange={val => setColFilter(p => ({ ...p, taxRegime: val }))}
                        placeholder="Todos os Regimes"
                        groups={[
                          { category: 'Geral', options: [{ value: '', label: 'Todos os Regimes' }] },
                          ...TAX_REGIME_GROUPS,
                        ]}
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <div className="relative group">
                          <div className="w-full text-[11px] bg-slate-50 dark:bg-slate-950 glass-chat-field border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-slate-800 dark:text-slate-100 pointer-events-none group-focus-within:ring-2">
                            <span className="text-[9.5px] font-bold uppercase truncate">
                              {colFilter.competence ? colFilter.competence.split('-').reverse().join('/') : <span className="text-slate-400 dark:text-slate-500 font-normal">Competência</span>}
                            </span>
                            <Calendar size={12} className="text-slate-400 dark:text-slate-500 shrink-0 ml-1" />
                          </div>
                          <input
                            type="month"
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 dark:[color-scheme:dark]"
                            value={colFilter.competence}
                            onChange={e => setColFilter(p => ({ ...p, competence: e.target.value }))}
                            onClick={(e) => {
                              try {
                                (e.target as any).showPicker?.();
                              } catch {}
                            }}
                          />
                        </div>
                        <input
                          type="date"
                          className={`${inputBase} dark:[color-scheme:dark]`}
                          value={colFilter.dueDate}
                          onChange={e => setColFilter(p => ({ ...p, dueDate: e.target.value }))}
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          onClick={() => setColFilter(p => ({ ...p, noMovement: !p.noMovement }))}
                          className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border transition-all text-[10px] font-bold ${colFilter.noMovement ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-500'}`}
                        >
                          <span>S. Mov.</span>
                          {colFilter.noMovement && <span className="ml-1">✓</span>}
                        </button>
                        <button
                          onClick={() => setColFilter(p => ({ ...p, exceededSublimit: !p.exceededSublimit }))}
                          className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border transition-all text-[10px] font-bold ${colFilter.exceededSublimit ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-500'}`}
                        >
                          <span>Sublim.</span>
                          {colFilter.exceededSublimit && <span className="ml-1">✓</span>}
                        </button>
                        <button
                          onClick={() => setColFilter(p => ({ ...p, notifiedExclusion: !p.notifiedExclusion }))}
                          className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border transition-all text-[10px] font-bold ${colFilter.notifiedExclusion ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-500'}`}
                        >
                          <span>Exclus.</span>
                          {colFilter.notifiedExclusion && <span className="ml-1">✓</span>}
                        </button>
                        <button
                          onClick={() => setColFilter(p => ({ ...p, hasTag: !p.hasTag }))}
                          className={`flex-1 flex items-center justify-between px-2 py-1.5 rounded-lg border transition-all text-[10px] font-bold ${colFilter.hasTag ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-600 dark:text-indigo-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-500'}`}
                        >
                          <span>Tags</span>
                          {colFilter.hasTag && <span className="ml-1">✓</span>}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Rodapé — Limpar */}
              <div className="px-3.5 pb-3 pt-0">
                <div className="border-t border-slate-100 dark:border-slate-800/60 glass-card-inset -mx-3.5 px-3.5 pt-2.5 flex items-center justify-between">
                  <span className="text-[9px] text-slate-400 dark:text-slate-500">
                    {activeFilterCount === 0
                      ? 'Sem filtros ativos'
                      : `${activeFilterCount} filtro${activeFilterCount > 1 ? 's' : ''} ativo${activeFilterCount > 1 ? 's' : ''}`}
                  </span>
                  <button
                    onClick={() => setColFilter({ ...EMPTY_COL_FILTER })}
                    disabled={!isFilterActive}
                    className={`text-[10px] font-semibold px-2.5 py-1 rounded-lg transition-all ${
                      isFilterActive
                        ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                        : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    Limpar tudo
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>

      <div 
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [&::-webkit-scrollbar]:h-0 [-ms-overflow-style:none] [scrollbar-width:none] space-y-3 px-1 pb-2"
        style={cardsMaxHeight ? { maxHeight: cardsMaxHeight } : undefined}
      >
        {renderedKanbanTasks.map(task => {
          const clientData = clients.find(c => c.id === task.clientId);
          const visibleAnnexes = task.selectedAnnexes?.filter(a => a !== 'Nulo' && a !== 'Sem Anexo') || [];
          const hasSimplesBadges = ['simples', 'simples_iva'].includes(task.taxRegime) && (
            visibleAnnexes.length > 0 || task.factorR || task.exceededSublimit || task.notifiedExclusion
          );
          const hasExtraInfo = (task.clientDfes && task.clientDfes.length > 0) || 
                              (task.clientAccesses && task.clientAccesses.length > 0) || 
                              (task.clientLegislations && task.clientLegislations.length > 0) || 
                              task.observation || 
                              task.noMovement;

          return (
            <div
              key={task.id}
              draggable
              onDragStart={(e) => onDragStart(e, task.id)}
              className={`bg-white dark:bg-slate-800 glass-surface glass-surface-interactive glass-preserve-top-border rounded-xl shadow-md border border-slate-200 dark:border-slate-700 border-t-4 ${color.replace('border-', 'border-t-')} hover:-translate-y-1 hover:shadow-xl transition-all duration-200 active:cursor-grabbing group select-none relative cursor-default`}
            >
              <div className="flex justify-between items-center px-3 pt-3 pb-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <h4 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                    {task.taskName}
                  </h4>
                </div>
                <div className="flex items-center gap-1.5">
                  <GripVertical size={13} className="text-slate-300 dark:text-slate-600" />
                  <div className="flex flex-col items-end">
                    <Tooltip
                      content={(task.responsibles && task.responsibles.length > 0) ? task.responsibles.join(', ') : (task.responsible || null)}
                      position="top"
                    >
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 leading-tight">
                        {(task.responsibles && task.responsibles.length > 1)
                          ? `${task.responsibles[0].split(' ')[0]} +${task.responsibles.length - 1}`
                          : (task.responsible ? task.responsible.split(' ').slice(0, 2).join(' ') : '---')}
                      </span>
                    </Tooltip>
                    {task.sector && (
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 leading-tight">{task.sector}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-3 pb-2 flex flex-wrap items-center justify-start gap-2">
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide ${
                  task.priority === Priority.ALTA ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                  task.priority === Priority.MEDIA ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                  'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                }`}>
                  {task.priority}
                </span>

                <Tooltip content="Dados da Tarefa">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewTask(task);
                    }}
                    className="p-1 bg-slate-50 dark:bg-slate-900 glass-control-pill border border-slate-200 dark:border-slate-700 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shadow-sm active:scale-90"
                  >
                    <Eye size={13} />
                  </button>
                </Tooltip>

                {task.workflows && task.workflows.length > 0 && (
                  <TaskWorkflowPopover 
                    task={task} 
                    onToggleWorkflow={onToggleWorkflow} 
                  />
                )}

                {task.status === TaskStatus.PAUSADA && (
                  <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-500/10 text-[9px] text-amber-700 dark:text-amber-400 font-bold whitespace-nowrap border border-amber-200 dark:border-amber-500/30 rounded-md shadow-sm flex items-center gap-1">
                    <Pause size={9} className="fill-current" /> Pausada
                  </span>
                )}

                {task.noMovement && (
                  <span className="px-2 py-0.5 bg-red-50 dark:bg-red-500/10 text-[9px] text-red-600 dark:text-red-400 font-black whitespace-nowrap border border-red-100 dark:border-red-900/30 rounded-md shadow-sm">
                    Sem Movimento
                  </span>
                )}

                <TaskTagEditor
                  taskId={task.id}
                  initialTag={task.temporary_tag}
                  onSave={onUpdateTag}
                  isKanban={true}
                />
              </div>

              {task.taxRegime && (
                <div className="mx-3 mb-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 glass-card-inset border border-slate-100 dark:border-slate-700/50">
                  <span className="text-[8.5px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">Regime Fiscal</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                      {TAX_REGIME_LABELS[task.taxRegime] || task.taxRegime}
                    </span>
                    {task.registrationRegime && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-[8.5px] text-slate-600 dark:text-slate-400 font-bold shrink-0">
                        <Activity size={8} />
                        {REGISTRATION_REGIME_LABELS[task.registrationRegime] || task.registrationRegime}
                      </span>
                    )}
                  </div>
                  {hasSimplesBadges && (
                    <div className="flex flex-wrap gap-1 mt-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-700/50">
                      {(() => {
                        const cardVisibleAnnexes = task.selectedAnnexes?.filter(a => a !== 'Nulo' && a !== 'Sem Anexo') || [];
                        if (cardVisibleAnnexes.length === 0) return null;
                        return (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-[9px] text-emerald-700 dark:text-emerald-400 font-bold border border-emerald-200 dark:border-emerald-500/20">
                            <Layers size={8} /> Anexo: {cardVisibleAnnexes.map(a => a.replace('Anexo ', '')).join(', ')}
                          </span>
                        );
                      })()}
                      {task.factorR && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-[9px] text-indigo-700 dark:text-indigo-400 font-bold border border-indigo-200 dark:border-indigo-500/20">
                          <Zap size={8} fill="currentColor" /> Fator R
                        </span>
                      )}
                      {task.exceededSublimit && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/10 text-[9px] text-amber-700 dark:text-amber-400 font-bold border border-amber-200 dark:border-amber-500/20">
                          <AlertTriangle size={8} /> Sublimite
                        </span>
                      )}
                      {task.notifiedExclusion && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/10 text-[9px] text-rose-700 dark:text-rose-400 font-bold border border-rose-200 dark:border-rose-500/20">
                          <AlertTriangle size={8} /> Exclusão
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div
                className="mx-3 mb-2 px-2.5 py-2 rounded-lg bg-indigo-50/40 dark:bg-indigo-900/10 glass-card-inset border border-indigo-100 dark:border-indigo-800/30 group/client"
              >
                <div className="flex items-start justify-between gap-1 mb-0.5">
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-tight line-clamp-2 transition-colors">
                    {task.clientName}
                  </p>
                </div>
                {clientData?.document && (
                  <div className="text-[9px] text-slate-400 dark:text-slate-500 font-mono tracking-wide mb-1">
                    {clientData.document}
                  </div>
                )}
                {(task.clientCity || task.clientState) && (
                  <div className="flex items-center gap-1 text-[9px] text-slate-400 dark:text-slate-500 font-medium mb-1.5">
                    <MapPin size={8} className="text-slate-300 dark:text-slate-600 shrink-0" />
                    <span className="truncate">{task.clientCity}{task.clientCity && task.clientState ? ' - ' : ''}{task.clientState}</span>
                  </div>
                )}
                {(task.establishmentType || hasExtraInfo) && (
                  <div className="flex items-center justify-between gap-1.5 mt-1 pt-1.5 border-t border-indigo-100/50 dark:border-indigo-800/30">
                    <div>
                      {task.establishmentType && (
                        <span className={`inline-flex items-center justify-center h-[26px] gap-1 px-2 text-[9px] font-bold uppercase tracking-wide rounded-md ${
                          task.establishmentType === 'matriz'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        }`}>
                          <GitMerge size={10} />
                          {task.establishmentType === 'matriz' ? 'Matriz' : 'Filial'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Tooltip content="Dados da Empresa">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (clientData) onViewClient(clientData);
                          }}
                          className="h-[26px] w-[26px] flex items-center justify-center bg-slate-50 dark:bg-slate-900 glass-control-pill border border-slate-200 dark:border-slate-800 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-90"
                        >
                          <Eye size={14} />
                        </button>
                      </Tooltip>

                      {hasExtraInfo && (
                        <Tooltip content="Acessos">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewTaskInfo(task);
                            }}
                            className="h-[26px] w-[26px] flex items-center justify-center bg-slate-50 dark:bg-slate-900 glass-control-pill border border-slate-200 dark:border-slate-800 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-90"
                          >
                            <ExternalLink size={14} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-3 pb-2 pt-2 border-t border-slate-100 dark:border-slate-700/50">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0 py-0.5">
                  {task.recurrence && !['unico', 'nao_recorre', 'none'].includes(task.recurrence) && (
                    <>
                      <div className="flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 text-indigo-700 dark:text-indigo-400 rounded-md shadow-sm">
                        <Repeat size={9} className="shrink-0" />
                        <span className="text-[9px] font-bold capitalize tracking-wide">{task.recurrence}</span>
                      </div>
                      <div className="w-px h-3 bg-slate-300 dark:bg-slate-600/60" />
                    </>
                  )}
                  <Tooltip content="Competência" position="top" className="w-fit">
                    <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-600 dark:text-slate-400 cursor-help">
                      <Calendar size={10} className="text-slate-400 dark:text-slate-500 shrink-0" />
                      <span className="uppercase tracking-[0.05em]">{task.competence}</span>
                    </div>
                  </Tooltip>
                  {task.dueDate && (
                    <>
                      <div className="w-px h-3 bg-slate-300 dark:bg-slate-600/60" />
                      <Tooltip content="Vencimento" position="top" className="w-fit">
                        <div className="flex items-center gap-1 text-[9.5px] font-bold text-indigo-600 dark:text-indigo-400 cursor-help">
                          <Clock size={10} className="shrink-0" />
                          <span>{task.dueDate.split('-').reverse().join('/')}</span>
                        </div>
                      </Tooltip>
                    </>
                  )}
                  {task.createdAt && (
                    <>
                      <div className="w-px h-3 bg-slate-300 dark:bg-slate-600/60" />
                      <Tooltip
                        content={`Criada em: ${new Date(task.createdAt).toLocaleDateString('pt-BR')} às ${new Date(task.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                        position="top"
                        className="w-fit"
                      >
                        <div className="flex items-center gap-1 text-[9.5px] font-bold text-slate-500 dark:text-slate-400 cursor-help">
                          <RotateCwFadingClock size={10} className="shrink-0 text-slate-400 dark:text-slate-500" />
                          <span>{new Date(task.createdAt).toLocaleDateString('pt-BR')}</span>
                        </div>
                      </Tooltip>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between px-3 py-2 bg-slate-50/50 dark:bg-slate-900/30 glass-card-inset border-t border-slate-100 dark:border-slate-700/50 rounded-b-xl gap-2">
                {/* Cronômetro no Rodapé do Kanban */}
                <div className="flex items-center">
                  <TaskTimer
                    status={task.status}
                    timerStartedAt={task.timerStartedAt}
                    totalTimeSpentSeconds={task.totalTimeSpentSeconds}
                    variant="kanban"
                  />
                </div>

                <div className="flex items-center gap-1.5 transition-all">
                  {task.status === TaskStatus.INICIADA && (
                    <Tooltip content="Pausar Tarefa" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(task.id, TaskStatus.PAUSADA);
                        }}
                        className="text-amber-600 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-400 dark:hover:bg-amber-900/60 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <Pause size={14} className="fill-current" />
                      </button>
                    </Tooltip>
                  )}
                  {task.status === TaskStatus.PAUSADA && (
                    <Tooltip content="Retomar Tarefa" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(task.id, TaskStatus.INICIADA);
                        }}
                        className="text-blue-600 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/40 dark:text-blue-400 dark:hover:bg-blue-900/60 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <Play size={14} className="fill-current" />
                      </button>
                    </Tooltip>
                  )}
                  {task.status === TaskStatus.PENDENTE && (
                    <Tooltip content="Iniciar Tarefa" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(task.id, TaskStatus.INICIADA);
                        }}
                        className="text-blue-600 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/40 dark:text-blue-400 dark:hover:bg-blue-900/60 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <Play size={14} className="fill-current" />
                      </button>
                    </Tooltip>
                  )}
                  {(task.status === TaskStatus.INICIADA || task.status === TaskStatus.PAUSADA || (task.status !== TaskStatus.CONCLUIDA && task.status !== TaskStatus.PENDENTE)) && (
                    <Tooltip content="Concluir Tarefa" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onConclude(task.id);
                        }}
                        className="text-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <CheckCircle size={15} />
                      </button>
                    </Tooltip>
                  )}
                  {(task.status === TaskStatus.INICIADA || task.status === TaskStatus.PAUSADA) && (
                    <Tooltip content="Cancelar (Voltar para Pendente)" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(task.id, TaskStatus.PENDENTE);
                        }}
                        className="text-slate-500 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <XCircle size={15} />
                      </button>
                    </Tooltip>
                  )}
                  {task.status === TaskStatus.CONCLUIDA && (
                    <Tooltip content="Reabrir Tarefa" position="top">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStatusChange(task.id, TaskStatus.PENDENTE);
                        }}
                        className="text-slate-600 bg-slate-200/60 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-400 p-1.5 rounded-lg transition-all shadow-sm"
                      >
                        <RotateCcw size={14} />
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip content="Excluir" position="top">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(task);
                      }}
                      className="text-red-600 bg-red-100/60 hover:bg-red-200 dark:bg-red-900/40 dark:text-red-400 dark:hover:bg-red-900/60 p-1.5 rounded-lg transition-all shadow-sm"
                    >
                      <Trash2 size={13} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          );
        })}
        {localFilteredTasks.length === 0 && !isDragOver && (
          <div className="h-24 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-center text-slate-400 text-xs text-center p-4">
            {isFilterActive ? 'Nenhuma tarefa encontrada com os filtros aplicados.' : 'Arraste tarefas para cá'}
          </div>
        )}
        {isDragOver && (
          <div className="h-24 border-2 border-dashed border-indigo-400 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg flex items-center justify-center text-indigo-500 text-xs text-center p-4 animate-pulse">
            Solte aqui
          </div>
        )}
      </div>
    </div>
  );
};
// --- MAIN TASKS PAGE ---

const MAX_RENDER_TABLE = 150;
const MAX_RENDER_KANBAN = 100;

export const Tasks: React.FC<{ 
  userProfile: any; 
  onNavigateToClient?: (clientId: string) => void;
  initialTaskId?: string | null;
  onClearInitialTaskId?: () => void;
}> = ({ userProfile, onNavigateToClient, initialTaskId, onClearInitialTaskId }) => {
  const [viewState, setViewState] = useState<'list' | 'create' | 'edit'>('list');
  const [layoutMode, setLayoutMode] = useState<'list' | 'kanban'>(() => typeof window !== 'undefined' && window.innerWidth < 1024 ? 'kanban' : 'list');
  const [tableZoom, setTableZoom] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('taskaccount_table_zoom');
      if (saved) {
        const num = parseInt(saved, 10);
        if (!isNaN(num) && num >= 70 && num <= 130) return num;
      }
    } catch {}
    return 100;
  });

  const handleZoomIn = () => {
    setTableZoom(prev => {
      const next = Math.min(130, prev + 10);
      try { localStorage.setItem('taskaccount_table_zoom', next.toString()); } catch {}
      return next;
    });
  };

  const handleZoomOut = () => {
    setTableZoom(prev => {
      const next = Math.max(70, prev - 10);
      try { localStorage.setItem('taskaccount_table_zoom', next.toString()); } catch {}
      return next;
    });
  };

  const handleResetZoom = () => {
    setTableZoom(100);
    try { localStorage.setItem('taskaccount_table_zoom', '100'); } catch {}
  };
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [concludeModalOpen, setConcludeModalOpen] = useState(false);
  const [isConcludingTask, setIsConcludingTask] = useState(false);
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenModalTask, setReopenModalTask] = useState<Task | null>(null);
  const [reopenModalNewStatus, setReopenModalNewStatus] = useState<TaskStatus | null>(null);
  const [reopenModalDocsStatus, setReopenModalDocsStatus] = useState<any[]>([]);
  type ReopenStage = 'idle' | 'auditing' | 'removing_portal' | 'purging_storage' | 'updating_task' | 'completed' | 'error';
  const [reopenStage, setReopenStage] = useState<ReopenStage>('idle');
  const [reopenProgress, setReopenProgress] = useState<number>(0);
  const [reopenStatusMessage, setReopenStatusMessage] = useState<string>('');
  const [reopenErrorMessage, setReopenErrorMessage] = useState<string | null>(null);
  const [reopenSuccessData, setReopenSuccessData] = useState<{
    fileCount: number;
    files: string[];
    newStatus: TaskStatus;
    keptDocs: boolean;
  } | null>(null);
  const [reopenLinkedDocs, setReopenLinkedDocs] = useState<any[]>([]);
  const [isReopeningTask, setIsReopeningTask] = useState(false);
  const [selectedTaskForConclude, setSelectedTaskForConclude] = useState<string | null>(null);
  const [concludeFiles, setConcludeFiles] = useState<File[]>([]);
  const [concludeSendToClient, setConcludeSendToClient] = useState<boolean>(true);
  type ConcludeStage = 'idle' | 'validating' | 'compressing' | 'uploading' | 'registering' | 'verifying' | 'completed' | 'error';
  const [concludeStage, setConcludeStage] = useState<ConcludeStage>('idle');
  const [concludeProgress, setConcludeProgress] = useState<number>(0);
  const [concludeStatusMessage, setConcludeStatusMessage] = useState<string>('');
  const [concludeErrorMessage, setConcludeErrorMessage] = useState<string | null>(null);
  const [concludeSuccessData, setConcludeSuccessData] = useState<{
    clientName: string;
    fileCount: number;
    competence: string;
    files: string[];
    sentToPortal?: boolean;
  } | null>(null);
  const [showDeleteRecurrenceModal, setShowDeleteRecurrenceModal] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteModalDocsStatus, setDeleteModalDocsStatus] = useState<any[]>([]);
  const concludeFileInputRef = useRef<HTMLInputElement>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [isTaskDetailsDrawerOpen, setIsTaskDetailsDrawerOpen] = useState(false);
  const [selectedTaskForDetails, setSelectedTaskForDetails] = useState<Task | null>(null);
  const [isClientDetailsDrawerOpen, setIsClientDetailsDrawerOpen] = useState(false);
  const [selectedClientForDetails, setSelectedClientForDetails] = useState<Client | null>(null);
  const [isClientEditModalOpen, setIsClientEditModalOpen] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [isTaskInfoDrawerOpen, setIsTaskInfoDrawerOpen] = useState(false);
  const [selectedTaskForInfo, setSelectedTaskForInfo] = useState<Task | null>(null);
  const [tutorialsModalOpen, setTutorialsModalOpen] = useState(false);
  const [showMetrics, setShowMetrics] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [notification, setNotification] = useState<{ show: boolean; message: string; type: NotificationType }>({ show: false, message: '', type: 'info' });

  const showNotify = (message: string, type: NotificationType = 'info') => {
    setNotification({ show: true, message, type });
    setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 3000);
  };

  // Filter Values State
  const [filters, setFilters] = useState(() => {
    const defaultCompetence = getDefaultPreviousMonthCompetence();

    return {
      clientName: '',
      taskName: '',
      competence: defaultCompetence,
      competenceFrom: defaultCompetence,
      competenceTo: defaultCompetence,
      dueDate: '',
      dueDateFrom: '',
      dueDateTo: '',
      recurrence: '',
      taxRegime: '',
      selectedAnnex: '',
      exceededSublimit: false,
      notifiedExclusion: false,
      priority: '',
      sector: '',
      responsible: '',
      responsibleList: [] as string[],
      status: '',
      clientDocument: '',
      clientCity: '',
      clientState: '',
      noMovement: false,
      hasTag: false,
    };
  });

  const [rangeMode, setRangeMode] = useState(false);

  // Filter Visibility State
  const [visibleFilters, setVisibleFilters] = useState<Record<string, boolean>>({});

  const toggleFilterVisibility = (field: string) => {
    setVisibleFilters(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  };

  // Tasks filtradas para os cards (ignora filtro de status da tabela)
  const cardsTasks = tasks.filter((task) => {
    // Filtro de competência: respeita o modo ativo (aba selecionada)
    let competenceMatch = true;
    if (rangeMode) {
      const taskComp = task.competence; // formato YYYY-MM
      if (filters.competenceFrom && filters.competenceTo) {
        competenceMatch = taskComp >= filters.competenceFrom && taskComp <= filters.competenceTo;
      } else if (filters.competenceFrom) {
        competenceMatch = taskComp >= filters.competenceFrom;
      } else if (filters.competenceTo) {
        competenceMatch = taskComp <= filters.competenceTo;
      }
    } else if (filters.competence) {
      competenceMatch = task.competence.toLowerCase().includes(filters.competence.toLowerCase());
    }

    const recurrenceMatch = !filters.recurrence || (() => {
      const rec = (task.recurrence || '').trim().toLowerCase();
      if (filters.recurrence === 'unica') {
        return !rec || rec === 'unica' || rec === 'única';
      }
      return rec === filters.recurrence.toLowerCase();
    })();

    return (
      task.clientName.toLowerCase().includes(filters.clientName.toLowerCase()) &&
      (filters.clientDocument === '' || (task.clientDocument ?? '').toLowerCase().includes(filters.clientDocument.toLowerCase())) &&
      (filters.clientCity === '' || (task.clientCity ?? '').toLowerCase().includes(filters.clientCity.toLowerCase())) &&
      (filters.clientState === '' || task.clientState === filters.clientState) &&
      task.taskName.toLowerCase().includes(filters.taskName.toLowerCase()) &&
      (!filters.noMovement || task.noMovement === true) &&
      (!filters.hasTag || !!task.temporary_tag) &&
      competenceMatch &&
      recurrenceMatch &&
      (() => {
        if (rangeMode) {
          if (filters.dueDateFrom && filters.dueDateTo) {
            return task.dueDate >= filters.dueDateFrom && task.dueDate <= filters.dueDateTo;
          } else if (filters.dueDateFrom) {
            return task.dueDate >= filters.dueDateFrom;
          } else if (filters.dueDateTo) {
            return task.dueDate <= filters.dueDateTo;
          }
          return true;
        }
        return filters.dueDate === '' || task.dueDate === filters.dueDate;
      })() &&
      (filters.taxRegime === '' || task.taxRegime === filters.taxRegime) &&
      (filters.selectedAnnex === '' || (task.selectedAnnexes ?? []).includes(filters.selectedAnnex)) &&
      (!filters.exceededSublimit || task.exceededSublimit === true) &&
      (!filters.notifiedExclusion || task.notifiedExclusion === true) &&
      (filters.priority === '' || task.priority === filters.priority) &&
      (filters.sector === '' || task.sector === filters.sector) &&
      (filters.responsibleList.length > 0
        ? (task.responsibles && task.responsibles.length > 0
            ? task.responsibles.some(r => filters.responsibleList.includes(r))
            : filters.responsibleList.includes(task.responsible))
        : (task.responsibles && task.responsibles.length > 0
            ? task.responsibles.some(r => r.toLowerCase().includes(filters.responsible.toLowerCase()))
            : task.responsible.toLowerCase().includes(filters.responsible.toLowerCase())))
    );
  });

  // Derived filtered tasks
  const filteredTasks = cardsTasks.filter((task) => {
    return (filters.status === '' || task.status === filters.status);
  }).sort((a, b) => {
    const compCompare = (a.competence || '').localeCompare(b.competence || '');
    if (compCompare !== 0) return compCompare;
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });

  // Base de tarefas para o Kanban: independente dos filtros da Tabela (cada coluna controla seu próprio filtro, iniciando no mês anterior)
  const kanbanBaseTasks = tasks;

  const totalTasks = cardsTasks.length;
  const pendingCount = cardsTasks.filter(t => t.status === TaskStatus.PENDENTE).length;
  const inProgressCount = cardsTasks.filter(t => t.status === TaskStatus.INICIADA || t.status === TaskStatus.PAUSADA).length;
  const delayedCount = cardsTasks.filter(t => t.status === TaskStatus.ATRASADA).length;
  const completedCount = cardsTasks.filter(t => t.status === TaskStatus.CONCLUIDA).length;
  const getPercent = (count: number) => totalTasks > 0 ? ((count / totalTasks) * 100).toFixed(0) : '0';

  const handleFilterChange = (field: string, value: string) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    const defaultCompetence = getDefaultPreviousMonthCompetence();

    setFilters({
      clientName: '',
      taskName: '',
      competence: defaultCompetence,
      competenceFrom: defaultCompetence,
      competenceTo: defaultCompetence,
      dueDate: '',
      dueDateFrom: '',
      dueDateTo: '',
      recurrence: '',
      taxRegime: '',
      selectedAnnex: '',
      exceededSublimit: false,
      notifiedExclusion: false,
      priority: '',
      sector: '',
      responsible: '',
      responsibleList: [],
      status: '',
      clientDocument: '',
      clientCity: '',
      clientState: '',
      noMovement: false,
      hasTag: false,
    });
    setVisibleFilters({});
    setRangeMode(false);
  };

  const formatMonthDisplay = (val: string) => {
    if (!val) return '';
    const [year, month] = val.split('-');
    return `${month}/${year}`;
  };


  const getPrevMonthCompetence = (curr: string) => {
    if (!curr) return '';
    const [year, month] = curr.split('-').map(Number);
    const date = new Date(year, month - 2, 1);
    return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
  };

  const prevCompetence = getPrevMonthCompetence(filters.competence);
  const totalTasksPrevMonth = tasks.filter(t => t.competence === prevCompetence).length;
  
  const trendValue = totalTasksPrevMonth > 0 
    ? (((totalTasks - totalTasksPrevMonth) / totalTasksPrevMonth) * 100)
    : (totalTasks > 0 ? 100 : 0);
    
  const trendLabel = totalTasksPrevMonth === 0 && totalTasks > 0 
    ? "Novo este mês" 
    : `${trendValue >= 0 ? '+' : ''}${trendValue.toFixed(0)}% vs mês ant.`;

  const fetchTasks = async () => {
    try {
      setLoading(true);
      
      // Fetch members and sectors for accurate multi-sector mapping
      const [membersRes, sectorsRes] = await Promise.all([
        (supabase as any)
          .from('members')
          .select('first_name, last_name, sector_id, sector_ids, sectors(name)')
          .eq('org_id', userProfile.org_id),
        (supabase as any)
          .from('sectors')
          .select('id, name')
          .eq('org_id', userProfile.org_id)
      ]);

      const membersData = membersRes.data;
      const sectorsData = sectorsRes.data;
      if (membersRes.error) console.error('Error fetching members for sectors:', membersRes.error);
      if (sectorsRes.error) console.error('Error fetching sectors:', sectorsRes.error);
      
      let tasksQuery = supabase
        .from('tasks')
        .select(`
          *,
          clients(city, state, document, establishment_type, admin_partner_name, admin_partner_cpf, client_dfe_series(id, dfe_type, login_url, issuer, series, username, password), client_accesses(id, access_name, username, password, access_url, sector), client_legislations(id, description, status, access_url)),
          attachments:task_attachments(*),
          workflows:task_workflows(*)
        `);

      if (userProfile?.org_id && userProfile.org_id !== 'demo-org') {
        tasksQuery = tasksQuery.eq('org_id', userProfile.org_id);
      }

      // Otimização de Escala: se houver competência ativa, busca a competência + mês anterior (para trend) + não concluídas
      if (rangeMode && filters.competenceFrom && filters.competenceTo) {
        tasksQuery = tasksQuery
          .gte('competence', filters.competenceFrom)
          .lte('competence', filters.competenceTo);
      } else if (filters.competence) {
        const prevComp = getPrevMonthCompetence(filters.competence);
        tasksQuery = tasksQuery.or(`competence.eq.${filters.competence},competence.eq.${prevComp},status.neq.Concluída`);
      } else {
        // Fallback de segurança: limita a 1000 registros para evitar sobrecarga de memória
        tasksQuery = tasksQuery.limit(1000);
      }

      const { data, error } = await tasksQuery.order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        // Map DB fields to component Task type if names differ
        const mappedTasks: Task[] = data.map((t: any) => {
          // Find the responsible member
          const respStr = (t.responsible || '').trim().toLowerCase();
          const member = membersData?.find((m: any) => {
            const fullName = `${m.first_name || ''} ${m.last_name || ''}`.trim().toLowerCase();
            const firstName = (m.first_name || '').trim().toLowerCase();
            return fullName === respStr || (firstName && firstName === respStr);
          });

          let respSectors: string[] = [];

          if (member?.sector_ids && Array.isArray(member.sector_ids) && member.sector_ids.length > 0) {
            respSectors = member.sector_ids
              .map((sid: string) => sectorsData?.find((s: any) => s.id === sid)?.name)
              .filter((n: string | undefined): n is string => Boolean(n));
          }

          if (respSectors.length === 0) {
            if (member?.sectors?.name) {
              respSectors = [member.sectors.name];
            } else if (member?.sector) {
              respSectors = [member.sector];
            } else if (t.sector) {
              respSectors = [t.sector];
            }
          }

          respSectors = Array.from(new Set(respSectors));
          const currentSector = respSectors.join(', ') || t.sector;

          return {
            id: t.id,
            clientId: t.client_id,
            clientName: t.client_name,
            taskName: t.task_name,
            competence: t.competence,
            taxRegime: t.tax_regime,
            priority: t.priority as Priority,
            sector: currentSector,
            taskSector: t.sector,
            responsibleSectors: respSectors,
            responsible: t.responsible || (t.responsibles && t.responsibles.length > 0 ? t.responsibles[0] : ''),
            responsibles: (t.responsibles && t.responsibles.length > 0) ? t.responsibles : (t.responsible ? [t.responsible] : []),
            status: t.status as TaskStatus,
            dueDate: t.due_date,
            variableAdjustment: t.variable_adjustment,
            recurrence: t.recurrence,
            recurrenceMonths: t.recurrence_months,
            registrationRegime: t.registration_regime,
            observation: t.observation,
            noMovement: t.no_movement,
            exceededSublimit: t.exceeded_sublimit,
            factorR: t.factor_r,
            notifiedExclusion: t.notified_exclusion,
            selectedAnnexes: t.selected_annexes,
            clientCity: t.clients?.city,
            clientState: t.clients?.state,
            clientDocument: t.clients?.document,
            clientAdminPartnerName: t.clients?.admin_partner_name,
            clientAdminPartnerCpf: t.clients?.admin_partner_cpf,
            establishmentType: t.clients?.establishment_type,
            clientDfes: t.clients?.client_dfe_series || [],
            clientAccesses: t.clients?.client_accesses || [],
            clientLegislations: t.clients?.client_legislations || [],
            temporary_tag: t.temporary_tag,
            attachments: t.attachments?.map((a: any) => ({
              id: a.id,
              name: a.file_name,
              size: a.file_size,
              url: a.download_url,
              storage_path: a.storage_path
            })),
            workflows: t.workflows?.sort((a: any, b: any) => (a.order_index || 0) - (b.order_index || 0)) || [],
            createdAt: t.created_at,
            startedAt: t.started_at,
            completedAt: t.completed_at,
            totalTimeSpentSeconds: t.total_time_spent_seconds || 0,
            timerStartedAt: t.timer_started_at || null
          };
        });
        setTasks(mappedTasks);
      }
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchClients = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      let query = supabase
        .from('clients')
        .select('*, client_tax_regime_history(*)');

      if (userProfile?.org_id && userProfile.org_id !== 'demo-org') {
        query = query.eq('org_id', userProfile.org_id);
      }

      const { data, error } = await query;

      if (error) throw error;

      if (data) {
        const mappedClients: Client[] = data.map((c: any) => {
          const history = c.client_tax_regime_history || [];
          const currentRegime = history.find((r: any) => !r.end_date) || 
                                [...history].sort((a: any, b: any) => new Date(b.start_date || 0).getTime() - new Date(a.start_date || 0).getTime())[0];

          return {
            id: c.id,
            code: c.code,
            companyName: c.company_name,
            tradeName: c.trade_name,
            document: c.document,
            contactName: c.contact_name,
            phoneFixed: c.phone_fixed,
            phoneMobile: c.phone_mobile,
            email: c.email,
            status: c.status,
            segment: c.segment,
            person_type: c.person_type,
            constitution_date: c.constitution_date,
            entry_date: c.entry_date,
            exit_date: c.exit_date,
            admin_partner_name: c.admin_partner_name,
            admin_partner_cpf: c.admin_partner_cpf,
            admin_partner_birthdate: c.admin_partner_birthdate,
            establishment_type: c.establishment_type,
            zip_code: c.zip_code,
            street: c.street,
            street_number: c.street_number,
            complement: c.complement,
            neighborhood: c.neighborhood,
            city: c.city,
            state: c.state,
            updated_at: c.updated_at,
            tax_regime: currentRegime?.regime,
            annexes: currentRegime?.annexes || []
          };
        });
        setClients(mappedClients);
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
    }
  };

  useEffect(() => {
    fetchClients();
  }, [userProfile?.org_id]);

  useEffect(() => {
    fetchTasks();
  }, [userProfile?.org_id, filters.competence, filters.competenceFrom, filters.competenceTo]);

  // Deep-linking: abrir tarefa específica vinda de notificação ou link direto
  useEffect(() => {
    if (!initialTaskId) return;

    let isMounted = true;

    const openTargetTask = async () => {
      // 1. Tentar encontrar na lista já carregada
      const existing = tasks.find(t => t.id === initialTaskId);
      if (existing) {
        setSelectedTaskForDetails(existing);
        setIsTaskDetailsDrawerOpen(true);
        onClearInitialTaskId?.();
        return;
      }

      // 2. Se não estiver no filtro atual, buscar no Supabase
      try {
        const { data, error } = await supabase
          .from('tasks')
          .select(`
            *,
            clients(city, state, document, establishment_type, admin_partner_name, admin_partner_cpf, client_dfe_series(id, dfe_type, login_url, issuer, series, username, password), client_accesses(id, access_name, username, password, access_url, sector), client_legislations(id, description, status, access_url)),
            attachments:task_attachments(*),
            workflows:task_workflows(*)
          `)
          .eq('id', initialTaskId)
          .single();

        if (data && !error && isMounted) {
          const mappedTask: Task = {
            id: data.id,
            clientId: data.client_id,
            clientName: data.client_name,
            taskName: data.task_name,
            competence: data.competence,
            priority: data.priority as Priority,
            sector: data.sector,
            taskSector: data.sector,
            responsibleSectors: (data as any).responsible_sectors || [],
            responsible: data.responsible,
            responsibles: data.responsibles || (data.responsible ? [data.responsible] : []),
            status: data.status as TaskStatus,
            dueDate: data.due_date,
            variableAdjustment: data.variable_adjustment,
            recurrence: data.recurrence,
            recurrenceMonths: data.recurrence_months,
            observation: data.observation,
            taxRegime: data.tax_regime,
            registrationRegime: data.registration_regime,
            noMovement: data.no_movement,
            exceededSublimit: data.exceeded_sublimit,
            factorR: data.factor_r,
            notifiedExclusion: data.notified_exclusion,
            selectedAnnexes: data.selected_annexes,
            clientCity: data.clients?.city,
            clientState: data.clients?.state,
            clientDocument: data.clients?.document,
            clientAdminPartnerName: data.clients?.admin_partner_name,
            clientAdminPartnerCpf: data.clients?.admin_partner_cpf,
            establishmentType: data.clients?.establishment_type,
            clientDfes: data.clients?.client_dfe_series,
            clientAccesses: data.clients?.client_accesses,
            clientLegislations: data.clients?.client_legislations,
            attachments: (data.attachments as any[])?.map((a: any) => ({
              id: a.id,
              name: a.file_name || a.name,
              size: a.file_size || a.size || 0,
              url: a.download_url || a.url,
              storage_path: a.storage_path
            })),
            temporary_tag: data.temporary_tag,
            workflows: data.workflows || [],
            createdAt: data.created_at,
            startedAt: data.started_at,
            completedAt: data.completed_at,
            totalTimeSpentSeconds: (data as any).total_time_spent_seconds,
            timerStartedAt: (data as any).timer_started_at
          };
          setSelectedTaskForDetails(mappedTask);
          setIsTaskDetailsDrawerOpen(true);
        }
      } catch (err) {
        console.error('Erro ao abrir tarefa por initialTaskId:', err);
      } finally {
        if (isMounted) {
          onClearInitialTaskId?.();
        }
      }
    };

    openTargetTask();

    return () => {
      isMounted = false;
    };
  }, [initialTaskId, tasks]);

  // CRUD Handlers
  const handleUpdateTaskTag = async (taskId: string, tag: string | null) => {
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ temporary_tag: tag } as any)
        .eq('id', taskId);
      if (error) throw error;
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, temporary_tag: tag || undefined } : t));
    } catch (err) {
      console.error(err);
      // fallback if showNotify is not yet initialized in scope
    }
  };

  const handleToggleWorkflow = async (taskId: string, workflowId: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    
    // 1. Atualização Otimista - Imediata para o usuário
    const updateLocalState = (status: boolean) => {
      setTasks(prev => prev.map(task => {
        if (task.id === taskId) {
          return {
            ...task,
            workflows: task.workflows?.map(wf => 
              wf.id === workflowId ? { ...wf, is_completed: status } : wf
            )
          };
        }
        return task;
      }));
      
      if (selectedTaskForDetails?.id === taskId) {
        setSelectedTaskForDetails(prev => {
          if (!prev) return null;
          return {
            ...prev,
            workflows: prev.workflows?.map(wf => 
              wf.id === workflowId ? { ...wf, is_completed: status } : wf
            )
          };
        });
      }
    };

    updateLocalState(newStatus);

    // 2. Persistência no Supabase
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await (supabase as any)
        .from('task_workflows')
        .update({ 
          is_completed: newStatus,
          completed_by: newStatus ? user?.id : null,
          completed_at: newStatus ? new Date().toISOString() : null
        })
        .eq('id', workflowId);

      if (error) throw error;
      
    } catch (error) {
      console.error('Erro ao atualizar workflow:', error);
      // Reverter estado local em caso de erro real
      updateLocalState(currentStatus);
    }
  };

  const handleEdit = (task: Task) => {
    if (task.status === TaskStatus.CONCLUIDA) {
      showNotify('Tarefas concluídas não podem ser editadas.', 'warning');
      return;
    }
    setSelectedTask(task);
    setViewState('edit');
  };

  const handleCreate = () => {
    setSelectedTask(null);
    setViewState('create');
  };

  // Status Handlers
  const handleStatusChange = async (id: string, newStatus: TaskStatus) => {
    try {
      // Find current status to check for reopen confirmation
      const currentTask = tasks.find(t => t.id === id);
      
      // Se a ação for concluir a tarefa, abre o modal de conclusão com anexo de documentos e validação de entrega
      if (newStatus === TaskStatus.CONCLUIDA && currentTask) {
        openConcludeModal(id);
        return;
      }
      
      // Validação de workflow obrigatório
      if (newStatus === TaskStatus.CONCLUIDA && currentTask) {
        const hasUncompletedMandatory = currentTask.workflows?.some(wf => wf.is_mandatory && !wf.is_completed);
        if (hasUncompletedMandatory) {
          showNotify('Não é possível concluir a tarefa. Existem workflows obrigatórios pendentes.', 'error');
          return;
        }
      }

      if (currentTask?.status === TaskStatus.CONCLUIDA && newStatus !== TaskStatus.CONCLUIDA) {
        let docsFromDb: any[] = [];
        try {
          const { data } = await supabase
            .from('client_documents' as any)
            .select('*')
            .eq('task_id', currentTask.id);
          if (data && data.length > 0) {
            docsFromDb = data;
          }
        } catch (e) {
          console.error('Erro ao buscar documentos vinculados para reabertura: ', e);
        }

        // Apenas abre o modal de gestão de documentos se houver documentos publicados no Portal do Cliente (client_documents)
        const hasPortalDocs = docsFromDb.length > 0;

        if (hasPortalDocs) {
          setReopenLinkedDocs(docsFromDb);
          setReopenModalDocsStatus(docsFromDb.map(d => ({ name: d.name, status: d.status, id: d.id })));
          setReopenModalTask(currentTask);
          setReopenModalNewStatus(newStatus);
          setReopenStage('idle');
          setReopenProgress(0);
          setReopenStatusMessage('');
          setReopenErrorMessage(null);
          setReopenSuccessData(null);
          setIsReopeningTask(false);
          setReopenModalOpen(true);
          return;
        }

        // Se possui apenas anexos de uso interno (ou nenhum documento), reabre diretamente preservando os anexos na tarefa
        await executeTaskStatusUpdate(id, newStatus);
        if (currentTask.attachments && currentTask.attachments.length > 0) {
          showNotify(`Tarefa reaberta com sucesso. Os recibos internos foram preservados na tarefa.`, 'success');
        } else {
          showNotify(`Tarefa reaberta com sucesso para o status "${newStatus}".`, 'success');
        }
        return;
      }

      await executeTaskStatusUpdate(id, newStatus);
    } catch (error) {
      console.error('Error updating status:', error);
      alert('Erro ao atualizar status da tarefa');
    }
  };

  const executeTaskStatusUpdate = async (id: string, newStatus: TaskStatus) => {
    const currentTask = tasks.find(t => t.id === id);
    const oldStatus = currentTask ? currentTask.status : null;
    const oldTimeSpent = currentTask?.totalTimeSpentSeconds || 0;
    const oldTimerStartedAt = currentTask?.timerStartedAt;
    const isReopening = currentTask?.status === TaskStatus.CONCLUIDA && newStatus !== TaskStatus.CONCLUIDA;

    let updatedTimeSpent = oldTimeSpent;
    let updatedTimerStartedAt = oldTimerStartedAt;

    if (newStatus === TaskStatus.INICIADA) {
      updatedTimerStartedAt = new Date().toISOString();
    } else if (currentTask?.status === TaskStatus.INICIADA) {
      if (oldTimerStartedAt) {
        const delta = Math.max(0, Math.floor((Date.now() - new Date(oldTimerStartedAt).getTime()) / 1000));
        updatedTimeSpent = oldTimeSpent + delta;
      }
      updatedTimerStartedAt = null;
    }

    // Atualização otimista: imediata no estado local do React
    setTasks(prev => prev.map(t => t.id === id ? { 
      ...t, 
      status: newStatus,
      completed_at: isReopening ? null : t.completedAt,
      completedAt: isReopening ? undefined : t.completedAt,
      totalTimeSpentSeconds: updatedTimeSpent,
      timerStartedAt: updatedTimerStartedAt
    } : t));
    
    if (selectedTaskForDetails?.id === id) {
      setSelectedTaskForDetails(prev => prev ? { 
        ...prev, 
        status: newStatus,
        completed_at: isReopening ? null : prev.completedAt,
        completedAt: isReopening ? undefined : prev.completedAt,
        totalTimeSpentSeconds: updatedTimeSpent,
        timerStartedAt: updatedTimerStartedAt
      } : null);
    }

    try {
      const updatePayload: any = {
        status: newStatus,
        total_time_spent_seconds: updatedTimeSpent,
        timer_started_at: updatedTimerStartedAt
      };

      if (isReopening) {
        updatePayload.completed_at = null;
      }

      const { data, error } = await (supabase
        .from('tasks') as any)
        .update(updatePayload)
        .eq('id', id)
        .select('total_time_spent_seconds, timer_started_at, started_at, completed_at')
        .single();

      if (error) throw error;

      if (data) {
        setTasks(prev => prev.map(t => t.id === id ? {
          ...t,
          completed_at: isReopening ? null : (data.completed_at ?? t.completedAt),
          completedAt: isReopening ? undefined : (data.completed_at ?? t.completedAt),
          totalTimeSpentSeconds: data.total_time_spent_seconds ?? updatedTimeSpent,
          timerStartedAt: data.timer_started_at ?? updatedTimerStartedAt
        } : t));

        if (selectedTaskForDetails?.id === id) {
          setSelectedTaskForDetails(prev => prev ? {
            ...prev,
            completed_at: isReopening ? null : (data.completed_at ?? prev.completedAt),
            completedAt: isReopening ? undefined : (data.completed_at ?? prev.completedAt),
            totalTimeSpentSeconds: data.total_time_spent_seconds ?? updatedTimeSpent,
            timerStartedAt: data.timer_started_at ?? updatedTimerStartedAt
          } : null);
        }
      }
    } catch (error) {
      console.error('Error in executeTaskStatusUpdate:', error);
      // Reverte se a chamada ao Supabase falhar
      if (currentTask) {
        setTasks(prev => prev.map(t => t.id === id ? currentTask : t));
        if (selectedTaskForDetails?.id === id) {
          setSelectedTaskForDetails(currentTask);
        }
      }
      showNotify('Erro ao atualizar status no servidor. Operação revertida.', 'error');
    }
  };

  const handleReopenTask = async (deleteAttachments: boolean) => {
    if (!reopenModalTask || !reopenModalNewStatus) return;
    
    setIsReopeningTask(true);
    setReopenErrorMessage(null);

    // CASO 1: Reabrir e Manter os Documentos no Portal
    if (!deleteAttachments) {
      try {
        setReopenStage('updating_task');
        setReopenProgress(50);
        setReopenStatusMessage('Reabrindo tarefa e preservando documentos no Portal...');

        const updatePayload: any = { 
          status: reopenModalNewStatus,
          completed_at: null 
        };

        if (reopenModalNewStatus === TaskStatus.INICIADA) {
          updatePayload.timer_started_at = new Date().toISOString();
        }

        const { error } = await (supabase.from('tasks') as any)
          .update(updatePayload)
          .eq('id', reopenModalTask.id);
          
        if (error) throw error;

        // Atualiza a listagem local preservando anexos
        setTasks(prev => prev.map(t => {
          if (t.id === reopenModalTask.id) {
            return { 
              ...t, 
              status: reopenModalNewStatus,
              completed_at: null,
              timerStartedAt: reopenModalNewStatus === TaskStatus.INICIADA ? updatePayload.timer_started_at : t.timerStartedAt
            };
          }
          return t;
        }));

        setReopenProgress(100);
        setReopenStage('completed');
        setReopenSuccessData({
          fileCount: reopenLinkedDocs.length || reopenModalTask.attachments?.length || 0,
          files: (reopenLinkedDocs.length > 0 ? reopenLinkedDocs.map(d => d.name) : reopenModalTask.attachments?.map(a => a.name)) || [],
          newStatus: reopenModalNewStatus,
          keptDocs: true
        });

        showNotify('Tarefa reaberta com sucesso. Os documentos foram mantidos no Portal do Cliente.', 'success');
      } catch (error: any) {
        console.error('Erro ao reabrir tarefa mantendo documentos:', error);
        setReopenStage('error');
        setReopenErrorMessage(error.message || 'Erro ao reabrir a tarefa.');
      } finally {
        setIsReopeningTask(false);
      }
      return;
    }

    // CASO 2: Reabrir e Excluir os Documentos do Portal com Auditoria
    try {
      setReopenStage('auditing');
      setReopenProgress(10);
      setReopenStatusMessage('Iniciando auditoria de exclusão e conformidade...');

      const clientObj = clients.find(c => c.id === reopenModalTask.clientId);
      const clientName = reopenModalTask.clientName || clientObj?.companyName || clientObj?.tradeName || 'Cliente';
      const orgId = userProfile?.org_id || (reopenModalTask as any).org_id || (clientObj as any)?.org_id;

      // Consolida lista completa de documentos vinculados (banco + anexos locais)
      const docsToProcess: Array<{
        id?: string;
        name: string;
        status?: string;
        storage_path?: string;
        competence_month?: string;
        due_date?: string;
        type?: string;
        attachment_id?: string;
      }> = [];

      for (const doc of reopenLinkedDocs) {
        docsToProcess.push({
          id: doc.id,
          name: doc.name,
          status: doc.status,
          storage_path: doc.storage_path,
          competence_month: doc.competence_month,
          due_date: doc.due_date,
          type: doc.type,
        });
      }

      if (reopenModalTask.attachments && reopenModalTask.attachments.length > 0) {
        for (const att of reopenModalTask.attachments) {
          const existing = docsToProcess.find(d => d.name === att.name || (att.id && d.id === att.id));
          if (!existing) {
            docsToProcess.push({
              id: att.id,
              name: att.name,
              storage_path: att.storage_path,
              attachment_id: att.id
            });
          } else if (att.id) {
            existing.attachment_id = att.id;
            if (!existing.storage_path && att.storage_path) {
              existing.storage_path = att.storage_path;
            }
          }
        }
      }

      // 1. Etapa de Auditoria (15% a 35%)
      setReopenProgress(20);
      setReopenStatusMessage('Registrando na trilha imutável de exclusão (LGPD/Auditoria)...');

      for (let i = 0; i < docsToProcess.length; i++) {
        const item = docsToProcess[i];
        
        // Buscar metadados do documento em client_documents se id não estiver presente
        let existingDoc: any = null;
        if (item.id) {
          const { data } = await (supabase.from('client_documents' as any) as any)
            .select('*')
            .eq('id', item.id)
            .maybeSingle();
          existingDoc = data;
        }
        if (!existingDoc) {
          const { data } = await (supabase.from('client_documents' as any) as any)
            .select('*')
            .eq('task_id', reopenModalTask.id)
            .eq('name', item.name)
            .maybeSingle();
          existingDoc = data;
        }

        const effectiveDocId = item.id || existingDoc?.id;
        let wasRead = (existingDoc?.status === 'Lido') || (item.status === 'Lido');
        let firstReadAt: string | null = null;

        if (effectiveDocId) {
          const { data: readLog } = await (supabase.from('client_document_logs' as any) as any)
            .select('read_at')
            .eq('document_id', effectiveDocId)
            .order('read_at', { ascending: true })
            .limit(1)
            .maybeSingle();

          if (readLog?.read_at) {
            wasRead = true;
            firstReadAt = readLog.read_at;
          }
        }

        if (orgId) {
          const { error: auditErr } = await (supabase.from('client_document_deletion_logs' as any) as any).insert({
            org_id: orgId,
            client_id: reopenModalTask.clientId,
            client_name: clientName,
            document_id: effectiveDocId || null,
            document_name: item.name,
            competence_month: existingDoc?.competence_month || item.competence_month || reopenModalTask.competence || null,
            due_date: existingDoc?.due_date || item.due_date || reopenModalTask.dueDate || null,
            document_type: existingDoc?.type || item.type || null,
            was_read_by_client: wasRead,
            first_read_at: firstReadAt,
            deletion_source: 'reopen_task',
            task_id: reopenModalTask.id,
            task_title: reopenModalTask.taskName || 'Tarefa',
            deleted_by_user_id: userProfile?.id || null,
            deleted_by_name: userProfile?.full_name || 'Operador',
            deleted_by_role: userProfile?.role || 'operator',
            reason: `Documento excluído na reabertura da tarefa para status "${reopenModalNewStatus}"`
          });

          if (auditErr) {
            console.error('Erro ao registrar auditoria de exclusão na reabertura:', auditErr);
          }
        }
      }

      // 2. Etapa de Remoção do Portal do Cliente (40% a 65%)
      setReopenStage('removing_portal');
      setReopenProgress(50);
      setReopenStatusMessage('Removendo registros e logs de leitura do Portal do Cliente...');

      for (const item of docsToProcess) {
        if (item.id) {
          // Prevenção de Foreign Key Constraint: deleta logs de visualização primeiro
          await (supabase.from('client_document_logs' as any) as any)
            .delete()
            .eq('document_id', item.id);

          await (supabase.from('client_documents' as any) as any)
            .delete()
            .eq('id', item.id);
        }

        await (supabase.from('client_documents' as any) as any)
          .delete()
          .eq('task_id', reopenModalTask.id)
          .eq('name', item.name);
      }

      // 3. Etapa de Expurgo do Storage e Anexos da Tarefa (70% a 85%)
      setReopenStage('purging_storage');
      setReopenProgress(75);
      setReopenStatusMessage('Excluindo arquivos físicos do armazenamento...');

      const storagePathsToRemove: string[] = [];
      for (const item of docsToProcess) {
        if (item.storage_path) {
          storagePathsToRemove.push(item.storage_path);
        }
      }

      if (storagePathsToRemove.length > 0) {
        try {
          await supabase.storage.from('client-documents').remove(storagePathsToRemove);
        } catch (storageErr) {
          console.warn('Aviso ao expurgar arquivos do storage:', storageErr);
        }
      }

      // Limpar registros de task_attachments vinculados à tarefa
      try {
        await supabase.from('task_attachments' as any)
          .delete()
          .eq('task_id', reopenModalTask.id);
      } catch (attErr) {
        console.warn('Aviso ao limpar task_attachments:', attErr);
      }

      // 4. Etapa de Atualização da Tarefa (90% a 100%)
      setReopenStage('updating_task');
      setReopenProgress(90);
      setReopenStatusMessage('Redefinindo status e restaurando a tarefa...');

      const updatePayload: any = { 
        status: reopenModalNewStatus,
        completed_at: null 
      };

      if (reopenModalNewStatus === TaskStatus.INICIADA) {
        updatePayload.timer_started_at = new Date().toISOString();
      }

      const { error: taskErr } = await (supabase.from('tasks') as any)
        .update(updatePayload)
        .eq('id', reopenModalTask.id);
        
      if (taskErr) throw taskErr;

      // Atualiza a listagem local removendo os anexos e limpando completed_at
      setTasks(prev => prev.map(t => {
        if (t.id === reopenModalTask.id) {
          return { 
            ...t, 
            status: reopenModalNewStatus,
            completed_at: null,
            timerStartedAt: reopenModalNewStatus === TaskStatus.INICIADA ? updatePayload.timer_started_at : t.timerStartedAt,
            attachments: []
          };
        }
        return t;
      }));

      setReopenProgress(100);
      setReopenStage('completed');
      setReopenSuccessData({
        fileCount: docsToProcess.length,
        files: docsToProcess.map(d => d.name),
        newStatus: reopenModalNewStatus,
        keptDocs: false
      });

      showNotify('Tarefa reaberta com sucesso e documentos excluídos com registro de auditoria.', 'success');
    } catch (error: any) {
      console.error('Erro ao reabrir tarefa e excluir documentos:', error);
      setReopenStage('error');
      setReopenErrorMessage(error.message || 'Erro inesperado durante a reabertura da tarefa e exclusão dos documentos.');
    } finally {
      setIsReopeningTask(false);
    }
  };

  const handleDeleteTask = async (task: Task) => {
    setTaskToDelete(task);
    
    // Check for documents
    let hasDocs = false;
    if (task.attachments && task.attachments.length > 0) {
      try {
        const { data } = await supabase.from('client_documents' as any).select('name, status').eq('task_id', task.id);
        if (data && data.length > 0) {
          setDeleteModalDocsStatus(data);
          hasDocs = true;
        } else {
          setDeleteModalDocsStatus([]);
        }
      } catch (e) {
        console.error('Erro ao buscar status dos documentos para exclusão: ', e);
      }
    } else {
      setDeleteModalDocsStatus([]);
    }

    const isRecurring = task.recurrence && !['unico', 'nao_recorre', 'none'].includes(task.recurrence);
    let hasFutureTasks = false;

    if (isRecurring && task.clientId) {
      try {
        const { count, error } = await supabase
          .from('tasks')
          .select('*', { count: 'exact', head: true })
          .eq('client_id', task.clientId)
          .eq('task_name', task.taskName)
          .gt('competence', task.competence);
          
        if (!error && count && count > 0) {
          hasFutureTasks = true;
        }
      } catch (e) {
        console.error('Erro ao verificar tarefas futuras na exclusão:', e);
      }
    }

    if (isRecurring && hasFutureTasks && !hasDocs) {
      setShowDeleteRecurrenceModal(true);
    } else {
      setDeleteModalOpen(true);
    }
  };

  const executeDeleteWithChoice = async (deleteDocs: boolean) => {
    if (!taskToDelete) return;
    setLoading(true);

    try {
      if (!deleteDocs) {
        // Unlink so CASCADE doesn't blow them away
        await supabase.from('client_documents' as any).update({ task_id: null }).eq('task_id', taskToDelete.id);
      } else {
        // Physical deletion from storage
        const { data: clientDocs } = await supabase.from('client_documents' as any).select('storage_path').eq('task_id', taskToDelete.id);
        if (clientDocs && clientDocs.length > 0) {
           const paths = (clientDocs as any[]).map(d => d.storage_path).filter(Boolean);
           if (paths.length > 0) await supabase.storage.from('client-documents').remove(paths);
        }
        
        const { data: taskAtts } = await supabase.from('task_attachments' as any).select('storage_path').eq('task_id', taskToDelete.id);
        if (taskAtts && taskAtts.length > 0) {
           const paths = (taskAtts as any[]).map(d => d.storage_path).filter(Boolean);
           if (paths.length > 0) await supabase.storage.from('task-attachments').remove(paths);
        }
      }

      await executeDelete(taskToDelete.id);
    } catch (error: any) {
       console.error('Erro ao processar a exclusão: ', error);
    } finally {
      setDeleteModalOpen(false);
      setTaskToDelete(null);
      setLoading(false);
    }
  };

  const executeDelete = async (id: string) => {
    try {
      const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id);

      if (error) throw error;
      setTasks(prev => prev.filter(t => t.id !== id));
    } catch (error: any) {
      console.error('Error deleting task:', error);
      alert('Erro ao excluir tarefa: ' + (error.message || 'Erro desconhecido'));
    }
  };

  const handleConfirmDelete = async (type: 'current' | 'future') => {
    if (!taskToDelete) return;

    try {
      setLoading(true);

      if (type === 'current') {
        await executeDelete(taskToDelete.id);
      } else {
        // Delete current
        const { error: currentError } = await supabase
          .from('tasks')
          .delete()
          .eq('id', taskToDelete.id);

        if (currentError) throw currentError;

        // Delete future
        const resolvedOrgId = userProfile?.org_id || (await supabase.auth.getUser()).data.user?.id;
        const { error: futureError } = await (supabase
          .from('tasks') as any)
          .delete()
          .eq('client_id', taskToDelete.clientId)
          .eq('task_name', taskToDelete.taskName)
          .eq('org_id', resolvedOrgId)
          .gt('competence', taskToDelete.competence);

        if (futureError) throw futureError;

        // Encerrar a série recorrente para impedir que o pg_cron recrie tarefas excluídas
        if (taskToDelete.clientId && taskToDelete.taskName) {
          const { error: seriesError } = await (supabase as any).rpc('deactivate_recurring_task_series', {
            p_client_id: taskToDelete.clientId,
            p_task_name: taskToDelete.taskName
          });
          if (seriesError) throw seriesError;
        }

        // Refresh list
        await fetchTasks();
      }

      setShowDeleteRecurrenceModal(false);
      setTaskToDelete(null);
    } catch (error: any) {
      console.error('Error in batch delete:', error);
      alert('Erro ao excluir tarefas em lote: ' + (error.message || 'Erro desconhecido'));
    } finally {
      setLoading(false);
    }
  };

  const openConcludeModal = (id: string) => {
    setSelectedTaskForConclude(id);
    setConcludeFiles([]);
    setConcludeSendToClient(true);
    setConcludeStage('idle');
    setConcludeProgress(0);
    setConcludeStatusMessage('');
    setConcludeErrorMessage(null);
    setConcludeSuccessData(null);
    setIsConcludingTask(false);
    setConcludeModalOpen(true);
  };

  const handleConcludeTask = async () => {
    if (!selectedTaskForConclude) return;

    try {
      setIsConcludingTask(true);
      setConcludeErrorMessage(null);
      setConcludeStage('validating');
      setConcludeProgress(8);
      setConcludeStatusMessage('Verificando pré-requisitos da tarefa e do cliente...');

      const taskToConclude = tasks.find(t => t.id === selectedTaskForConclude);
      if (!taskToConclude) throw new Error('Tarefa não encontrada.');

      // Validação de workflow obrigatório
      const pendingMandatory = taskToConclude.workflows?.filter(wf => wf.is_mandatory && !wf.is_completed) || [];
      if (pendingMandatory.length > 0) {
        showNotify('Não é possível concluir a tarefa. Existem workflows obrigatórios pendentes.', 'error');
        setIsConcludingTask(false);
        setConcludeStage('idle');
        return;
      }

      // Se não houver arquivos anexados, conclui diretamente de forma limpa e atômica
      if (concludeFiles.length === 0) {
        setConcludeProgress(50);
        setConcludeStatusMessage('Concluindo tarefa...');

        // Parar timer se estava em execução e calcular tempo gasto
        const oldTimeSpent = taskToConclude.totalTimeSpentSeconds || 0;
        let updatedTimeSpent = oldTimeSpent;
        if (taskToConclude.status === TaskStatus.INICIADA && taskToConclude.timerStartedAt) {
          const delta = Math.max(0, Math.floor((Date.now() - new Date(taskToConclude.timerStartedAt).getTime()) / 1000));
          updatedTimeSpent = oldTimeSpent + delta;
        }

        const nowIso = new Date().toISOString();
        const { error: statusError } = await (supabase
          .from('tasks') as any)
          .update({
            status: TaskStatus.CONCLUIDA,
            completed_at: nowIso,
            total_time_spent_seconds: updatedTimeSpent,
            timer_started_at: null
          })
          .eq('id', selectedTaskForConclude);

        if (statusError) throw statusError;

        setConcludeProgress(100);
        setConcludeStage('completed');
        setConcludeStatusMessage('Tarefa concluída com sucesso!');
        setConcludeSuccessData({
          clientName: taskToConclude.clientName,
          fileCount: 0,
          competence: taskToConclude.competence,
          files: []
        });

        await fetchTasks();
        showNotify('Tarefa concluída com sucesso!', 'success');
        return;
      }

      // --- PROCESSAMENTO COM ARQUIVOS ANEXADOS ---
      // 1. Validação do ID do Cliente (Obrigatório apenas quando for enviar para a Área do Cliente)
      let validClientId = taskToConclude.clientId;
      if (!validClientId && taskToConclude.clientName) {
        // Busca na lista local de clientes
        const matchedLocal = clients.find(c =>
          c.companyName?.trim().toLowerCase() === taskToConclude.clientName?.trim().toLowerCase() ||
          c.tradeName?.trim().toLowerCase() === taskToConclude.clientName?.trim().toLowerCase()
        );
        if (matchedLocal?.id) {
          validClientId = matchedLocal.id;
        } else {
          // Busca de contingência direta no banco de dados
          const { data: dbClient } = await (supabase
            .from('clients')
            .select('id')
            .eq('org_id', userProfile?.org_id)
            .or(`company_name.ilike.%${taskToConclude.clientName}%,trade_name.ilike.%${taskToConclude.clientName}%`)
            .limit(1) as any)
            .maybeSingle();
          if (dbClient?.id) {
            validClientId = dbClient.id;
          }
        }
      }

      if (concludeSendToClient && !validClientId) {
        throw new Error(`Esta tarefa está associada a "${taskToConclude.clientName || 'Cliente sem nome'}", mas não possui um cadastro ativo com ID válido. Para enviar ao Portal, vincule a tarefa a um cliente cadastrado ou desmarque a opção de envio ao cliente.`);
      }

      // 2. Resolução resiliente de Setor
      let targetSectorId: string | null = null;
      try {
        const { data: dbTask } = await (supabase
          .from('tasks')
          .select('sector')
          .eq('id', selectedTaskForConclude) as any)
          .maybeSingle();

        const rawSectorName = (dbTask?.sector || taskToConclude.taskSector || taskToConclude.sector || '').trim();

        if (rawSectorName && userProfile?.org_id) {
          const { data: matchedSector } = await (supabase
            .from('sectors')
            .select('id')
            .eq('org_id', userProfile.org_id)
            .ilike('name', rawSectorName) as any)
            .maybeSingle();

          if (matchedSector?.id) {
            targetSectorId = matchedSector.id;
          } else {
            const candidateNames = rawSectorName.split(',').map((s: string) => s.trim()).filter(Boolean);
            if (candidateNames.length > 0) {
              const { data: matchedCandidates } = await (supabase
                .from('sectors')
                .select('id, name')
                .eq('org_id', userProfile.org_id)
                .in('name', candidateNames) as any);

              if (matchedCandidates && matchedCandidates.length > 0) {
                targetSectorId = matchedCandidates[0].id;
              }
            }
          }
        }

        // Fallback: se nenhum setor foi identificado, herda o primeiro setor da organização para não deixar null
        if (!targetSectorId && userProfile?.org_id) {
          const { data: fallbackSector } = await (supabase
            .from('sectors')
            .select('id')
            .eq('org_id', userProfile.org_id)
            .order('name', { ascending: true })
            .limit(1) as any)
            .maybeSingle();
          if (fallbackSector?.id) {
            targetSectorId = fallbackSector.id;
          }
        }
      } catch (sectorErr) {
        console.warn('Aviso: falha na resolução do setor:', sectorErr);
      }

      // 3. Formatação da competência para formato MM/YYYY
      let competenceMonth = (taskToConclude.competence || '').trim();
      if (competenceMonth.includes('-')) {
        const compParts = competenceMonth.split('-');
        if (compParts.length === 2) {
          competenceMonth = `${compParts[1]}/${compParts[0]}`;
        }
      }

      const totalFiles = concludeFiles.length;
      const uploadedDocIds: string[] = [];
      const uploadedFileNames: string[] = [];

      // 4. Processamento individual de cada arquivo
      for (let i = 0; i < totalFiles; i++) {
        const rawFile = concludeFiles[i];
        const fileFraction = i / totalFiles;

        // Etapa: Compressão / Otimização
        setConcludeStage('compressing');
        setConcludeProgress(Math.round(15 + fileFraction * 70));
        setConcludeStatusMessage(`Otimizando "${rawFile.name}" (${i + 1}/${totalFiles})...`);
        const file = await compressFileIfNeeded(rawFile);

        // Etapa: Upload no Storage
        setConcludeStage('uploading');
        setConcludeProgress(Math.round(35 + fileFraction * 70));
        setConcludeStatusMessage(`Enviando "${file.name}" para o servidor seguro (${i + 1}/${totalFiles})...`);

        const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_').replace(/\.+/g, '.');
        const storagePath = `tasks/${selectedTaskForConclude}/conclude/${Date.now()}_${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from('client-documents')
          .upload(storagePath, file, {
            contentType: file.type || 'application/octet-stream',
            upsert: false
          });

        if (uploadError) {
          throw new Error(`Falha no upload do arquivo "${file.name}": ${uploadError.message}`);
        }

        // Registro em task_attachments
        const { error: attachError } = await (supabase
          .from('task_attachments' as any) as any)
          .insert({
            task_id: selectedTaskForConclude,
            file_name: file.name,
            file_size: file.size,
            storage_path: storagePath,
            is_conclude_attachment: true
          });
        if (attachError) {
          console.warn('Aviso ao registrar em task_attachments:', attachError);
        }

        // Etapa: Publicação na Área do Cliente (client_documents) ou Arquivamento Interno
        if (concludeSendToClient) {
          setConcludeStage('registering');
          setConcludeProgress(Math.round(55 + fileFraction * 70));
          setConcludeStatusMessage(`Registrando "${file.name}" no Portal do Cliente (${i + 1}/${totalFiles})...`);

          const { data: createdDoc, error: insertDocError } = await (supabase
            .from('client_documents' as any) as any)
            .insert({
              org_id: userProfile?.org_id,
              client_id: validClientId,
              task_id: taskToConclude.id,
              name: file.name,
              storage_path: storagePath,
              sector_id: targetSectorId,
              competence_month: competenceMonth,
              due_date: taskToConclude.dueDate || null,
              type: taskToConclude.taskName,
              status: 'Pendente',
              uploaded_by_role: userProfile?.role || 'operacional'
            })
            .select('id, name, client_id')
            .single();

          if (insertDocError || !createdDoc?.id) {
            throw new Error(`Falha ao registrar "${file.name}" na Área do Cliente: ${insertDocError?.message || 'Erro ao persistir no banco de dados'}`);
          }

          // Etapa: Validação Ativa de Entrega (Check de Confirmação no Banco)
          setConcludeStage('verifying');
          setConcludeProgress(Math.round(75 + fileFraction * 70));
          setConcludeStatusMessage(`Auditando e validando entrega de "${file.name}" no Portal...`);

          const { data: verifyDoc, error: verifyError } = await (supabase
            .from('client_documents' as any) as any)
            .select('id, client_id, status')
            .eq('id', createdDoc.id)
            .maybeSingle();

          if (verifyError || !verifyDoc || verifyDoc.client_id !== validClientId) {
            throw new Error(`Validação de entrega falhou: o documento "${file.name}" não foi confirmado na Área do Cliente.`);
          }

          uploadedDocIds.push(createdDoc.id);
        } else {
          // Apenas uso interno: avança o pipeline sem registrar no Portal do Cliente
          setConcludeStage('registering');
          setConcludeProgress(Math.round(65 + fileFraction * 70));
          setConcludeStatusMessage(`Arquivando "${file.name}" internamente na tarefa (${i + 1}/${totalFiles})...`);
        }

        uploadedFileNames.push(file.name);
      }

      // 5. Conclusão Final da Tarefa (apenas após 100% dos documentos auditados e confirmados)
      setConcludeStage('verifying');
      setConcludeProgress(95);
      setConcludeStatusMessage('Finalizando e marcando a tarefa como Concluída...');

      const oldTimeSpent = taskToConclude.totalTimeSpentSeconds || 0;
      let updatedTimeSpent = oldTimeSpent;
      if (taskToConclude.status === TaskStatus.INICIADA && taskToConclude.timerStartedAt) {
        const delta = Math.max(0, Math.floor((Date.now() - new Date(taskToConclude.timerStartedAt).getTime()) / 1000));
        updatedTimeSpent = oldTimeSpent + delta;
      }

      const nowIso = new Date().toISOString();
      const { error: finalStatusError } = await (supabase
        .from('tasks') as any)
        .update({
          status: TaskStatus.CONCLUIDA,
          completed_at: nowIso,
          total_time_spent_seconds: updatedTimeSpent,
          timer_started_at: null
        })
        .eq('id', selectedTaskForConclude);

      if (finalStatusError) {
        throw new Error(`Arquivos salvos com sucesso, mas ocorreu erro ao atualizar o status da tarefa: ${finalStatusError.message}`);
      }

      // Notifica os usuários do cliente caso documentos tenham sido publicados na Área do Cliente
      if (concludeSendToClient && validClientId && uploadedDocIds.length > 0) {
        triggerClientDocumentNotification({
          clientId: validClientId,
          orgId: userProfile?.org_id || null,
          senderId: userProfile?.id || null,
          senderName: userProfile?.org_name || userProfile?.full_name || null,
          documentNames: uploadedFileNames,
          taskName: taskToConclude.taskName || null,
          competence: competenceMonth || taskToConclude.competence || null,
        });
      }

      // 6. Sucesso Confirmado
      setConcludeProgress(100);
      setConcludeStage('completed');
      setConcludeStatusMessage(
        concludeSendToClient 
          ? 'Conclusão e entrega validadas com sucesso!' 
          : 'Conclusão e arquivamento interno validados com sucesso!'
      );
      setConcludeSuccessData({
        clientName: taskToConclude.clientName,
        fileCount: totalFiles,
        competence: competenceMonth || taskToConclude.competence,
        files: uploadedFileNames,
        sentToPortal: concludeSendToClient
      });

      await fetchTasks();
      if (concludeSendToClient) {
        showNotify(`Tarefa concluída e ${totalFiles} documento(s) validados na Área do Cliente!`, 'success');
      } else {
        showNotify(`Tarefa concluída e ${totalFiles} recibo(s) arquivado(s) internamente na tarefa!`, 'success');
      }

    } catch (error: any) {
      console.error('Erro no fluxo de conclusão de tarefa:', error);
      setConcludeStage('error');
      setConcludeErrorMessage(error.message || 'Erro inesperado ao concluir a tarefa.');
      showNotify(error.message || 'Erro ao concluir tarefa.', 'error');
    } finally {
      setIsConcludingTask(false);
      setLoading(false);
    }
  };

  // --- Drag and Drop Handlers ---
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
  };

  const handleDrop = (e: React.DragEvent, targetStatus: TaskStatus) => {
    const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
    if (taskId) {
      handleStatusChange(taskId, targetStatus);
      setDraggedTaskId(null);
    }
  };

  const handleViewTaskInfo = (task: Task) => {
    setSelectedTaskForInfo(task);
    setIsTaskInfoDrawerOpen(true);
  };

  const headerInputClass = "mt-2 w-full h-8 text-xs px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field text-slate-700 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 focus:outline-none shadow-sm animate-in fade-in slide-in-from-top-1 duration-200";

  const defaultKanbanComp = getDefaultPreviousMonthCompetence();
  const kanbanDefaultPeriodTasks = kanbanBaseTasks.filter(t => t.competence === defaultKanbanComp);
  const isKanbanLimitBannerVisible = layoutMode === 'kanban' && (
    kanbanDefaultPeriodTasks.filter(t => t.status === TaskStatus.PENDENTE).length > MAX_RENDER_KANBAN ||
    kanbanDefaultPeriodTasks.filter(t => t.status === TaskStatus.INICIADA || t.status === TaskStatus.PAUSADA).length > MAX_RENDER_KANBAN ||
    kanbanDefaultPeriodTasks.filter(t => t.status === TaskStatus.ATRASADA).length > MAX_RENDER_KANBAN ||
    kanbanDefaultPeriodTasks.filter(t => t.status === TaskStatus.CONCLUIDA).length > MAX_RENDER_KANBAN
  );
  const kanbanContainerHeight = isKanbanLimitBannerVisible ? 'calc(100vh - 250px)' : 'calc(100vh - 185px)';
  const kanbanCardsMaxHeight = isKanbanLimitBannerVisible ? 'calc(100vh - 325px)' : 'calc(100vh - 260px)';

  if (viewState === 'create' || viewState === 'edit') {
    return (
      <TaskForm
        onBack={() => {
          setViewState('list');
          fetchTasks();
        }}
        initialData={selectedTask}
        clients={clients}
        userProfile={userProfile}
      />
    );
  }

  return (
    <div className="space-y-6 h-full flex flex-col">
      <style>
        {`
          .month-input-mask::-webkit-datetime-edit { color: transparent !important; }
          .month-input-mask::-webkit-datetime-edit-fields-wrapper { color: transparent !important; }
        `}
      </style>
      <TaskInfoDrawer
        key={selectedTaskForInfo?.id || 'none'}
        isOpen={isTaskInfoDrawerOpen}
        onClose={() => {
          setIsTaskInfoDrawerOpen(false);
          setSelectedTaskForInfo(null);
        }}
        task={selectedTaskForInfo}
      />

      <TaskDetailsDrawer
        isOpen={isTaskDetailsDrawerOpen}
        onClose={() => {
          setIsTaskDetailsDrawerOpen(false);
          setSelectedTaskForDetails(null);
        }}
        task={selectedTaskForDetails}
        onEdit={(task) => {
          handleEdit(task);
          setIsTaskDetailsDrawerOpen(false);
        }}
        registrationRegimeLabels={REGISTRATION_REGIME_LABELS}
      />

      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 shrink-0">
        <div className="flex items-center gap-3 mb-2 md:mb-0">
          <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
            <ListChecks size={18} className="text-slate-500 dark:text-slate-400" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
              Controle de Tarefa
            </h1>
            <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 glass-control-pill p-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm h-10">
            {layoutMode === 'list' && (
              <>
                <Tooltip content={showMetrics ? "Ocultar Métricas" : "Mostrar Métricas"}>
                  <button
                    onClick={() => setShowMetrics(!showMetrics)}
                    className={`p-1.5 rounded-md transition-all flex items-center justify-center ${showMetrics ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
                  >
                    <BarChart2 size={16} />
                  </button>
                </Tooltip>
                
                <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />
              </>
            )}

            <Tooltip content="Lista" position="top">
              <button
                onClick={() => setLayoutMode('list')}
                className={`p-1.5 rounded-md transition-colors flex items-center justify-center ${layoutMode === 'list' ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
              >
                <LayoutList size={16} />
              </button>
            </Tooltip>
            <Tooltip content="Kanban" position="top">
              <button
                onClick={() => setLayoutMode('kanban')}
                className={`p-1.5 rounded-md transition-colors flex items-center justify-center ${layoutMode === 'kanban' ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
              >
                <LayoutGrid size={16} />
              </button>
            </Tooltip>

            {layoutMode === 'list' && (
              <>
                <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />

                {/* Controle de Zoom Compacto */}
                <div className="flex items-center gap-0.5 bg-slate-100/80 dark:bg-slate-900/60 p-0.5 rounded-md border border-slate-200/60 dark:border-slate-800/80 shrink-0">
                  <Tooltip content="Diminuir zoom da tabela" position="bottom">
                    <button
                      type="button"
                      onClick={handleZoomOut}
                      disabled={tableZoom <= 70}
                      className="p-1 rounded text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Diminuir zoom"
                    >
                      <ZoomOut size={13} />
                    </button>
                  </Tooltip>

                  <Tooltip content="Clique para redefinir para 100%" position="bottom">
                    <button
                      type="button"
                      onClick={handleResetZoom}
                      className="px-1.5 py-0.5 text-[10px] font-black text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-mono transition-colors cursor-pointer select-none"
                      aria-label="Redefinir zoom"
                    >
                      {tableZoom}%
                    </button>
                  </Tooltip>

                  <Tooltip content="Aumentar zoom da tabela" position="bottom">
                    <button
                      type="button"
                      onClick={handleZoomIn}
                      disabled={tableZoom >= 130}
                      className="p-1 rounded text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="Aumentar zoom"
                    >
                      <ZoomIn size={13} />
                    </button>
                  </Tooltip>
                </div>
              </>
            )}
          </div>
          <Button onClick={handleCreate} icon={<Plus size={18} />} className="hidden md:flex">Nova Tarefa</Button>
        </div>
      </div>

      {showMetrics && layoutMode === 'list' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 shrink-0 px-1 animate-in fade-in slide-in-from-top-2 duration-300">
          <MetricCard 
            title="Total de Tarefas" 
            value={totalTasks} 
            icon={<ListChecks size={20} />} 
            color="slate" 
            trend={trendLabel}
            variant="horizontal"
          />
          <MetricCard 
            title="Pendentes" 
            value={pendingCount} 
            icon={<Clock size={20} />} 
            color="indigo" 
            progress={Number(getPercent(pendingCount))}
            variant="horizontal"
          />
          <MetricCard 
            title="Iniciadas" 
            value={inProgressCount} 
            icon={<Play size={20} />} 
            color="amber" 
            progress={Number(getPercent(inProgressCount))}
            variant="horizontal"
          />
          <MetricCard 
            title="Atrasadas" 
            value={delayedCount} 
            icon={<XCircle size={20} />} 
            color="rose" 
            progress={Number(getPercent(delayedCount))}
            variant="horizontal"
          />
          <MetricCard 
            title="Concluídas" 
            value={completedCount} 
            icon={<CheckCircle size={20} />} 
            color="emerald" 
            progress={Number(getPercent(completedCount))}
            variant="horizontal"
          />
        </div>
      )}

      {
        (loading && tasks.length === 0) ? (
          layoutMode === 'list' ? (
            <TableSkeleton rows={8} cols={7} />
          ) : (
            <KanbanSkeleton />
          )
        ) : (
          <>
            {/* Banner de Aviso de Limite de Exibição */}
            {((layoutMode === 'list' && filteredTasks.length > MAX_RENDER_TABLE) || isKanbanLimitBannerVisible) && (
              <div className="flex items-center gap-3 p-4 mb-4 bg-indigo-50/50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-2xl text-xs text-indigo-700 dark:text-indigo-300">
                <Info size={16} className="text-indigo-500 shrink-0" />
                <span>
                  <strong>Filtro amplo detectado:</strong> Para otimizar a performance da página, exibimos no máximo 
                  {layoutMode === 'list' ? ` os primeiros ${MAX_RENDER_TABLE} resultados` : ` os primeiros ${MAX_RENDER_KANBAN} cartões por coluna`} de um total de 
                  <strong> {layoutMode === 'list' ? filteredTasks.length : tasks.length}</strong> tarefas. 
                  Utilize os filtros acima para refinar sua pesquisa.
                </span>
              </div>
            )}

            {layoutMode === 'list' ? (
              <div className="overflow-hidden flex-1 flex flex-col min-h-0 bg-transparent border-0 shadow-none">
                <div 
                  className="overflow-auto w-full pb-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] transition-all" 
                  style={{ 
                    maxHeight: showMetrics ? 'calc(100vh - 260px)' : 'calc(100vh - 150px)',
                    zoom: tableZoom !== 100 ? `${tableZoom}%` : undefined
                  }}
                >
              <table className="w-full text-left text-sm text-slate-500 dark:text-slate-400 border-separate border-spacing-y-2">
                <thead className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md glass-table-head text-slate-800 dark:text-slate-100 uppercase font-medium text-xs sticky top-0 z-[40] shadow-sm">
                  <tr>
                    {/* == CLIENTE == */}
                    {(() => {
                      const clientActive = !!(filters.clientName || filters.clientDocument || filters.clientCity || filters.clientState);
                      const clientCount = [filters.clientName, filters.clientDocument, filters.clientCity, filters.clientState].filter(Boolean).length;
                      return (
                        <th className={`px-6 py-4 align-top w-[280px] min-w-[240px] max-w-[320px] rounded-tl-2xl border-t-[3px] border-l border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${clientActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Cliente</span>
                            <TableColumnFilter label="Cliente" isActive={clientActive} activeCount={clientCount}>
                              {/* Nome */}
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Nome</label>
                                <input type="text" placeholder="Buscar cliente..." className={headerInputClass} value={filters.clientName} onChange={e => handleFilterChange('clientName', e.target.value)} autoFocus />
                              </div>
                              {/* CNPJ/CPF */}
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">CNPJ / CPF</label>
                                <input type="text" placeholder="Digite o documento..." className={headerInputClass} value={filters.clientDocument} onChange={e => handleFilterChange('clientDocument', e.target.value)} />
                              </div>
                              {/* Cidade + UF */}
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Cidade</label>
                                  <input type="text" placeholder="Cidade..." className={headerInputClass} value={filters.clientCity} onChange={e => handleFilterChange('clientCity', e.target.value)} />
                                </div>
                                <div>
                                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">UF</label>
                                  <Select
                                    className="mt-2 !h-8 !text-xs !px-2 glass-chat-field"
                                    value={filters.clientState}
                                    onChange={e => handleFilterChange('clientState', e.target.value)}
                                    options={[
                                      { value: '', label: 'Todos' },
                                      ...['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].map(uf => ({ value: uf, label: uf })),
                                    ]}
                                  />
                                </div>
                              </div>
                              {/* Limpar */}
                              {clientActive && (
                                <button onClick={() => { handleFilterChange('clientName', ''); handleFilterChange('clientDocument', ''); handleFilterChange('clientCity', ''); handleFilterChange('clientState', ''); }} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtros
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == TAREFA == */}
                    {(() => {
                      const tarefaActive = !!(filters.taskName || filters.noMovement || filters.hasTag);
                      const tarefaCount = [filters.taskName, filters.noMovement ? 'x' : '', filters.hasTag ? 'x' : ''].filter(Boolean).length;
                      return (
                        <th className={`px-6 py-4 align-top min-w-[180px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${tarefaActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Tarefa</span>
                            <TableColumnFilter label="Tarefa" isActive={tarefaActive} activeCount={tarefaCount}>
                              {/* Nome */}
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Nome da Tarefa</label>
                                <input type="text" placeholder="Buscar tarefa..." className={headerInputClass} value={filters.taskName} onChange={e => handleFilterChange('taskName', e.target.value)} autoFocus />
                              </div>
                              {/* Toggle Sem Movimento */}
                              <button
                                onClick={() => setFilters(p => ({ ...p, noMovement: !p.noMovement }))}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${filters.noMovement ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'}`}
                              >
                                <span>Sem Movimento</span>
                                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black ${filters.noMovement ? 'bg-red-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>
                                  {filters.noMovement ? '✓' : ''}
                                </span>
                              </button>
                              {/* Toggle Com TAG */}
                              <button
                                onClick={() => setFilters(p => ({ ...p, hasTag: !p.hasTag }))}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${filters.hasTag ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'}`}
                              >
                                <span>Com TAG</span>
                                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black ${filters.hasTag ? 'bg-indigo-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>
                                  {filters.hasTag ? '✓' : ''}
                                </span>
                              </button>
                              {/* Limpar */}
                              {tarefaActive && (
                                <button onClick={() => { handleFilterChange('taskName', ''); setFilters(p => ({ ...p, noMovement: false, hasTag: false })); }} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtros
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == PERÍODO == */}
                    {(() => {
                      const periodActive = !!(filters.competence || filters.competenceFrom || filters.competenceTo || filters.dueDate || filters.dueDateFrom || filters.dueDateTo || filters.recurrence);
                      const periodCount = [
                        (filters.competence || filters.competenceFrom || filters.competenceTo) ? 'c' : '',
                        (filters.dueDate || filters.dueDateFrom || filters.dueDateTo) ? 'd' : '',
                        filters.recurrence ? 'r' : ''
                      ].filter(Boolean).length;
                      return (
                        <th className={`px-6 py-4 align-top min-w-[130px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${periodActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Período</span>
                            <TableColumnFilter 
                              label="Período" 
                              isActive={periodActive} 
                              activeCount={periodCount}
                              widthClass="w-80"
                              widthPx={320}
                              minHeightClass="min-h-[385px]"
                              bodyClassName="space-y-4 py-4"
                            >
                              {/* Toggle mês único / intervalo */}
                              <div>
                                <div className="flex items-center gap-1 mb-2.5 p-1 bg-slate-100 dark:bg-slate-800 glass-chat-tab-bar rounded-lg">
                                  <button 
                                    type="button" 
                                    onClick={(e) => { e.stopPropagation(); setRangeMode(false); }} 
                                    className={`flex-1 text-[10px] font-bold py-1.5 rounded-md transition-all ${!rangeMode ? 'bg-white dark:bg-slate-700 glass-chat-tab-active text-slate-700 dark:text-slate-200 shadow-sm' : 'text-slate-400 dark:text-slate-500'}`}
                                  >
                                    Mês único
                                  </button>
                                  <button 
                                    type="button" 
                                    onClick={(e) => { e.stopPropagation(); setRangeMode(true); }} 
                                    className={`flex-1 text-[10px] font-bold py-1.5 rounded-md transition-all ${rangeMode ? 'bg-white dark:bg-slate-700 glass-chat-tab-active text-slate-700 dark:text-slate-200 shadow-sm' : 'text-slate-400 dark:text-slate-500'}`}
                                  >
                                    Intervalo
                                  </button>
                                </div>
                                {!rangeMode ? (
                                  <div className="relative group">
                                    <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Competência</label>
                                    <div className="relative">
                                      <div className="mt-2 w-full h-8 text-xs px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field flex items-center justify-between text-slate-700 dark:text-slate-200 shadow-sm pointer-events-none group-focus-within:ring-1 group-focus-within:ring-indigo-500">
                                        <span className="text-[11px] font-bold uppercase tracking-wide">
                                          {formatMonthDisplay(filters.competence) || <span className="text-slate-400 dark:text-slate-500 font-normal">MM/AAAA</span>}
                                        </span>
                                        <Calendar size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                                      </div>
                                      <input 
                                        type="month" 
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 dark:[color-scheme:dark]" 
                                        value={filters.competence} 
                                        onChange={e => handleFilterChange('competence', e.target.value)} 
                                        onClick={(e) => {
                                          try {
                                            (e.target as any).showPicker?.();
                                          } catch {}
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="relative group">
                                      <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">De</label>
                                      <div className="relative">
                                        <div className="mt-2 w-full h-8 text-xs px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field flex items-center justify-between text-slate-700 dark:text-slate-200 shadow-sm pointer-events-none group-focus-within:ring-1 group-focus-within:ring-indigo-500">
                                          <span className="text-[11px] font-bold uppercase tracking-wide">
                                            {formatMonthDisplay(filters.competenceFrom) || <span className="text-slate-400 dark:text-slate-500 font-normal">MM/AAAA</span>}
                                          </span>
                                          <Calendar size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                                        </div>
                                        <input 
                                          type="month" 
                                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 dark:[color-scheme:dark]" 
                                          value={filters.competenceFrom} 
                                          onChange={e => handleFilterChange('competenceFrom', e.target.value)} 
                                          onClick={(e) => {
                                            try {
                                              (e.target as any).showPicker?.();
                                            } catch {}
                                          }}
                                        />
                                      </div>
                                    </div>
                                    <div className="relative group">
                                      <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Até</label>
                                      <div className="relative">
                                        <div className="mt-2 w-full h-8 text-xs px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-field flex items-center justify-between text-slate-700 dark:text-slate-200 shadow-sm pointer-events-none group-focus-within:ring-1 group-focus-within:ring-indigo-500">
                                          <span className="text-[11px] font-bold uppercase tracking-wide">
                                            {formatMonthDisplay(filters.competenceTo) || <span className="text-slate-400 dark:text-slate-500 font-normal">MM/AAAA</span>}
                                          </span>
                                          <Calendar size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                                        </div>
                                        <input 
                                          type="month" 
                                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 dark:[color-scheme:dark]" 
                                          value={filters.competenceTo} 
                                          onChange={e => handleFilterChange('competenceTo', e.target.value)} 
                                          onClick={(e) => {
                                            try {
                                              (e.target as any).showPicker?.();
                                            } catch {}
                                          }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                              {/* Vencimento */}
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Data de Vencimento</label>
                                {!rangeMode ? (
                                  <input type="date" className={`${headerInputClass} dark:[color-scheme:dark]`} value={filters.dueDate} onChange={e => handleFilterChange('dueDate', e.target.value)} />
                                ) : (
                                  <div className="grid grid-cols-2 gap-2">
                                    <input type="date" className={`${headerInputClass} dark:[color-scheme:dark]`} value={filters.dueDateFrom} onChange={e => handleFilterChange('dueDateFrom', e.target.value)} />
                                    <input type="date" className={`${headerInputClass} dark:[color-scheme:dark]`} value={filters.dueDateTo} onChange={e => handleFilterChange('dueDateTo', e.target.value)} />
                                  </div>
                                )}
                              </div>
                              {/* Recorrência */}
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">Tipo de Recorrência</label>
                                <Select
                                  className="mt-2 !h-8 !text-xs !px-2 glass-chat-field"
                                  value={filters.recurrence}
                                  onChange={e => handleFilterChange('recurrence', e.target.value)}
                                  options={[
                                    { value: '', label: 'Todas as recorrências' },
                                    { value: 'unica', label: 'Única' },
                                    { value: 'mensal', label: 'Mensal' },
                                    { value: 'bimestral', label: 'Bimestral' },
                                    { value: 'trimestral', label: 'Trimestral' },
                                    { value: 'semestral', label: 'Semestral' },
                                    { value: 'anual', label: 'Anual' },
                                    { value: 'personalizado', label: 'Personalizada' },
                                  ]}
                                />
                              </div>
                              {/* Limpar */}
                              {periodActive && (
                                <button onClick={() => { 
                                  handleFilterChange('competence', ''); 
                                  handleFilterChange('competenceFrom', ''); 
                                  handleFilterChange('competenceTo', ''); 
                                  handleFilterChange('dueDate', ''); 
                                  handleFilterChange('dueDateFrom', ''); 
                                  handleFilterChange('dueDateTo', ''); 
                                  handleFilterChange('recurrence', ''); 
                                  setRangeMode(false); 
                                }} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-2 transition-colors">
                                  Limpar filtros
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == REGIME == */}
                    {(() => {
                      const regimeActive = !!(filters.taxRegime || filters.selectedAnnex || filters.exceededSublimit || filters.notifiedExclusion);
                      const regimeCount = [filters.taxRegime, filters.selectedAnnex, filters.exceededSublimit ? 'x' : '', filters.notifiedExclusion ? 'x' : ''].filter(Boolean).length;
                      return (
                        <th className={`px-6 py-4 align-top min-w-[200px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${regimeActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Regime</span>
                            <TableColumnFilter label="Regime" isActive={regimeActive} activeCount={regimeCount}>
                              {/* Regime */}
                              <div className="space-y-2">
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Regime Fiscal</label>
                                <div style={{ height: '160px' }} className="overflow-y-auto custom-scrollbar pr-1 space-y-3">
                                  {TAX_REGIME_GROUPS.map(group => (
                                    <div key={group.category} className="space-y-1">
                                      <div className="px-2 py-0.5 text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest bg-slate-50 dark:bg-slate-800/50 glass-card-inset rounded-md border border-slate-100 dark:border-slate-800/50">
                                        {group.category}
                                      </div>
                                      <div className="space-y-1">
                                        {group.options.map(opt => (
                                          <button
                                            key={opt.value}
                                            onClick={() => {
                                              const newVal = filters.taxRegime === opt.value ? '' : opt.value;
                                              handleFilterChange('taxRegime', newVal);
                                              if (!['simples', 'simples_iva'].includes(newVal)) handleFilterChange('selectedAnnex', '');
                                            }}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${
                                              filters.taxRegime === opt.value
                                                ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-400'
                                                : 'bg-white dark:bg-slate-900/40 glass-control-pill border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-800'
                                            }`}
                                          >
                                            <span>{opt.label}</span>
                                            <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black transition-all ${
                                              filters.taxRegime === opt.value
                                                ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/20'
                                                : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                                            }`}>
                                              {filters.taxRegime === opt.value ? '✓' : ''}
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              {/* Anexo — só para Simples */}
                              {['simples', 'simples_iva'].includes(filters.taxRegime) && (
                                <div>
                                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Anexo do Simples</label>
                                  <Select
                                    className="mt-2 !h-8 !text-xs !px-2 glass-chat-field"
                                    value={filters.selectedAnnex}
                                    onChange={e => handleFilterChange('selectedAnnex', e.target.value)}
                                    options={[
                                      { value: '', label: 'Todos os Anexos' },
                                      ...SIMPLES_ANNEXES.map(a => ({ value: a, label: a })),
                                    ]}
                                  />
                                </div>
                              )}
                              {/* Toggles */}
                              <div className="space-y-1.5">
                                <button onClick={() => setFilters(p => ({ ...p, exceededSublimit: !p.exceededSublimit }))} className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${filters.exceededSublimit ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'}`}>
                                  <span>Sublimite Excedido</span>
                                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black ${filters.exceededSublimit ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>{filters.exceededSublimit ? '✓' : ''}</span>
                                </button>
                                <button onClick={() => setFilters(p => ({ ...p, notifiedExclusion: !p.notifiedExclusion }))} className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${filters.notifiedExclusion ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400' : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'}`}>
                                  <span>Exclusão Notificada</span>
                                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black ${filters.notifiedExclusion ? 'bg-rose-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>{filters.notifiedExclusion ? '✓' : ''}</span>
                                </button>
                              </div>
                              {/* Limpar */}
                              {regimeActive && (
                                <button onClick={() => { handleFilterChange('taxRegime', ''); handleFilterChange('selectedAnnex', ''); setFilters(p => ({ ...p, exceededSublimit: false, notifiedExclusion: false })); }} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtros
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == PRIORIDADE == */}
                    {(() => {
                      const prioActive = !!filters.priority;
                      const prioCount = prioActive ? 1 : 0;
                      const prioOptions = [
                        { value: 'Alta',  label: 'Alta',  color: 'bg-rose-500/10 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-400' },
                        { value: 'Média', label: 'Média', color: 'bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400' },
                        { value: 'Baixa', label: 'Baixa', color: 'bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400' },
                      ];
                      return (
                        <th className={`px-6 py-4 align-top min-w-[120px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${prioActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Prioridade</span>
                            <TableColumnFilter label="Prioridade" isActive={prioActive} activeCount={prioCount} widthClass="w-60" widthPx={240}>
                              <div className="space-y-1.5">
                                {prioOptions.map(opt => (
                                  <button
                                    key={opt.value}
                                    onClick={() => handleFilterChange('priority', filters.priority === opt.value ? '' : opt.value)}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${
                                      filters.priority === opt.value
                                        ? opt.color
                                        : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    <span>{opt.label}</span>
                                    <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black transition-all ${
                                      filters.priority === opt.value
                                        ? 'bg-current text-white opacity-80'
                                        : 'bg-slate-200 dark:bg-slate-700'
                                    }`}>
                                      {filters.priority === opt.value ? '✓' : ''}
                                    </span>
                                  </button>
                                ))}
                              </div>
                              {prioActive && (
                                <button onClick={() => handleFilterChange('priority', '')} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtro
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == RESPONSÁVEL == */}
                    {(() => {
                      const respActive = filters.responsibleList.length > 0;
                      const respCount = filters.responsibleList.length;
                      return (
                        <th className={`px-6 py-4 align-top min-w-[150px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${respActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Responsável</span>
                            <TableColumnFilter label="Responsável" isActive={respActive} activeCount={respCount}>
                              <ResponsibleFilterPanel
                                tasks={tasks}
                                selected={filters.responsibleList}
                                onChange={list => setFilters(p => ({ ...p, responsibleList: list, responsible: '' }))}
                              />
                              {respActive && (
                                <button onClick={() => setFilters(p => ({ ...p, responsibleList: [] }))} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtros
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    {/* == STATUS == */}
                    {(() => {
                      const statActive = !!filters.status;
                      const statCount = statActive ? 1 : 0;
                      const statOptions = [
                        { value: TaskStatus.PENDENTE,  label: 'Pendente',  color: 'bg-slate-500/10 border-slate-300 dark:border-slate-500/40 text-slate-600 dark:text-slate-300' },
                        { value: TaskStatus.INICIADA,  label: 'Iniciada',  color: 'bg-blue-500/10 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-400' },
                        { value: TaskStatus.PAUSADA,   label: 'Pausada',   color: 'bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400' },
                        { value: TaskStatus.ATRASADA,  label: 'Atrasada',  color: 'bg-rose-500/10 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-400' },
                        { value: TaskStatus.CONCLUIDA, label: 'Concluída', color: 'bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400' },
                      ];
                      return (
                        <th className={`px-6 py-4 align-top min-w-[130px] border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${statActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Status</span>
                            <TableColumnFilter label="Status" isActive={statActive} activeCount={statCount} widthClass="w-60" widthPx={240}>
                              <div className="space-y-1.5">
                                {statOptions.map(opt => (
                                  <button
                                    key={opt.value}
                                    onClick={() => handleFilterChange('status', filters.status === opt.value ? '' : opt.value)}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold ${
                                      filters.status === opt.value
                                        ? opt.color
                                        : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    <span>{opt.label}</span>
                                    <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black transition-all ${
                                      filters.status === opt.value
                                        ? 'bg-current text-white opacity-80'
                                        : 'bg-slate-200 dark:bg-slate-700'
                                    }`}>
                                      {filters.status === opt.value ? '✓' : ''}
                                    </span>
                                  </button>
                                ))}
                              </div>
                              {statActive && (
                                <button onClick={() => handleFilterChange('status', '')} className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1">
                                  Limpar filtro
                                </button>
                              )}
                            </TableColumnFilter>
                          </div>
                        </th>
                      );
                    })()}

                    <th className="px-6 py-4 w-[80px] rounded-tr-2xl border-t-[3px] border-r border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600"></th>
                  </tr>

                </thead>
                <tbody className="">
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-400 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 glass-table-empty shadow-sm">
                        Nenhuma tarefa encontrada com os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.slice(0, MAX_RENDER_TABLE).map((task) => (
                      <tr key={task.id} className="group relative bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/80 glass-table-row transition-all shadow-[0_1px_3px_rgba(0,0,0,0.02)] dark:shadow-none hover:shadow-sm">
                        <td className="px-6 py-4 w-[280px] min-w-[240px] max-w-[320px] rounded-l-xl border-y border-l border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col max-w-[260px]">
                            <div
                              className="font-medium text-slate-900 dark:text-white leading-snug line-clamp-2 break-words"
                              title={task.clientName}
                            >
                              {task.clientName}
                            </div>
                            {(() => {
                              const clientData = clients.find(c => c.id === task.clientId);
                              return (
                                <>
                                  {clientData?.document && (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tracking-wide">
                                      {clientData.document}
                                    </div>
                                  )}
                                  {(task.clientCity || task.clientState) && (
                                    <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-400 font-medium">
                                      <MapPin size={10} className="text-slate-300 shrink-0" />
                                      <span className="truncate">{task.clientCity}{task.clientCity && task.clientState ? ' - ' : ''}{task.clientState}</span>
                                    </div>
                                  )}
                                  {(task.establishmentType || clientData?.status === 'Inativo') && (
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                      {task.establishmentType && (
                                        <div className="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                                          <GitCompareArrows size={10} className="text-slate-300 shrink-0" />
                                          <span className="capitalize">{task.establishmentType === 'matriz' ? 'Matriz' : 'Filial'}</span>
                                        </div>
                                      )}
                                      {clientData?.status === 'Inativo' && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 rounded">
                                          <AlertCircle size={9} /> Inativo
                                        </span>
                                      )}
                                    </div>
                                  )}
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      <Tooltip content="Dados da Empresa">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const clientData = clients.find(c => c.id === task.clientId);
                                            if (clientData) {
                                              setSelectedClientForDetails(clientData);
                                              setIsClientDetailsDrawerOpen(true);
                                            }
                                          }}
                                          className="p-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-90"
                                        >
                                          <Eye size={14} />
                                        </button>
                                      </Tooltip>

                                      {((task.clientDfes && task.clientDfes.length > 0) || (task.clientAccesses && task.clientAccesses.length > 0) || (task.clientLegislations && task.clientLegislations.length > 0) || task.observation || task.noMovement) && (
                                        <Tooltip content="Acessos">
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleViewTaskInfo(task);
                                            }}
                                            className="p-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-90"
                                          >
                                            <ExternalLink size={14} />
                                          </button>
                                        </Tooltip>
                                      )}
                                    </div>
                                  {task.hasBranches && (
                                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-indigo-500 dark:text-indigo-400 font-bold">
                                      <GitMerge size={10} />
                                      <span>Filiais</span>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col gap-2">
                            <span className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-snug max-w-[200px]">
                              {task.taskName}
                            </span>
                            
                            {/* Pilha de Ações/Badges */}
                            <div className="flex flex-col gap-2">
                              {/* Linha 1: Ações e Status */}
                              <div className="flex items-center gap-2">
                                <Tooltip content="Dados da Tarefa">
                                  <button
                                    onClick={() => {
                                      setSelectedTaskForDetails(task);
                                      setIsTaskDetailsDrawerOpen(true);
                                    }}
                                    className="p-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-90"
                                  >
                                    <Eye size={14} />
                                  </button>
                                </Tooltip>

                                {task.workflows && task.workflows.length > 0 && (
                                  <TaskWorkflowPopover 
                                    task={task} 
                                    onToggleWorkflow={handleToggleWorkflow} 
                                  />
                                )}
                                
                                {task.noMovement && (
                                  <span className="px-2 py-0.5 bg-red-50 dark:bg-red-500/10 text-[9px] text-red-600 dark:text-red-400 font-black whitespace-nowrap border border-red-100 dark:border-red-900/30 rounded-md shadow-sm">
                                    Sem Movimento
                                  </span>
                                )}
                              </div>

                              {/* Linha 2: Tags */}
                              <div className="flex items-center">
                                <TaskTagEditor
                                  taskId={task.id}
                                  initialTag={task.temporary_tag}
                                  onSave={handleUpdateTaskTag}
                                />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900 dark:text-white uppercase">{task.competence}</span>
                            {task.dueDate && (
                              <Tooltip content="Vencimento" position="top" className="w-fit">
                                <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400 font-medium cursor-help">
                                  <Calendar size={10} className="text-slate-300" />
                                  <span>{task.dueDate.split('-').reverse().join('/')}</span>
                                </div>
                              </Tooltip>
                            )}
                            {task.recurrence && !['unico', 'nao_recorre', 'none'].includes(task.recurrence) && (
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-indigo-500 dark:text-indigo-400 font-bold">
                                <Repeat size={10} />
                                <span className="capitalize">{task.recurrence}</span>
                              </div>
                            )}
                            {task.createdAt && (
                              <Tooltip
                                content={`Criada em: ${new Date(task.createdAt).toLocaleDateString('pt-BR')} às ${new Date(task.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                                position="top"
                                className="w-fit"
                              >
                                <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400 dark:text-slate-500 font-medium cursor-help">
                                  <RotateCwFadingClock size={11} className="shrink-0 text-slate-400 dark:text-slate-500" />
                                  <span>
                                    {new Date(task.createdAt).toLocaleDateString('pt-BR')} {new Date(task.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                              </Tooltip>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col gap-1">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {TAX_REGIME_LABELS[task.taxRegime] || task.taxRegime}
                            </span>

                            {task.registrationRegime && (
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                <Activity size={10} className="text-slate-300" />
                                <span>{REGISTRATION_REGIME_LABELS[task.registrationRegime] || task.registrationRegime}</span>
                              </div>
                            )}

                            {['simples', 'simples_iva'].includes(task.taxRegime) && (() => {
                              const tblVisibleAnnexes = task.selectedAnnexes?.filter(a => a !== 'Nulo' && a !== 'Sem Anexo') || [];
                              if (tblVisibleAnnexes.length === 0 && !task.factorR && !task.exceededSublimit && !task.notifiedExclusion) return null;
                              return (
                                <div className="flex flex-col gap-0.5 mt-0.5">
                                  {tblVisibleAnnexes.length > 0 && (
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                      <Layers size={10} className="text-slate-300" />
                                      <span>Anexos: {tblVisibleAnnexes.map(a => a.replace('Anexo ', '')).join(', ')}</span>
                                    </div>
                                  )}
                                  {task.factorR && (
                                    <div className="flex items-center gap-1.5 text-[10px] text-indigo-500 font-bold">
                                      <Zap size={10} fill="currentColor" />
                                      <span>Fator R</span>
                                    </div>
                                  )}
                                  {task.exceededSublimit && (
                                    <div className="flex items-center gap-1.5 text-[10px] text-amber-600 font-bold">
                                      <AlertTriangle size={10} />
                                      <span>Excedeu Sublimite</span>
                                    </div>
                                  )}
                                  {task.notifiedExclusion && (
                                    <div className="flex items-center gap-1.5 text-[10px] text-rose-500 font-bold">
                                      <AlertTriangle size={10} />
                                      <span>Exclusão Notificada</span>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${task.priority === Priority.ALTA ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                            task.priority === Priority.MEDIA ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                              'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}>
                            {task.priority}
                          </span>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col gap-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 text-sm leading-snug" title={(task.responsibles && task.responsibles.length > 0) ? task.responsibles.join(', ') : task.responsible}>
                              {(task.responsibles && task.responsibles.length > 0) ? task.responsibles.join(', ') : (task.responsible || '---')}
                            </span>
                            {task.responsibleSectors && task.responsibleSectors.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                <Layers size={10} className="text-indigo-500 dark:text-indigo-400 shrink-0 mr-0.5" />
                                {task.responsibleSectors.map((secName, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className="text-[9px] px-1.5 py-0.5 rounded font-bold border bg-indigo-50/80 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20 whitespace-nowrap"
                                  >
                                    {secName}
                                  </span>
                                ))}
                              </div>
                            ) : task.sector ? (
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400 font-medium">
                                <Layers size={10} className="text-slate-300 shrink-0" />
                                <span>{task.sector}</span>
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <div className="flex flex-col gap-1.5 items-start">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                              task.status === TaskStatus.CONCLUIDA ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' :
                              task.status === TaskStatus.ATRASADA ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20' :
                              task.status === TaskStatus.INICIADA ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20' :
                              task.status === TaskStatus.PAUSADA ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20' :
                              'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                            }`}>
                              {task.status === TaskStatus.CONCLUIDA && <CheckCircle size={12} />}
                              {task.status === TaskStatus.ATRASADA && <XCircle size={12} />}
                              {task.status === TaskStatus.INICIADA && <Play size={12} />}
                              {task.status === TaskStatus.PAUSADA && <Pause size={12} className="fill-current" />}
                              {task.status === TaskStatus.PENDENTE && <Clock size={12} />}
                              {task.status}
                            </span>

                            <TaskTimer
                              status={task.status}
                              timerStartedAt={task.timerStartedAt}
                              totalTimeSpentSeconds={task.totalTimeSpentSeconds}
                              variant="table"
                            />
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right relative z-20 rounded-r-xl border-y border-r border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                          <ActionMenu
                            task={task}
                            onStatusChange={handleStatusChange}
                            onConclude={openConcludeModal}
                            onEdit={handleEdit}
                            onDelete={handleDeleteTask}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-hidden" style={{ height: kanbanContainerHeight, maxHeight: kanbanContainerHeight }}>
            <div className="flex gap-4 h-full min-w-[1400px] lg:min-w-[1000px] pb-2">
              <div className="flex-1 flex flex-col min-w-[340px] lg:min-w-[250px] h-full min-h-0">
                <KanbanColumn
                  cardsMaxHeight={kanbanCardsMaxHeight}
                  onUpdateTag={handleUpdateTaskTag}
                  title="Pendentes"
                  status={TaskStatus.PENDENTE}
                  tasks={kanbanBaseTasks.filter(t => t.status === TaskStatus.PENDENTE)}
                  allTasks={kanbanBaseTasks}
                  maxRender={MAX_RENDER_KANBAN}
                  totalTasks={kanbanBaseTasks.length}
                  percent={kanbanBaseTasks.length > 0 ? Math.round((kanbanBaseTasks.filter(t => t.status === TaskStatus.PENDENTE).length / kanbanBaseTasks.length) * 100) : 0}
                  onEdit={handleEdit}
                  onConclude={openConcludeModal}
                  onDelete={handleDeleteTask}
                  color="border-slate-400"
                  accentColor="indigo"
                  onDragStart={handleDragStart}
                  onDrop={handleDrop}
                  onNavigateToClient={onNavigateToClient}
                  onViewTask={(task) => {
                    setSelectedTaskForDetails(task);
                    setIsTaskDetailsDrawerOpen(true);
                  }}
                  onViewClient={(client) => {
                    setSelectedClientForDetails(client);
                    setIsClientDetailsDrawerOpen(true);
                  }}
                  onViewTaskInfo={handleViewTaskInfo}
                  onStatusChange={handleStatusChange}
                  onToggleWorkflow={handleToggleWorkflow}
                  clients={clients}
                  userProfile={userProfile}
                />
              </div>
              <div className="flex-1 flex flex-col min-w-[340px] lg:min-w-[250px] h-full min-h-0">
                <KanbanColumn
                  cardsMaxHeight={kanbanCardsMaxHeight}
                  onUpdateTag={handleUpdateTaskTag}
                  title="Iniciadas"
                  status={TaskStatus.INICIADA}
                  tasks={kanbanBaseTasks.filter(t => t.status === TaskStatus.INICIADA || t.status === TaskStatus.PAUSADA)}
                  allTasks={kanbanBaseTasks}
                  maxRender={MAX_RENDER_KANBAN}
                  totalTasks={kanbanBaseTasks.length}
                  percent={kanbanBaseTasks.length > 0 ? Math.round((kanbanBaseTasks.filter(t => t.status === TaskStatus.INICIADA || t.status === TaskStatus.PAUSADA).length / kanbanBaseTasks.length) * 100) : 0}
                  onEdit={handleEdit}
                  onConclude={openConcludeModal}
                  onDelete={handleDeleteTask}
                  color="border-amber-400"
                  accentColor="amber"
                  onDragStart={handleDragStart}
                  onDrop={handleDrop}
                  onNavigateToClient={onNavigateToClient}
                  onViewTask={(task) => {
                    setSelectedTaskForDetails(task);
                    setIsTaskDetailsDrawerOpen(true);
                  }}
                  onViewClient={(client) => {
                    setSelectedClientForDetails(client);
                    setIsClientDetailsDrawerOpen(true);
                  }}
                  onViewTaskInfo={handleViewTaskInfo}
                  onStatusChange={handleStatusChange}
                  onToggleWorkflow={handleToggleWorkflow}
                  clients={clients}
                  userProfile={userProfile}
                />
              </div>
              <div className="flex-1 flex flex-col min-w-[340px] lg:min-w-[250px] h-full min-h-0">
                <KanbanColumn
                  cardsMaxHeight={kanbanCardsMaxHeight}
                  onUpdateTag={handleUpdateTaskTag}
                  title="Atrasadas"
                  status={TaskStatus.ATRASADA}
                  tasks={kanbanBaseTasks.filter(t => t.status === TaskStatus.ATRASADA)}
                  allTasks={kanbanBaseTasks}
                  maxRender={MAX_RENDER_KANBAN}
                  totalTasks={kanbanBaseTasks.length}
                  percent={kanbanBaseTasks.length > 0 ? Math.round((kanbanBaseTasks.filter(t => t.status === TaskStatus.ATRASADA).length / kanbanBaseTasks.length) * 100) : 0}
                  onEdit={handleEdit}
                  onConclude={openConcludeModal}
                  onDelete={handleDeleteTask}
                  color="border-rose-400"
                  accentColor="rose"
                  onDragStart={handleDragStart}
                  onDrop={handleDrop}
                  onNavigateToClient={onNavigateToClient}
                  onViewTask={(task) => {
                    setSelectedTaskForDetails(task);
                    setIsTaskDetailsDrawerOpen(true);
                  }}
                  onViewClient={(client) => {
                    setSelectedClientForDetails(client);
                    setIsClientDetailsDrawerOpen(true);
                  }}
                  onViewTaskInfo={handleViewTaskInfo}
                  onStatusChange={handleStatusChange}
                  onToggleWorkflow={handleToggleWorkflow}
                  clients={clients}
                  userProfile={userProfile}
                />
              </div>
              <div className="flex-1 flex flex-col min-w-[340px] lg:min-w-[250px] h-full min-h-0">
                <KanbanColumn
                  cardsMaxHeight={kanbanCardsMaxHeight}
                  onUpdateTag={handleUpdateTaskTag}
                  title="Concluídas"
                  status={TaskStatus.CONCLUIDA}
                  tasks={kanbanBaseTasks.filter(t => t.status === TaskStatus.CONCLUIDA)}
                  allTasks={kanbanBaseTasks}
                  maxRender={MAX_RENDER_KANBAN}
                  totalTasks={kanbanBaseTasks.length}
                  percent={kanbanBaseTasks.length > 0 ? Math.round((kanbanBaseTasks.filter(t => t.status === TaskStatus.CONCLUIDA).length / kanbanBaseTasks.length) * 100) : 0}
                  onEdit={handleEdit}
                  onConclude={openConcludeModal}
                  onDelete={handleDeleteTask}
                  color="border-emerald-400"
                  accentColor="emerald"
                  onDragStart={handleDragStart}
                  onDrop={handleDrop}
                  onNavigateToClient={onNavigateToClient}
                  onViewTask={(task) => {
                    setSelectedTaskForDetails(task);
                    setIsTaskDetailsDrawerOpen(true);
                  }}
                  onViewClient={(client) => {
                    setSelectedClientForDetails(client);
                    setIsClientDetailsDrawerOpen(true);
                  }}
                  onViewTaskInfo={handleViewTaskInfo}
                  onStatusChange={handleStatusChange}
                  onToggleWorkflow={handleToggleWorkflow}
                  clients={clients}
                  userProfile={userProfile}
                />
              </div>
            </div>
          </div>
        )}
      </>
    )
  }

  {/* Reopen Task Modal */}
      <Modal
        isOpen={reopenModalOpen}
        onClose={() => {
          if (!isReopeningTask) {
            setReopenModalOpen(false);
            setReopenStage('idle');
            setReopenProgress(0);
            setReopenErrorMessage(null);
            setReopenSuccessData(null);
            setReopenModalTask(null);
            setReopenModalNewStatus(null);
            setReopenLinkedDocs([]);
          }
        }}
        title={
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            {reopenStage === 'completed' ? (
              <CheckCircle2 size={20} className="text-emerald-500" />
            ) : reopenStage === 'error' ? (
              <AlertCircle size={20} className="text-rose-500" />
            ) : isReopeningTask ? (
              <RotateCcw size={20} className="text-indigo-600 dark:text-indigo-400 animate-spin" />
            ) : (
              <RotateCcw size={20} className="text-indigo-600 dark:text-indigo-400" />
            )}
            <span className="font-bold text-sm sm:text-base">Reabrir Tarefa & Gestão de Documentos</span>
          </div>
        }
        size="lg"
        footer={
          reopenStage === 'completed' ? (
            <div className="flex items-center justify-end w-full">
              <Button 
                variant="primary" 
                onClick={() => {
                  setReopenModalOpen(false);
                  setReopenStage('idle');
                  setReopenProgress(0);
                  setReopenErrorMessage(null);
                  setReopenSuccessData(null);
                  setReopenModalTask(null);
                  setReopenModalNewStatus(null);
                  setReopenLinkedDocs([]);
                }}
                className="w-full sm:w-auto px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <CheckCircle2 size={16} />
                <span>Finalizar e Fechar</span>
              </Button>
            </div>
          ) : reopenStage === 'error' ? (
            <div className="flex items-center justify-between w-full gap-2">
              <Button 
                variant="ghost" 
                onClick={() => {
                  setReopenModalOpen(false);
                  setReopenStage('idle');
                  setReopenProgress(0);
                  setReopenErrorMessage(null);
                  setReopenModalTask(null);
                  setReopenModalNewStatus(null);
                }}
              >
                Cancelar
              </Button>
              <Button 
                variant="primary" 
                onClick={() => handleReopenTask(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <RotateCcw size={15} />
                <span>Tentar Novamente</span>
              </Button>
            </div>
          ) : isReopeningTask ? (
            <div className="flex items-center justify-between w-full text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-indigo-500 shrink-0" />
                <span>Processando reabertura e gravando trilha de auditoria...</span>
              </span>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row justify-between w-full gap-2">
              <Button 
                variant="ghost" 
                onClick={() => {
                  setReopenModalOpen(false);
                  setReopenStage('idle');
                  setReopenModalTask(null);
                  setReopenModalNewStatus(null);
                }}
              >
                Cancelar
              </Button>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button 
                  onClick={() => handleReopenTask(false)} 
                  className="bg-slate-700 hover:bg-slate-800 text-white whitespace-normal h-auto py-2 px-3 text-center text-xs font-semibold"
                >
                  Reabrir e Manter no Portal
                </Button>
                <Button 
                  variant="danger" 
                  onClick={() => handleReopenTask(true)} 
                  className="whitespace-normal h-auto py-2 px-3 text-center text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Trash2 size={14} />
                  <span>Reabrir e Excluir do Portal</span>
                </Button>
              </div>
            </div>
          )
        }
      >
        <div className="space-y-4 min-w-0">
          {/* ESTADO 1: SUCESSO CONFIRMADO */}
          {reopenStage === 'completed' && (
            <div className="py-2 space-y-4 text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-md">
                <CheckCircle2 size={36} className="stroke-[2.5]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {reopenSuccessData?.keptDocs 
                    ? 'Tarefa Reaberta & Documentos Preservados!' 
                    : 'Tarefa Reaberta & Documentos Excluídos com Sucesso!'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  {reopenSuccessData?.keptDocs
                    ? 'A tarefa retornou para o status selecionado. Os comprovantes continuam visíveis para o cliente no Portal.'
                    : 'A tarefa foi reaberta, os arquivos foram removidos do Portal e do armazenamento, e o registro imutável de auditoria foi gravado.'}
                </p>
              </div>

              {reopenSuccessData && (
                <div className="bg-slate-50 dark:bg-slate-800/60 glass-card-inset border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 text-left text-xs space-y-2 max-w-md mx-auto">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Novo Status da Tarefa:</span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-tight">
                      {reopenSuccessData.newStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Situação no Portal do Cliente:</span>
                    <span className={`font-semibold ${reopenSuccessData.keptDocs ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {reopenSuccessData.keptDocs ? 'Documentos Mantidos' : 'Documentos Removidos & Auditados'}
                    </span>
                  </div>
                  
                  {reopenSuccessData.files.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/50">
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                        <FileText size={13} className="text-indigo-500" />
                        {reopenSuccessData.files.length} documento(s) processado(s):
                      </span>
                      <ul className="space-y-1 pl-1">
                        {reopenSuccessData.files.map((fname, idx) => (
                          <li key={idx} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between truncate">
                            <span className="truncate flex-1">{fname}</span>
                            {!reopenSuccessData.keptDocs && (
                              <span className="shrink-0 text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded ml-2">
                                EXCLUÍDO
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {!reopenSuccessData.keptDocs && (
                    <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/50 flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      <ShieldCheck size={14} className="shrink-0" />
                      <span>Trilha de auditoria imutável gravada com sucesso (Conformidade LGPD).</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ESTADO 2: ERRO NO PROCESSAMENTO */}
          {reopenStage === 'error' && (
            <div className="py-1 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-start gap-3.5 p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-rose-700 dark:text-rose-300">
                <AlertCircle size={22} className="text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-sm text-rose-950 dark:text-rose-200">Falha na Reabertura</p>
                  <p className="text-rose-800 dark:text-rose-300 leading-relaxed">
                    {reopenErrorMessage || 'Ocorreu um erro inesperado durante a reabertura e remoção de documentos.'}
                  </p>
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium pt-1">
                    Os dados da tarefa foram protegidos. Você pode tentar a operação novamente ou cancelar.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ESTADO 3: BARRA DE PROGRESSO & PIPELINE (EM PROCESSAMENTO) */}
          {isReopeningTask && (
            <div className="space-y-4 py-1 animate-in fade-in duration-200">
              {/* Header com percentual */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
                    Processando Reabertura & Auditoria
                  </span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                    {reopenProgress}%
                  </span>
                </div>

                {/* Barra com Gradiente */}
                <div className="w-full bg-slate-100 dark:bg-slate-800 glass-card-inset h-2.5 rounded-full overflow-hidden border border-slate-200/60 dark:border-slate-700/60">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-indigo-500 to-emerald-500 transition-all duration-300 ease-out rounded-full shadow-xs"
                    style={{ width: `${reopenProgress}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {reopenStatusMessage || 'Aguarde um momento...'}
                </p>
              </div>

              {/* Stepper Pipeline de Validação */}
              <div className="bg-slate-50 dark:bg-slate-900/60 glass-card-inset border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  Etapas do Processo
                </span>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    {reopenProgress >= 20 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : reopenStage === 'auditing' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${reopenProgress >= 20 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      1. Auditoria e registro em trilha imutável (LGPD)
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {reopenProgress >= 50 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : reopenStage === 'removing_portal' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${reopenProgress >= 50 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      2. Remoção segura e limpeza de logs no Portal do Cliente
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {reopenProgress >= 75 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : reopenStage === 'purging_storage' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${reopenProgress >= 75 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      3. Expurgo dos arquivos do Storage e anexos da tarefa
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {reopenProgress >= 100 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : reopenStage === 'updating_task' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${reopenProgress >= 100 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      4. Redefinição do status e restabelecimento da tarefa
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ESTADO 4: IDLE (CONFIRMAÇÃO E ESCOLHA DE AÇÃO) */}
          {reopenStage === 'idle' && (() => {
            // Unificar apenas os documentos vinculados ao Portal do Cliente
            const displayDocs: Array<{ name: string; status: string; id?: string }> = [];
            for (const d of reopenLinkedDocs) {
              displayDocs.push({ name: d.name, status: d.status || 'Pendente', id: d.id });
            }
            const hasAnyReadDoc = displayDocs.some(d => d.status === 'Lido');
            const clientObj = clients.find(c => c.id === reopenModalTask?.clientId);
            const clientName = reopenModalTask?.clientName || clientObj?.companyName || clientObj?.tradeName || 'Cliente';

            return (
              <div className="space-y-4 min-w-0">
                {/* Resumo da Tarefa */}
                <div className="bg-slate-50 dark:bg-slate-800/60 glass-card-inset border border-slate-200 dark:border-slate-700/80 rounded-xl p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Tarefa:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[260px]">
                      {reopenModalTask?.taskName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Cliente:</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[260px]">
                      {clientName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Novo Status Destino:</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-tight">
                      {reopenModalNewStatus}
                    </span>
                  </div>
                </div>

                {/* Alerta de Documentos */}
                <div className={`p-4 ${hasAnyReadDoc ? 'bg-amber-500/10 border-amber-300 dark:border-amber-700/80' : 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700'} border rounded-xl min-w-0 overflow-hidden`}>
                  <div className="flex items-start gap-3 min-w-0">
                    <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={22} />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-amber-800 dark:text-amber-400 mb-1 leading-tight flex items-center gap-2">
                        <span>Atenção: Documentos Vinculados no Portal</span>
                        {hasAnyReadDoc && (
                          <span className="text-[10px] bg-rose-500 text-white px-2 py-0.5 rounded-full font-black tracking-normal">
                            DOCUMENTO JÁ LIDO
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-amber-700 dark:text-amber-300 mb-3 break-words leading-relaxed">
                        Esta tarefa possui comprovantes já entregues ao portal do cliente. O que você deseja fazer com eles ao reabrir a tarefa?
                      </p>
                      
                      <div className="bg-white/70 dark:bg-black/30 glass-card-inset rounded-lg p-2 flex flex-col gap-2 min-w-0 border border-amber-200/50 dark:border-amber-800/40">
                        {displayDocs.map((file, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs bg-white dark:bg-slate-800 glass-chat-item p-2.5 rounded-lg border border-amber-100 dark:border-amber-800/50 shadow-xs gap-2 min-w-0">
                            <Tooltip content={file.name} position="top" className="min-w-0 flex-1">
                              <span className="font-medium text-slate-700 dark:text-slate-300 truncate block">
                                {file.name}
                              </span>
                            </Tooltip>
                            {file.status === 'Lido' ? (
                              <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500 text-white uppercase tracking-tighter shadow-2xs">
                                LIDO PELO CLIENTE
                              </span>
                            ) : (
                              <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-amber-500 text-white uppercase tracking-tighter shadow-2xs">
                                NÃO LIDO
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {hasAnyReadDoc && (
                        <p className="mt-2 text-[11px] text-amber-900 dark:text-amber-200 font-medium bg-amber-100/70 dark:bg-amber-950/60 p-2 rounded-lg border border-amber-200 dark:border-amber-800/60">
                          ⚠️ <strong>Aviso importante:</strong> Um ou mais documentos já foram visualizados pelo cliente no Portal. Caso opte por excluir, um registro detalhado da data da primeira visualização será mantido no livro imutável de auditoria.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Comparativo de Ações */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 glass-card-inset rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-1">
                    <p className="font-bold text-slate-800 dark:text-slate-200">Reabrir e Manter</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      A tarefa volta ao status selecionado, mas os comprovantes permanecem ativos e disponíveis para o cliente no Portal.
                    </p>
                  </div>
                  <div className="p-3 bg-rose-50/50 dark:bg-rose-950/20 rounded-xl border border-rose-200/60 dark:border-rose-900/40 space-y-1">
                    <p className="font-bold text-rose-700 dark:text-rose-300">Reabrir e Excluir</p>
                    <p className="text-[11px] text-rose-600/90 dark:text-rose-400/90 leading-relaxed">
                      Os arquivos são removidos da Área do Cliente e do servidor físico, gerando protocolo auditado de exclusão.
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </Modal>

      {/* Delete Task Modal */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setTaskToDelete(null);
        }}
        title="Excluir Tarefa"
        size={taskToDelete?.attachments && taskToDelete.attachments.length > 0 ? "lg" : "md"}
        footer={
          taskToDelete?.attachments && taskToDelete.attachments.length > 0 ? (
            <div className="flex flex-col-reverse sm:flex-row justify-between w-full gap-2">
              <Button variant="ghost" onClick={() => setDeleteModalOpen(false)}>Cancelar</Button>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button onClick={() => executeDeleteWithChoice(false)} className="bg-slate-700 hover:bg-slate-800 text-white whitespace-normal h-auto py-2 text-center">Excluir Tarefa e Manter Documento</Button>
                <Button variant="danger" onClick={() => executeDeleteWithChoice(true)} className="whitespace-normal h-auto py-2 text-center">Excluir Tarefa e Documentos</Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end w-full gap-2">
              <Button variant="ghost" onClick={() => setDeleteModalOpen(false)}>Cancelar</Button>
              <Button variant="danger" onClick={() => executeDeleteWithChoice(true)}>Confirmar Exclusão</Button>
            </div>
          )
        }
      >
        <div className="space-y-4 min-w-0">
          {taskToDelete?.attachments && taskToDelete.attachments.length > 0 ? (
            <>
               <div className="p-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-xl min-w-0 overflow-hidden">
                 <div className="flex items-start gap-3 min-w-0">
                   <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={22} />
                   <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-red-800 dark:text-red-400 mb-1 leading-tight">Atenção: Documentos Vinculados</h4>
                      <p className="text-sm text-red-700 dark:text-red-300 mb-3 break-words leading-relaxed">
                        Aviso: Esta tarefa possui documentos enviados ao portal do cliente. Deseja limpá-los do portal também?
                      </p>
                      
                      <div className="bg-white/60 dark:bg-black/20 rounded-lg p-2 flex flex-col gap-2 min-w-0">
                        {taskToDelete.attachments.map((file, idx) => {
                          const docStatus = deleteModalDocsStatus.find(d => d.name === file.name)?.status || 'Pendente';
                          return (
                            <div key={idx} className="flex items-center justify-between text-xs bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-red-100 dark:border-red-800/50 shadow-sm gap-2 min-w-0">
                              <span className="font-medium text-slate-700 dark:text-slate-300 truncate min-w-0 flex-1" title={file.name}>{file.name}</span>
                              {docStatus === 'Lido' ? (
                                <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500 text-white uppercase tracking-tighter">LIDO</span>
                              ) : (
                                <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-amber-500 text-white uppercase tracking-tighter">NÃO LIDO</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                   </div>
                 </div>
               </div>
               
               <div className="text-sm text-slate-600 dark:text-slate-300 ml-1">
                 <ul className="list-disc pl-5 space-y-2.5 leading-relaxed">
                   <li><strong>Excluir Tarefa e Manter Documento:</strong> A tarefa some, mas o documento continuará perfeitamente acessível ao cliente no Portal.</li>
                   <li><strong>Excluir Tarefa e Documentos:</strong> A tarefa some, e o arquivo será apagado fisicamente do Portal.</li>
                 </ul>
               </div>
            </>
          ) : (
            <p className="text-slate-600 dark:text-slate-300 text-sm">
              Tem certeza que deseja excluir permanentemente esta tarefa?
            </p>
          )}
        </div>
      </Modal>

      {/* Conclude Task Modal */}
      <Modal
        isOpen={concludeModalOpen}
        onClose={() => {
          if (!isConcludingTask) {
            setConcludeModalOpen(false);
            setConcludeStage('idle');
            setConcludeProgress(0);
            setConcludeFiles([]);
            setConcludeErrorMessage(null);
            setConcludeSuccessData(null);
            setSelectedTaskForConclude(null);
          }
        }}
        title={
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            {concludeStage === 'completed' ? (
              <CheckCircle2 size={20} className="text-emerald-500" />
            ) : concludeStage === 'error' ? (
              <AlertCircle size={20} className="text-rose-500" />
            ) : (
              <FileCheck2 size={20} className="text-indigo-600 dark:text-indigo-400" />
            )}
            <span className="font-bold text-sm sm:text-base">
              {concludeFiles.length > 0 && !concludeSendToClient ? 'Concluir Tarefa & Anexo Interno' : 'Concluir Tarefa & Entrega ao Cliente'}
            </span>
          </div>
        }
        footer={
          concludeStage === 'completed' ? (
            <div className="flex items-center justify-end w-full">
              <Button 
                variant="primary" 
                onClick={() => {
                  setConcludeModalOpen(false);
                  setConcludeStage('idle');
                  setConcludeProgress(0);
                  setConcludeFiles([]);
                  setConcludeErrorMessage(null);
                  setConcludeSuccessData(null);
                  setSelectedTaskForConclude(null);
                }}
                className="w-full sm:w-auto px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <CheckCircle2 size={16} />
                <span>Finalizar e Fechar</span>
              </Button>
            </div>
          ) : concludeStage === 'error' ? (
            <div className="flex items-center justify-between w-full gap-2">
              <Button 
                variant="ghost" 
                onClick={() => {
                  setConcludeModalOpen(false);
                  setConcludeStage('idle');
                  setConcludeProgress(0);
                  setConcludeFiles([]);
                  setConcludeErrorMessage(null);
                  setSelectedTaskForConclude(null);
                }}
              >
                Cancelar
              </Button>
              <Button 
                variant="primary" 
                onClick={handleConcludeTask}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <RotateCcw size={15} />
                <span>Tentar Novamente</span>
              </Button>
            </div>
          ) : isConcludingTask ? (
            <div className="flex items-center justify-between w-full text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-indigo-500 shrink-0" />
                <span>Validando no banco de dados e gravando com segurança...</span>
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full gap-2">
              <Button 
                variant="ghost" 
                onClick={() => setConcludeModalOpen(false)}
                disabled={isConcludingTask}
              >
                Cancelar
              </Button>
              <Button 
                variant="success" 
                onClick={handleConcludeTask}
                loading={isConcludingTask}
                disabled={isConcludingTask || (tasks.find(t => t.id === selectedTaskForConclude)?.workflows?.some(wf => wf.is_mandatory && !wf.is_completed) ?? false)}
                className="flex items-center gap-1.5 shadow-sm font-semibold"
              >
                <CheckCircle2 size={16} />
                <span>{concludeFiles.length > 0 && !concludeSendToClient ? 'Concluir com Anexo Interno' : 'Confirmar Conclusão'}</span>
              </Button>
            </div>
          )
        }
      >
        <div className="space-y-4">
          {/* ESTADO 1: SUCESSO CONFIRMADO */}
          {concludeStage === 'completed' && (
            <div className="py-2 space-y-4 text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-md">
                <CheckCircle2 size={36} className="stroke-[2.5]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {concludeSuccessData && concludeSuccessData.fileCount > 0 
                    ? (concludeSuccessData.sentToPortal !== false
                        ? 'Documentos Entregues com Sucesso!' 
                        : 'Tarefa Concluída & Recibos Arquivados!')
                    : 'Tarefa Concluída com Sucesso!'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  {concludeSuccessData && concludeSuccessData.fileCount > 0
                    ? (concludeSuccessData.sentToPortal !== false
                        ? 'Os comprovantes foram salvos no servidor seguro e já estão ativos e auditados na Área do Cliente.'
                        : 'Os arquivos foram salvos como anexos internos da tarefa com sucesso e NÃO estão visíveis para o cliente.')
                    : 'A tarefa foi marcada como concluída e os registros foram atualizados no sistema.'}
                </p>
              </div>

              {concludeSuccessData && concludeSuccessData.fileCount > 0 && (
                <div className="bg-slate-50 dark:bg-slate-800/60 glass-card-inset border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 text-left text-xs space-y-2 max-w-md mx-auto">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Cliente Destinatário:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[210px]">
                      {concludeSuccessData.clientName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Competência:</span>
                    <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                      {concludeSuccessData.competence}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/50">
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 mb-1.5">
                      <CheckCircle2 size={13} />
                      {concludeSuccessData.sentToPortal !== false
                        ? `${concludeSuccessData.fileCount} comprovante(s) confirmado(s) no Portal:`
                        : `${concludeSuccessData.fileCount} comprovante(s) arquivado(s) internamente na tarefa:`}
                    </span>
                    <ul className="space-y-1 pl-1">
                      {concludeSuccessData.files.map((fname, idx) => (
                        <li key={idx} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5 truncate">
                          <FileText size={12} className="text-indigo-500 shrink-0" />
                          <span className="truncate">{fname}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ESTADO 2: ERRO NO PROCESSAMENTO */}
          {concludeStage === 'error' && (
            <div className="py-1 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-start gap-3.5 p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-rose-700 dark:text-rose-300">
                <AlertCircle size={22} className="text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-sm text-rose-950 dark:text-rose-200">Falha no Envio do Documento</p>
                  <p className="text-rose-800 dark:text-rose-300 leading-relaxed">
                    {concludeErrorMessage || 'Ocorreu um erro inesperado durante o processamento do envio.'}
                  </p>
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium pt-1">
                    A tarefa não foi marcada como concluída para evitar inconsistências. Seus arquivos selecionados foram preservados para você tentar novamente.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ESTADO 3: BARRA DE PROGRESSO & PIPELINE (EM PROCESSAMENTO) */}
          {isConcludingTask && (
            <div className="space-y-4 py-1 animate-in fade-in duration-200">
              {/* Header com percentual */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
                    Processando Envio & Conclusão
                  </span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                    {concludeProgress}%
                  </span>
                </div>

                {/* Barra com Gradiente */}
                <div className="w-full bg-slate-100 dark:bg-slate-800 glass-card-inset h-2.5 rounded-full overflow-hidden border border-slate-200/60 dark:border-slate-700/60">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 transition-all duration-300 ease-out rounded-full shadow-xs"
                    style={{ width: `${concludeProgress}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {concludeStatusMessage || 'Aguarde um momento...'}
                </p>
              </div>

              {/* Stepper Pipeline de Validação */}
              <div className="bg-slate-50 dark:bg-slate-900/60 glass-card-inset border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  Auditoria de Etapas
                </span>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    {concludeProgress >= 25 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : concludeStage === 'validating' || concludeStage === 'compressing' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${concludeProgress >= 25 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      1. Validação dos dados cadastrais e otimização
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {concludeProgress >= 65 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : concludeStage === 'uploading' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${concludeProgress >= 65 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      2. Upload seguro para o servidor de documentos
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {concludeProgress >= 85 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : concludeStage === 'registering' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${concludeProgress >= 85 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      {concludeSendToClient 
                        ? '3. Publicação e vinculação na Área do Cliente' 
                        : '3. Arquivamento seguro no registro da tarefa'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {concludeProgress >= 100 ? (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    ) : concludeStage === 'verifying' ? (
                      <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span className={`text-[11px] ${concludeProgress >= 100 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}>
                      {concludeSendToClient 
                        ? '4. Validação ativa de entrega no Portal & Conclusão' 
                        : '4. Validação do arquivamento & Conclusão da Tarefa'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ESTADO 4: IDLE (FORMULÁRIO INICIAL DE CONFIRMAÇÃO E ANEXOS) */}
          {concludeStage === 'idle' && (
            <div className="space-y-4">
              {(() => {
                const task = tasks.find(t => t.id === selectedTaskForConclude);
                const pendingMandatory = task?.workflows?.filter(wf => wf.is_mandatory && !wf.is_completed) || [];
                if (pendingMandatory.length > 0) {
                  return (
                    <div className="flex items-start gap-3 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-rose-700 dark:text-rose-300 animate-in fade-in duration-200">
                      <AlertCircle size={18} className="text-rose-500 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-1">
                        <p className="font-bold">Atenção: Existem {pendingMandatory.length} workflow(s) obrigatório(s) pendente(s):</p>
                        <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
                          {pendingMandatory.map((wf, idx) => (
                            <li key={idx} className="truncate">{wf.description}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {(() => {
                const task = tasks.find(t => t.id === selectedTaskForConclude);
                if (!task) return null;
                return (
                  <div className="bg-slate-50 dark:bg-slate-900/60 glass-card-inset border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Tarefa:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[220px]">{task.taskName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Cliente:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[220px]">{task.clientName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Competência:</span>
                      <span className="font-mono text-slate-600 dark:text-slate-400">{task.competence}</span>
                    </div>
                  </div>
                );
              })()}

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Você pode anexar guias para o cliente ou comprovantes e recibos de transmissão internos. Ao anexar, escolha se o documento vai para a <strong>Área do Cliente</strong> ou fica como <strong>Anexo Interno</strong> da tarefa.
              </p>

              <div className="space-y-3">
                <input
                  type="file"
                  ref={concludeFileInputRef}
                  disabled={isConcludingTask}
                  onChange={(e) => {
                    if (e.target.files) {
                      setConcludeFiles(prev => [...prev, ...Array.from(e.target.files!)]);
                    }
                  }}
                  className="hidden"
                  multiple
                />

                <div
                  onClick={() => {
                    if (!isConcludingTask) concludeFileInputRef.current?.click();
                  }}
                  className="border-2 border-dashed border-slate-200 dark:border-slate-800 glass-card-inset rounded-xl p-5 flex flex-col items-center justify-center bg-slate-50/50 dark:bg-slate-900/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
                >
                  <Upload size={22} className="text-indigo-500 mb-1.5 group-hover:scale-110 transition-transform" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Clique para anexar comprovantes</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">PDF, PNG, JPG, XML ou Documentos (Opcional)</p>
                </div>

                {concludeFiles.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar pr-1">
                    {concludeFiles.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 bg-white dark:bg-slate-800 glass-chat-item rounded-lg border border-slate-200/80 dark:border-slate-700 shadow-2xs">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <File size={13} className="text-indigo-500 shrink-0" />
                          <div className="flex flex-col truncate">
                            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate max-w-[200px]">{file.name}</span>
                            <span className="text-[9px] text-slate-400 font-mono">{(file.size / 1024).toFixed(1)} KB</span>
                          </div>
                        </div>
                        <Tooltip content="Remover arquivo" position="top">
                          <button
                            onClick={() => setConcludeFiles(files => files.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-500 transition-colors rounded hover:bg-slate-100 dark:hover:bg-slate-700"
                          >
                            <X size={13} />
                          </button>
                        </Tooltip>
                      </div>
                    ))}
                  </div>
                )}

                {/* Card de Configuração de Destino: Área do Cliente vs Anexo Interno */}
                {concludeFiles.length > 0 && (
                  <div className="p-3.5 rounded-xl border transition-all duration-200 animate-in fade-in slide-in-from-top-2 bg-white dark:bg-slate-800/90 glass-chat-item border-slate-200 dark:border-slate-700 shadow-2xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className={`p-2 rounded-lg shrink-0 transition-colors ${
                          concludeSendToClient 
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/40' 
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40'
                        }`}>
                          {concludeSendToClient ? <Send size={18} /> : <Lock size={18} />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              {concludeSendToClient ? 'Enviar para a Área do Cliente' : 'Apenas Anexo Interno da Tarefa'}
                            </span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              concludeSendToClient 
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' 
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                            }`}>
                              {concludeSendToClient ? 'Portal Ativo' : 'Uso Interno'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {concludeSendToClient 
                              ? 'Os arquivos ficarão visíveis para o cliente acessar e baixar no Portal.' 
                              : 'Ideal para recibos de transmissão (SPED, EFD, DCTF). Ficam salvos na tarefa sem expor ao cliente.'}
                          </p>
                        </div>
                      </div>

                      {/* Switch Toggle */}
                      <Tooltip
                        content={concludeSendToClient ? 'Desativar envio para o portal (manter apenas interno)' : 'Ativar envio para a Área do Cliente'}
                        position="top"
                      >
                        <button
                          type="button"
                          onClick={() => setConcludeSendToClient(!concludeSendToClient)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                            concludeSendToClient ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                          role="switch"
                          aria-checked={concludeSendToClient}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              concludeSendToClient ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                )}
              </div>

              {concludeFiles.length > 0 && !concludeSendToClient ? (
                <div className="flex items-center gap-2 p-2.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 rounded-xl text-[11px] text-amber-800 dark:text-amber-300 animate-in fade-in duration-200">
                  <Lock size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Modo Interno Ativo: Os {concludeFiles.length} arquivo(s) serão arquivados exclusivamente na tarefa e NÃO aparecerão no Portal do Cliente.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-2.5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 rounded-xl text-[11px] text-indigo-700 dark:text-indigo-300 animate-in fade-in duration-200">
                  <Info size={15} className="text-indigo-500 shrink-0" />
                  <span>{concludeFiles.length > 0 ? 'Os arquivos anexados serão validados no banco e disponibilizados instantaneamente no Portal do Cliente.' : 'Se anexar arquivos, eles serão auditados e disponibilizados na Área do Cliente.'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>


      {/* Client Edit Modal */}
      <Modal
        isOpen={isClientEditModalOpen}
        onClose={() => setIsClientEditModalOpen(false)}
        size="7xl"
        title="Editar Cliente"
      >
        {selectedClientForDetails && (
          <ClientForm
            onBack={() => {
              setIsClientEditModalOpen(false);
              fetchTasks(); // Refresh to catch any changes
              fetchClients(); // Refresh clients list to update drawer details
            }}
            initialData={selectedClientForDetails}
            userProfile={userProfile}
          />
        )}
      </Modal>

      {/* Client Details Drawer */}
      <ClientDetailsDrawer
        isOpen={isClientDetailsDrawerOpen}
        onClose={() => setIsClientDetailsDrawerOpen(false)}
        client={selectedClientForDetails}
        onEdit={(client) => {
          setIsClientDetailsDrawerOpen(false);
          setSelectedClientForDetails(client);
          setIsClientEditModalOpen(true);
        }}
      />

      {/* Modal de Confirmação de Exclusão de Recorrência */}
      <Modal
        isOpen={showDeleteRecurrenceModal}
        onClose={() => {
          setShowDeleteRecurrenceModal(false);
          setTaskToDelete(null);
        }}
        title="Excluir Tarefa Recorrente"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 rounded-xl mb-2">
            <AlertTriangle className="text-red-500" size={24} />
            <p className="text-sm text-red-800 dark:text-red-200 font-medium leading-relaxed">
              Esta é uma tarefa recorrente. Como você deseja proceder com a exclusão?
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={() => handleConfirmDelete('current')}
              className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all group relative overflow-hidden"
            >
              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 group-hover:bg-white dark:group-hover:bg-slate-700 group-hover:text-red-600 transition-colors">
                <Calendar size={24} />
              </div>
              <div className="text-left flex-1">
                <div className="font-bold text-slate-900 dark:text-white group-hover:text-red-600 transition-colors">Apenas este mês</div>
                <div className="text-xs text-slate-500">Remove somente o lançamento de {taskToDelete?.competence}</div>
              </div>
              <ChevronRight size={20} className="text-slate-300 group-hover:text-red-500 transition-all group-hover:translate-x-1" />
            </button>

            <button
              onClick={() => handleConfirmDelete('future')}
              className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all group relative overflow-hidden"
            >
              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 group-hover:bg-white dark:group-hover:bg-slate-700 group-hover:text-red-600 transition-colors">
                <Trash2 size={24} />
              </div>
              <div className="text-left flex-1">
                <div className="font-bold text-slate-900 dark:text-white group-hover:text-red-600 transition-colors">Este mês e futuros</div>
                <div className="text-xs text-slate-500">Remove esta e todas as tarefas subsequentes vinculadas</div>
              </div>
              <ChevronRight size={20} className="text-slate-300 group-hover:text-red-500 transition-all group-hover:translate-x-1" />
            </button>
          </div>

          <div className="flex justify-center pt-2">
            <button
              onClick={() => {
                setShowDeleteRecurrenceModal(false);
                setTaskToDelete(null);
              }}
              className="px-6 py-2 text-sm font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>
      {/* Tutorials Drawer */}
      {userProfile && (
        <TutorialsDrawer
          isOpen={tutorialsModalOpen}
          onClose={() => setTutorialsModalOpen(false)}
          orgId={userProfile?.org_id}
          userId={userProfile?.id}
          clients={clients}
        />
      )}

      {/* Notification Toast */}
      {notification.show && (
        <Notification
          show={notification.show}
          message={notification.message}
          type={notification.type}
          onClose={() => setNotification(prev => ({ ...prev, show: false }))}
        />
      )}

      {/* FAB: Nova Tarefa (Mobile) */}
      <button
        onClick={handleCreate}
        className="fixed bottom-6 right-6 w-14 h-14 bg-indigo-600 dark:bg-indigo-500 text-white rounded-full shadow-2xl flex items-center justify-center hover:bg-indigo-700 dark:hover:bg-indigo-600 active:scale-95 transition-all z-50 md:hidden border-4 border-white dark:border-slate-900"
        title="Nova Tarefa"
      >
        <Plus size={28} strokeWidth={3} />
      </button>
    </div>
  );
};

