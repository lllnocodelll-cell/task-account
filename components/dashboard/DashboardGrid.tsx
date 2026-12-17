import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Responsive, WidthProvider } from 'react-grid-layout/legacy';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { supabase } from '../../utils/supabaseClient';
import { Settings2, LayoutGrid, X, GripVertical, FolderHeart, ChevronDown, Plus, Trash2, Edit3, Search, CheckSquare, Square } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import { DrawerBackButton } from '../ui/DrawerBackButton';

// Import Widgets
import { StatusByUserWidget } from './widgets/StatusByUserWidget';
import { TopSegmentsWidget } from './widgets/TopSegmentsWidget';
import { UpcomingDeadlinesWidget } from './widgets/UpcomingDeadlinesWidget';
import { TopTasksWidget } from './widgets/TopTasksWidget';
import { DocumentAlertsWidget } from './widgets/DocumentAlertsWidget';
import { ClientStatusWidget } from './widgets/ClientStatusWidget';
import { TaxRegimesWidget } from './widgets/TaxRegimesWidget';
import { LoggedUsersWidget } from './widgets/LoggedUsersWidget';
import { NotifiedExclusionWidget } from './widgets/NotifiedExclusionWidget';
import { CollaboratorsByDeptWidget } from './widgets/CollaboratorsByDeptWidget';
import { UncompletedTasksWidget } from './widgets/UncompletedTasksWidget';
import { MonthlyEvolutionWidget } from './widgets/MonthlyEvolutionWidget';
import { EconomicIndicesWidget } from './widgets/EconomicIndicesWidget';
import { OperationsCalendarWidget } from './widgets/OperationsCalendarWidget';
import { ClientCertificatesWidget } from './widgets/ClientCertificatesWidget';
import { ClientLicensesWidget } from './widgets/ClientLicensesWidget';
import { CollaboratorPerformanceWidget } from './widgets/CollaboratorPerformanceWidget';
import { ClientTimeSpentWidget } from './widgets/ClientTimeSpentWidget';
import { NotesWidget } from './widgets/NotesWidget';
import { DocumentAuditWidget } from './widgets/DocumentAuditWidget';
import { SupportAttendanceWidget } from './widgets/SupportAttendanceWidget';
import { NfseOverviewWidget } from './widgets/NfseOverviewWidget';

const ResponsiveGridLayout = WidthProvider(Responsive);

// Registro de todos os widgets disponíveis
export const WIDGET_REGISTRY: Record<string, { name: string, component: React.FC<any>, defaultLayout: any }> = {
    collaboratorPerformance: {
        name: 'DESEMPENHO POR COLABORADOR',
        component: CollaboratorPerformanceWidget,
        defaultLayout: { i: 'collaboratorPerformance', x: 0, y: 0, w: 12, h: 9, minW: 4, minH: 6 }
    },
    clientTimeSpent: {
        name: 'TEMPO POR CLIENTE E TAREFA',
        component: ClientTimeSpentWidget,
        defaultLayout: { i: 'clientTimeSpent', x: 0, y: 9, w: 12, h: 9, minW: 4, minH: 6 }
    },
    topSegments: {
        name: 'RANKING SEGMENTOS',
        component: TopSegmentsWidget,
        defaultLayout: { i: 'topSegments', x: 0, y: 9, w: 4, h: 9, minW: 3, minH: 6 }
    },
    statusByUser: {
        name: 'MONITOR OPERAÇÃO',
        component: StatusByUserWidget,
        defaultLayout: { i: 'statusByUser', x: 4, y: 9, w: 5, h: 9, minW: 4, minH: 6 }
    },
    upcomingDeadlines: {
        name: 'PRÓXIMOS VENCIMENTOS',
        component: UpcomingDeadlinesWidget,
        defaultLayout: { i: 'upcomingDeadlines', x: 0, y: 18, w: 4, h: 7, minW: 3, minH: 5 }
    },
    topTasks: {
        name: 'RANKING TAREFAS',
        component: TopTasksWidget,
        defaultLayout: { i: 'topTasks', x: 4, y: 18, w: 4, h: 7, minW: 3, minH: 5 }
    },
    documentAlerts: {
        name: 'ALERTAS DE DOCUMENTOS',
        component: DocumentAlertsWidget,
        defaultLayout: { i: 'documentAlerts', x: 8, y: 18, w: 4, h: 7, minW: 3, minH: 4 }
    },
    clientStatus: {
        name: 'CARTEIRA DE CLIENTES',
        component: ClientStatusWidget,
        defaultLayout: { i: 'clientStatus', x: 0, y: 25, w: 6, h: 8, minW: 3, minH: 6 }
    },
    taxRegimes: {
        name: 'MONITOR REGIMES',
        component: TaxRegimesWidget,
        defaultLayout: { i: 'taxRegimes', x: 3, y: 25, w: 4, h: 7, minW: 3, minH: 4 }
    },
    loggedUsers: {
        name: 'USUÁRIOS ONLINE',
        component: LoggedUsersWidget,
        defaultLayout: { i: 'loggedUsers', x: 7, y: 25, w: 5, h: 7, minW: 3, minH: 4 }
    },
    notifiedExclusion: {
        name: 'EXCLUSÃO SIMPLES',
        component: NotifiedExclusionWidget,
        defaultLayout: { i: 'notifiedExclusion', x: 0, y: 32, w: 4, h: 6, minW: 3, minH: 4 }
    },
    collaboratorsByDept: {
        name: 'COLABORADOR POR SETOR',
        component: CollaboratorsByDeptWidget,
        defaultLayout: { i: 'collaboratorsByDept', x: 4, y: 32, w: 4, h: 6, minW: 3, minH: 4 }
    },
    uncompletedTasks: {
        name: 'TAREFAS PENDENTES',
        component: UncompletedTasksWidget,
        defaultLayout: { i: 'uncompletedTasks', x: 8, y: 32, w: 4, h: 7, minW: 3, minH: 5 }
    },
    monthlyEvolution: {
        name: 'EVOLUÇÃO MENSAL',
        component: MonthlyEvolutionWidget,
        defaultLayout: { i: 'monthlyEvolution', x: 0, y: 39, w: 12, h: 9, minW: 4, minH: 6 }
    },
    economicIndices: {
        name: 'ÍNDICES ECONÔMICOS',
        component: EconomicIndicesWidget,
        defaultLayout: { i: 'economicIndices', x: 0, y: 48, w: 6, h: 7, minW: 4, minH: 5 }
    },
    operationsCalendar: {
        name: 'CALENDÁRIO OPERACIONAL',
        component: OperationsCalendarWidget,
        defaultLayout: { i: 'operationsCalendar', x: 0, y: 55, w: 3, h: 10, minW: 3, minH: 7 }
    },
    clientCertificates: {
        name: 'VENCIMENTO CERTIFICADOS',
        component: ClientCertificatesWidget,
        defaultLayout: { i: 'clientCertificates', x: 0, y: 65, w: 6, h: 7, minW: 3, minH: 5 }
    },
    clientLicenses: {
        name: 'VENCIMENTO LICENÇAS',
        component: ClientLicensesWidget,
        defaultLayout: { i: 'clientLicenses', x: 6, y: 65, w: 6, h: 7, minW: 3, minH: 5 }
    },
    notes: {
        name: 'ANOTAÇÕES',
        component: NotesWidget,
        defaultLayout: { i: 'notes', x: 0, y: 72, w: 6, h: 8, minW: 3, minH: 5 }
    },
    documentAudit: {
        name: 'AUDITORIA DE DOCUMENTOS',
        component: DocumentAuditWidget,
        defaultLayout: { i: 'documentAudit', x: 8, y: 18, w: 4, h: 7, minW: 3, minH: 5 }
    },
    supportAttendance: {
        name: 'TEMPO DE ATENDIMENTO (CHAT)',
        component: SupportAttendanceWidget,
        defaultLayout: { i: 'supportAttendance', x: 0, y: 18, w: 6, h: 8, minW: 4, minH: 6 }
    },
    nfseOverview: {
        name: 'CONTROLE DE NFS-e & FRANQUIAS',
        component: NfseOverviewWidget,
        defaultLayout: { i: 'nfseOverview', x: 0, y: 80, w: 12, h: 10, minW: 4, minH: 6 }
    }
};

const DEFAULT_ACTIVE_WIDGETS = [
    'collaboratorPerformance', 'clientTimeSpent', 'supportAttendance', 'nfseOverview', 'topSegments', 'statusByUser', 'monthlyEvolution',
    'upcomingDeadlines', 'topTasks', 'documentAlerts', 'documentAudit',
    'clientStatus', 'taxRegimes', 'loggedUsers',
    'notifiedExclusion', 'collaboratorsByDept', 'uncompletedTasks', 'economicIndices', 'operationsCalendar',
    'clientCertificates', 'clientLicenses', 'notes'
];

export const BREAKPOINT_COLS = { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 } as const;
export type Breakpoint = keyof typeof BREAKPOINT_COLS;
export const ALL_BREAKPOINTS: Breakpoint[] = ['lg', 'md', 'sm', 'xs', 'xxs'];

export const buildBreakpointLayout = (
    bp: Breakpoint,
    widgetIds: string[],
    existingBpLayout: any[] = []
): any[] => {
    const bpCols = BREAKPOINT_COLS[bp];
    const existingMap = new Map<string, any>();
    if (Array.isArray(existingBpLayout)) {
        existingBpLayout.forEach(item => {
            if (item && item.i) {
                existingMap.set(item.i, item);
            }
        });
    }

    if (bp === 'xxs' || bp === 'xs') {
        // No celular (xxs: 2 colunas, xs: 4 colunas):
        // Todos os widgets recebem largura total (w = bpCols), x = 0, e são empilhados sequencialmente sem colisão
        let currentY = 0;
        return widgetIds.map(id => {
            const def = WIDGET_REGISTRY[id]?.defaultLayout || { w: bpCols, h: 6, minH: 4 };
            const existing = existingMap.get(id);
            const h = existing?.h ? Math.max(existing.h, def.minH || 4) : (def.h || 6);
            const item = {
                i: id,
                x: 0,
                y: currentY,
                w: bpCols,
                h: h,
                minW: bpCols,
                maxW: bpCols,
                minH: def.minH || 4
            };
            currentY += h;
            return item;
        });
    }

    if (bp === 'sm') {
        // Em tablet pequeno (sm: 6 colunas):
        let currentX = 0;
        let currentY = 0;
        let rowMaxH = 0;
        return widgetIds.map(id => {
            const def = WIDGET_REGISTRY[id]?.defaultLayout || { w: 6, h: 6, minH: 4 };
            const existing = existingMap.get(id);
            const targetW = Math.min(existing?.w || def.w || 6, 6);
            const targetH = Math.max(existing?.h || def.h || 6, def.minH || 4);

            if (currentX + targetW > 6) {
                currentX = 0;
                currentY += rowMaxH;
                rowMaxH = 0;
            }

            const item = {
                i: id,
                x: currentX,
                y: currentY,
                w: targetW,
                h: targetH,
                minW: Math.min(def.minW || 3, 6),
                minH: def.minH || 4
            };

            currentX += targetW;
            if (targetH > rowMaxH) rowMaxH = targetH;
            return item;
        });
    }

    // Para lg (12 colunas) e md (10 colunas):
    let maxY = 0;
    const result: any[] = [];

    // Primeiro, os que já têm layout existente válido
    widgetIds.forEach(id => {
        const def = WIDGET_REGISTRY[id]?.defaultLayout;
        if (!def) return;

        const existing = existingMap.get(id);
        if (existing) {
            const w = Math.min(existing.w, bpCols);
            const x = Math.min(existing.x, bpCols - w);
            result.push({
                ...def,
                ...existing,
                x,
                w
            });
            if (existing.y + existing.h > maxY) {
                maxY = existing.y + existing.h;
            }
        }
    });

    // Em seguida, os novos itens ativados
    widgetIds.forEach(id => {
        const def = WIDGET_REGISTRY[id]?.defaultLayout;
        if (!def) return;

        if (!existingMap.has(id)) {
            const w = Math.min(def.w, bpCols);
            result.push({
                ...def,
                x: 0,
                y: maxY,
                w: w,
                h: def.h
            });
            maxY += def.h;
        }
    });

    return result;
};

export const ensureAllBreakpoints = (
    widgetIds: string[],
    existingLayouts: { [key: string]: any[] } = {}
): { [key: string]: any[] } => {
    const result: { [key: string]: any[] } = {};
    ALL_BREAKPOINTS.forEach(bp => {
        result[bp] = buildBreakpointLayout(bp, widgetIds, existingLayouts?.[bp]);
    });
    return result;
};

interface DashboardGridProps {
    userId: string;
    role: string;
    orgId?: string;
}

export const DashboardGrid: React.FC<DashboardGridProps> = ({ userId, role, orgId }) => {
    // Cenários de widgets
    const [scenarios, setScenarios] = useState<Record<string, { widgets: string[], layout: { [key: string]: any[] } }>>({
        "Principal": { widgets: [], layout: { lg: [], md: [], sm: [], xs: [], xxs: [] } }
    });
    const [activeScenario, setActiveScenario] = useState<string>("Principal");
    
    // UI control
    const [loading, setLoading] = useState(true);
    const [showMenu, setShowMenu] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [showNewScenarioModal, setShowNewScenarioModal] = useState(false);
    const [showRenameModal, setShowRenameModal] = useState(false);
    const [newScenarioName, setNewScenarioName] = useState("");
    const [renameScenarioName, setRenameScenarioName] = useState("");

    const scenarioDropdownRef = useRef<HTMLDivElement>(null);

    const OPERACIONAL_ALLOWED_WIDGETS = [
        'clientTimeSpent', 'nfseOverview', 'upcomingDeadlines', 'documentAlerts', 'documentAudit', 'taxRegimes', 
        'topTasks', 'uncompletedTasks', 'clientStatus', 
        'notifiedExclusion', 'topSegments', 'monthlyEvolution', 'economicIndices', 'operationsCalendar',
        'clientCertificates', 'clientLicenses', 'notes'
    ];

    const allWidgets = Object.keys(WIDGET_REGISTRY).filter(id => 
        role === 'gestor' || OPERACIONAL_ALLOWED_WIDGETS.includes(id)
    );

    const defaultWidgetsForRole = role === 'gestor' 
        ? DEFAULT_ACTIVE_WIDGETS 
        : DEFAULT_ACTIVE_WIDGETS.filter(id => OPERACIONAL_ALLOWED_WIDGETS.includes(id));

    const [isMobile, setIsMobile] = useState<boolean>(() => {
        if (typeof window !== 'undefined') {
            return window.innerWidth < 768;
        }
        return false;
    });

    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 768);
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    // Computar activeWidgets e layouts seguros do cenário ativo atual
    const currentScenario = scenarios[activeScenario] || { widgets: [], layout: { lg: [], md: [], sm: [], xs: [], xxs: [] } };
    const activeWidgets = currentScenario.widgets;
    const safeLayouts = React.useMemo(() => {
        return ensureAllBreakpoints(activeWidgets, currentScenario.layout);
    }, [activeWidgets, currentScenario.layout]);

    // Fechar dropdown de cenários ao clicar fora
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (scenarioDropdownRef.current && !scenarioDropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Carregar configurações do Supabase
    useEffect(() => {
        const loadConfig = async () => {
            try {
                const { data, error } = await supabase
                    .from('user_dashboard_configs')
                    .select('layout, widgets')
                    .eq('user_id', userId)
                    .maybeSingle();

                if (error) throw error;

                if (data) {
                    const validWidgets = ((data.widgets as string[]) || defaultWidgetsForRole).filter((id: string) => 
                        role === 'gestor' || OPERACIONAL_ALLOWED_WIDGETS.includes(id)
                    );
                    
                    let loadedScenarios: Record<string, { widgets: string[], layout: { [key: string]: any[] } }> = {};
                    let loadedActiveScenario = "Principal";

                    if (data.layout) {
                        const rawLayout = data.layout as any;
                        if (rawLayout.activeScenario && rawLayout.scenarios) {
                            // Formato novo de múltiplos cenários
                            loadedActiveScenario = rawLayout.activeScenario;
                            Object.keys(rawLayout.scenarios).forEach(name => {
                                const sc = rawLayout.scenarios[name];
                                const scWidgets = (sc.widgets as string[] || []).filter(id => 
                                    role === 'gestor' || OPERACIONAL_ALLOWED_WIDGETS.includes(id)
                                );
                                
                                const scLayout: { [key: string]: any[] } = {};
                                if (sc.layout && typeof sc.layout === 'object' && !Array.isArray(sc.layout)) {
                                    Object.keys(sc.layout).forEach(bp => {
                                        if (Array.isArray(sc.layout[bp])) {
                                            scLayout[bp] = sc.layout[bp].filter(l => scWidgets.includes(l.i));
                                        }
                                    });
                                } else if (Array.isArray(sc.layout)) {
                                    scLayout.lg = sc.layout.filter(l => scWidgets.includes(l.i));
                                }

                                loadedScenarios[name] = {
                                    widgets: scWidgets,
                                    layout: ensureAllBreakpoints(scWidgets, scLayout)
                                };
                            });
                        } else {
                            // Formato antigo: converter para cenário "Principal"
                            let loadedLayouts: { [key: string]: any[] } = { lg: [] };
                            if (Array.isArray(rawLayout)) {
                                const validLg = rawLayout.filter((l: any) => validWidgets.includes(l.i));
                                loadedLayouts = { lg: validLg };
                            } else if (typeof rawLayout === 'object') {
                                Object.keys(rawLayout).forEach(breakpoint => {
                                    if (Array.isArray(rawLayout[breakpoint])) {
                                        loadedLayouts[breakpoint] = rawLayout[breakpoint].filter((l: any) => 
                                            validWidgets.includes(l.i)
                                        );
                                    }
                                });
                            }
                            
                            loadedScenarios = {
                                "Principal": {
                                    widgets: validWidgets,
                                    layout: ensureAllBreakpoints(validWidgets, loadedLayouts)
                                }
                            };
                            loadedActiveScenario = "Principal";
                        }
                    } else {
                        // Sem layout salvo no banco
                        loadedScenarios = {
                            "Principal": {
                                widgets: defaultWidgetsForRole,
                                layout: ensureAllBreakpoints(defaultWidgetsForRole, {})
                            }
                        };
                        loadedActiveScenario = "Principal";
                    }

                    if (Object.keys(loadedScenarios).length === 0) {
                        loadedScenarios = {
                            "Principal": {
                                widgets: defaultWidgetsForRole,
                                layout: ensureAllBreakpoints(defaultWidgetsForRole, {})
                            }
                        };
                        loadedActiveScenario = "Principal";
                    }

                    setScenarios(loadedScenarios);
                    setActiveScenario(loadedActiveScenario);
                } else {
                    // Sem dados salvos
                    const initialLayouts = ensureAllBreakpoints(defaultWidgetsForRole, {});
                    const initialScenarios = {
                        "Principal": {
                            widgets: defaultWidgetsForRole,
                            layout: initialLayouts
                        }
                    };
                    setScenarios(initialScenarios);
                    setActiveScenario("Principal");

                    // Salva padrão assincronamente
                    await supabase.from('user_dashboard_configs').insert({
                        user_id: userId,
                        layout: { activeScenario: "Principal", scenarios: initialScenarios } as any,
                        widgets: defaultWidgetsForRole
                    });
                }
            } catch (err) {
                console.error("Erro ao carregar configs do dash:", err);
            } finally {
                setLoading(false);
            }
        };

        if (userId) {
            loadConfig();
        }
    }, [userId, role]);

    const saveScenarios = async (
        allScenarios: Record<string, { widgets: string[], layout: { [key: string]: any[] } }>,
        activeName: string
    ) => {
        try {
            await supabase
                .from('user_dashboard_configs')
                .upsert({
                    user_id: userId,
                    layout: { activeScenario: activeName, scenarios: allScenarios } as any,
                    widgets: allScenarios[activeName]?.widgets || [],
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id' });
        } catch (err) {
            console.error("Erro ao salvar cenários:", err);
        }
    };

    const onLayoutChange = (currentLayout: any[], allLayouts: { [key: string]: any[] }) => {
        const mergedLayouts = {
            ...safeLayouts,
            ...allLayouts
        };
        const safeAllLayouts = ensureAllBreakpoints(activeWidgets, mergedLayouts);

        const updatedScenarios = {
            ...scenarios,
            [activeScenario]: {
                ...scenarios[activeScenario],
                layout: safeAllLayouts
            }
        };
        setScenarios(updatedScenarios);
        saveScenarios(updatedScenarios, activeScenario);
    };

    const toggleWidget = (id: string) => {
        const currentScenario = scenarios[activeScenario];
        if (!currentScenario) return;

        let newWidgets: string[];
        if (currentScenario.widgets.includes(id)) {
            newWidgets = currentScenario.widgets.filter(w => w !== id);
        } else {
            newWidgets = [...currentScenario.widgets, id];
        }

        const newLayouts = ensureAllBreakpoints(newWidgets, currentScenario.layout);

        const updatedScenarios = {
            ...scenarios,
            [activeScenario]: {
                widgets: newWidgets,
                layout: newLayouts
            }
        };
        setScenarios(updatedScenarios);
        saveScenarios(updatedScenarios, activeScenario);
    };

    const toggleAllWidgets = (selectAll?: boolean) => {
        const currentScenario = scenarios[activeScenario];
        if (!currentScenario) return;

        const areAllSelected = allWidgets.every(id => currentScenario.widgets.includes(id));
        const shouldSelectAll = typeof selectAll === 'boolean' ? selectAll : !areAllSelected;

        let newWidgets: string[];
        let newLayouts: { [key: string]: any[] } = {};

        if (shouldSelectAll) {
            let orderedWidgets = [...allWidgets];
            try {
                const savedOrder = localStorage.getItem('widget_manager_drawer_order');
                if (savedOrder) {
                    const parsed = JSON.parse(savedOrder);
                    if (Array.isArray(parsed)) {
                        orderedWidgets.sort((a, b) => {
                            const idxA = parsed.indexOf(a);
                            const idxB = parsed.indexOf(b);
                            return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
                        });
                    }
                }
            } catch (e) {
                // fallback
            }

            newWidgets = orderedWidgets;
            newLayouts = ensureAllBreakpoints(newWidgets, currentScenario.layout);
        } else {
            newWidgets = [];
            newLayouts = { lg: [], md: [], sm: [], xs: [], xxs: [] };
        }

        const updatedScenarios = {
            ...scenarios,
            [activeScenario]: {
                widgets: newWidgets,
                layout: newLayouts
            }
        };
        setScenarios(updatedScenarios);
        saveScenarios(updatedScenarios, activeScenario);
    };

    const handleReorderWidgets = (newOrder: string[]) => {
        const currentScenario = scenarios[activeScenario];
        if (!currentScenario) return;

        const reorderedActive = [...currentScenario.widgets].sort((a, b) => {
            const idxA = newOrder.indexOf(a);
            const idxB = newOrder.indexOf(b);
            return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
        });

        const newLayouts = ensureAllBreakpoints(reorderedActive, currentScenario.layout);

        const updatedScenarios = {
            ...scenarios,
            [activeScenario]: {
                widgets: reorderedActive,
                layout: newLayouts
            }
        };
        setScenarios(updatedScenarios);
        saveScenarios(updatedScenarios, activeScenario);
    };

    const handleCreateScenario = () => {
        const name = newScenarioName.trim();
        if (!name || scenarios[name]) return;

        const updatedScenarios = {
            ...scenarios,
            [name]: {
                widgets: [...scenarios[activeScenario].widgets],
                layout: JSON.parse(JSON.stringify(scenarios[activeScenario].layout))
            }
        };

        setScenarios(updatedScenarios);
        setActiveScenario(name);
        setShowNewScenarioModal(false);
        saveScenarios(updatedScenarios, name);
    };

    const handleRenameScenario = () => {
        const newName = renameScenarioName.trim();
        if (!newName || newName === activeScenario || scenarios[newName]) {
            if (newName === activeScenario) setShowRenameModal(false);
            return;
        }

        const updatedScenarios = { ...scenarios };
        updatedScenarios[newName] = updatedScenarios[activeScenario];
        delete updatedScenarios[activeScenario];

        setScenarios(updatedScenarios);
        setActiveScenario(newName);
        setShowRenameModal(false);
        saveScenarios(updatedScenarios, newName);
    };

    const handleDeleteScenario = (nameToDelete: string) => {
        if (Object.keys(scenarios).length <= 1) return;

        const updatedScenarios = { ...scenarios };
        delete updatedScenarios[nameToDelete];

        let nextActive = activeScenario;
        if (activeScenario === nameToDelete) {
            nextActive = Object.keys(updatedScenarios)[0];
        }

        setScenarios(updatedScenarios);
        setActiveScenario(nextActive);
        saveScenarios(updatedScenarios, nextActive);
    };

    if (loading) return <div className="animate-pulse flex space-x-4"><div className="flex-1 space-y-4 py-1"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4"></div></div></div>;

    return (
        <div className="w-full">
            <style>{`
                .react-grid-item .react-resizable-handle {
                    opacity: 0;
                    transition: opacity 0.2s ease-in-out;
                    touch-action: none !important;
                }
                .react-grid-item:hover .react-resizable-handle {
                    opacity: 1;
                }
                .react-grid-item .react-resizable-handle-se {
                    background-image: none !important;
                    display: flex;
                    align-items: flex-end;
                    justify-content: flex-end;
                    padding-right: 6px;
                    padding-bottom: 6px;
                }
                .react-grid-item .react-resizable-handle-se::after {
                    content: '';
                    width: 10px;
                    height: 10px;
                    border-right: 2px solid #94a3b8;
                    border-bottom: 2px solid #94a3b8;
                    border-bottom-right-radius: 2px;
                }
                .dark .react-grid-item .react-resizable-handle-se::after {
                    border-right-color: #64748b;
                    border-bottom-color: #64748b;
                }
                /* Em dispositivos móveis e telas touch: alça sempre visível e área de toque ampliada */
                @media (hover: none), (max-width: 768px) {
                    .react-grid-item .react-resizable-handle {
                        opacity: 0.8 !important;
                    }
                    .react-grid-item .react-resizable-handle-se {
                        width: 32px !important;
                        height: 32px !important;
                        padding-right: 8px !important;
                        padding-bottom: 8px !important;
                    }
                    .react-grid-item .react-resizable-handle-se::after {
                        width: 12px;
                        height: 12px;
                        border-right-width: 2.5px;
                        border-bottom-width: 2.5px;
                    }
                    .react-grid-item .react-resizable-handle-s {
                        height: 18px !important;
                        bottom: 0;
                    }
                }
            `}</style>
            <div className="flex items-center justify-end gap-2 mb-4">
                {/* Seletor de Cenários */}
                <div className="relative" ref={scenarioDropdownRef}>
                    <button
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 bg-white dark:bg-slate-900 glass-control-pill glass-surface-interactive border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm hover:border-indigo-200 dark:hover:border-indigo-900 transition-all focus:outline-none"
                    >
                        <FolderHeart size={16} className="text-indigo-500" />
                        <span>Cenário: <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{activeScenario}</strong></span>
                        <ChevronDown size={14} className={`transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 py-1 overflow-hidden">
                            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 glass-card-inset text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Cenários Disponíveis
                            </div>
                            <div className="max-h-48 overflow-y-auto">
                                {Object.keys(scenarios).map(name => (
                                    <div
                                        key={name}
                                        className={`flex items-center justify-between px-3 py-2 text-xs cursor-pointer transition-colors ${
                                            name === activeScenario
                                                ? 'bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold hover:bg-indigo-50 dark:hover:bg-indigo-500/20'
                                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                                        }`}
                                        onClick={() => {
                                            setActiveScenario(name);
                                            setIsDropdownOpen(false);
                                            saveScenarios(scenarios, name);
                                        }}
                                    >
                                        <span className="truncate pr-2">{name}</span>
                                        {Object.keys(scenarios).length > 1 && (
                                            <Tooltip content="Excluir cenário" position="top">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDeleteScenario(name);
                                                    }}
                                                    className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </Tooltip>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="border-t border-slate-100 dark:border-slate-800/80 pt-1 mt-1">
                                <button
                                    onClick={() => {
                                        setIsDropdownOpen(false);
                                        setShowRenameModal(true);
                                        setRenameScenarioName(activeScenario);
                                    }}
                                    className="flex items-center gap-2 w-full text-left px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                                >
                                    <Edit3 size={14} className="text-slate-400" />
                                    Renomear Cenário
                                </button>
                                <button
                                    onClick={() => {
                                        setIsDropdownOpen(false);
                                        setShowNewScenarioModal(true);
                                        setNewScenarioName("");
                                    }}
                                    className="flex items-center gap-2 w-full text-left px-3 py-2 text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/15 font-semibold transition-colors"
                                >
                                    <Plus size={14} />
                                    Novo Cenário
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <Tooltip content="Configurar Widgets" position="left">
                    <button
                        onClick={() => setShowMenu(true)}
                        className="p-2 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 bg-white dark:bg-slate-900 glass-control-pill glass-surface-interactive border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm hover:border-indigo-200 dark:hover:border-indigo-900 transition-all focus:outline-none"
                    >
                        <Settings2 size={20} />
                    </button>
                </Tooltip>
            </div>

            <ResponsiveGridLayout
                className="layout"
                layouts={safeLayouts}
                breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
                rowHeight={30}
                onLayoutChange={onLayoutChange}
                isDraggable={!isMobile}
                isResizable={true}
                draggableHandle=".drag-handle"
                draggableCancel=".no-drag, button, input, textarea, select, [role='button']"
                resizeHandles={['s', 'w', 'e', 'n', 'sw', 'nw', 'se', 'ne']}
                margin={isMobile ? [8, 12] : [16, 16]}
            >
                {activeWidgets.map(widgetId => {
                    const widgetConfig = WIDGET_REGISTRY[widgetId];
                    if (!widgetConfig) return null;

                    const WidgetComponent = widgetConfig.component;
                    return (
                        <div key={widgetId}>
                            <WidgetComponent onRemove={() => toggleWidget(widgetId)} orgId={orgId || userId} />
                        </div>
                    );
                })}
            </ResponsiveGridLayout>

            {/* Modal para criar novo cenário */}
            {showNewScenarioModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
                    <div className="w-full max-w-sm bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 overflow-hidden">
                        <h3 className="text-xs font-black text-slate-500 dark:text-slate-400 tracking-[0.2em] uppercase mb-4">
                            Criar Novo Cenário
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                            O novo cenário será criado como uma cópia das posições e widgets ativos do cenário atual ("{activeScenario}").
                        </p>
                        <input
                            type="text"
                            value={newScenarioName}
                            onChange={(e) => setNewScenarioName(e.target.value)}
                            placeholder="Nome do cenário (ex: Operação)"
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 glass-chat-field rounded-lg focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 text-slate-800 dark:text-slate-200 mb-6"
                            autoFocus
                        />
                        <div className="flex justify-end gap-2 text-xs font-semibold">
                            <button
                                onClick={() => setShowNewScenarioModal(false)}
                                className="px-4 py-2 border border-slate-200 dark:border-slate-800 glass-control-pill hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleCreateScenario}
                                disabled={!newScenarioName.trim() || !!scenarios[newScenarioName.trim()]}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Criar
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Modal para renomear cenário */}
            {showRenameModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
                    <div className="w-full max-w-sm bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 overflow-hidden">
                        <h3 className="text-xs font-black text-slate-500 dark:text-slate-400 tracking-[0.2em] uppercase mb-4">
                            Renomear Cenário
                        </h3>
                        <input
                            type="text"
                            value={renameScenarioName}
                            onChange={(e) => setRenameScenarioName(e.target.value)}
                            placeholder="Novo nome do cenário"
                            className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 glass-chat-field rounded-lg focus:outline-none focus:border-indigo-500 dark:focus:border-indigo-400 text-slate-800 dark:text-slate-200 mb-6"
                            autoFocus
                        />
                        <div className="flex justify-end gap-2 text-xs font-semibold">
                            <button
                                onClick={() => setShowRenameModal(false)}
                                className="px-4 py-2 border border-slate-200 dark:border-slate-800 glass-control-pill hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleRenameScenario}
                                disabled={!renameScenarioName.trim() || (renameScenarioName.trim() !== activeScenario && !!scenarios[renameScenarioName.trim()])}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Salvar
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
            <WidgetManagerDrawer
                isOpen={showMenu}
                onClose={() => setShowMenu(false)}
                allWidgets={allWidgets}
                activeWidgets={activeWidgets}
                toggleWidget={toggleWidget}
                toggleAllWidgets={toggleAllWidgets}
                onReorder={handleReorderWidgets}
            />
        </div>
    );
};

interface WidgetManagerDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    allWidgets: string[];
    activeWidgets: string[];
    toggleWidget: (id: string) => void;
    toggleAllWidgets: (selectAll?: boolean) => void;
    onReorder?: (newOrder: string[]) => void;
}

const WidgetManagerDrawer: React.FC<WidgetManagerDrawerProps> = ({
    isOpen,
    onClose,
    allWidgets,
    activeWidgets,
    toggleWidget,
    toggleAllWidgets,
    onReorder
}) => {
    const [isVisible, setIsVisible] = useState(false);
    const [shouldRender, setShouldRender] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Estado para a ordem dos widgets
    const [widgetsOrder, setWidgetsOrder] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('widget_manager_drawer_order');
            if (saved) return JSON.parse(saved);
        } catch (e) {
            console.error("Erro ao carregar ordem dos widgets no drawer:", e);
        }
        return allWidgets;
    });

    const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
    const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);
    const [draggableWidgetId, setDraggableWidgetId] = useState<string | null>(null);

    // Sincronizar widgetsOrder se novos widgets forem incluídos
    useEffect(() => {
        if (allWidgets.length > 0) {
            setWidgetsOrder(prev => {
                const missing = allWidgets.filter(w => !prev.includes(w));
                if (missing.length > 0) {
                    const newOrder = [...prev, ...missing];
                    localStorage.setItem('widget_manager_drawer_order', JSON.stringify(newOrder));
                    return newOrder;
                }
                return prev;
            });
        }
    }, [allWidgets]);

    useEffect(() => {
        if (isOpen) {
            setShouldRender(true);
            const timer = setTimeout(() => setIsVisible(true), 10);
            return () => clearTimeout(timer);
        } else {
            setIsVisible(false);
        }
    }, [isOpen]);

    const handleTransitionEnd = () => {
        if (!isVisible) setShouldRender(false);
    };

    const widgetTouchStartRef = useRef<{ id: string; startY: number } | null>(null);
    const widgetTouchOverIdRef = useRef<string | null>(null);
    const widgetScrollRef = useRef<HTMLDivElement>(null);

    const handleTouchStart = (widgetId: string, e: React.TouchEvent) => {
        e.stopPropagation();
        const touch = e.touches[0];
        widgetTouchStartRef.current = { id: widgetId, startY: touch.clientY };
        widgetTouchOverIdRef.current = null;
        setDraggedWidgetId(widgetId);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(30);
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!widgetTouchStartRef.current) return;
        const touch = e.touches[0];
        const el = document.elementFromPoint(touch.clientX, touch.clientY);
        const targetCard = el?.closest('[data-drag-id]');
        const targetId = targetCard?.getAttribute('data-drag-id');

        if (targetId && targetId !== widgetTouchStartRef.current.id) {
            if (widgetTouchOverIdRef.current !== targetId) {
                widgetTouchOverIdRef.current = targetId;
                setDragOverWidgetId(targetId);
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                    navigator.vibrate(15);
                }
            }
        } else if (!targetId) {
            widgetTouchOverIdRef.current = null;
            setDragOverWidgetId(null);
        }

        if (widgetScrollRef.current) {
            const rect = widgetScrollRef.current.getBoundingClientRect();
            const edgeThreshold = 60;
            if (touch.clientY < rect.top + edgeThreshold) {
                widgetScrollRef.current.scrollTop -= 7;
            } else if (touch.clientY > rect.bottom - edgeThreshold) {
                widgetScrollRef.current.scrollTop += 7;
            }
        }
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        e.stopPropagation();
        const draggedId = widgetTouchStartRef.current?.id;
        const targetId = widgetTouchOverIdRef.current;

        if (draggedId && targetId && draggedId !== targetId) {
            const currentOrder = [...widgetsOrder];
            allWidgets.forEach(w => {
                if (!currentOrder.includes(w)) {
                    currentOrder.push(w);
                }
            });
            const fromIndex = currentOrder.indexOf(draggedId);
            const toIndex = currentOrder.indexOf(targetId);
            if (fromIndex !== -1 && toIndex !== -1) {
                const newOrder = [...currentOrder];
                newOrder.splice(fromIndex, 1);
                newOrder.splice(toIndex, 0, draggedId);
                setWidgetsOrder(newOrder);
                localStorage.setItem('widget_manager_drawer_order', JSON.stringify(newOrder));
                onReorder?.(newOrder);
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                    navigator.vibrate(40);
                }
            }
        }

        widgetTouchStartRef.current = null;
        widgetTouchOverIdRef.current = null;
        setDraggedWidgetId(null);
        setDragOverWidgetId(null);
        setDraggableWidgetId(null);
    };

    const getDragProps = (widgetId: string) => {
        return {
            'data-drag-id': widgetId,
            draggable: draggableWidgetId === widgetId,
            onDragStart: (e: React.DragEvent) => {
                setDraggedWidgetId(widgetId);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', widgetId);
            },
            onDragEnd: () => {
                setDraggedWidgetId(null);
                setDragOverWidgetId(null);
                setDraggableWidgetId(null);
            },
            onDragOver: (e: React.DragEvent) => {
                e.preventDefault();
                if (draggedWidgetId && draggedWidgetId !== widgetId) {
                    setDragOverWidgetId(widgetId);
                }
            },
            onDragLeave: () => {
                if (dragOverWidgetId === widgetId) {
                    setDragOverWidgetId(null);
                }
            },
            onDrop: () => {
                if (draggedWidgetId && draggedWidgetId !== widgetId) {
                    const currentOrder = [...widgetsOrder];
                    allWidgets.forEach(w => {
                        if (!currentOrder.includes(w)) {
                            currentOrder.push(w);
                        }
                    });
                    const fromIndex = currentOrder.indexOf(draggedWidgetId);
                    const toIndex = currentOrder.indexOf(widgetId);
                    const newOrder = [...currentOrder];
                    newOrder.splice(fromIndex, 1);
                    newOrder.splice(toIndex, 0, draggedWidgetId);
                    setWidgetsOrder(newOrder);
                    localStorage.setItem('widget_manager_drawer_order', JSON.stringify(newOrder));
                    onReorder?.(newOrder);
                }
                setDraggedWidgetId(null);
                setDragOverWidgetId(null);
                setDraggableWidgetId(null);
            }
        };
    };

    const getWidgetWrapperClass = (widgetId: string, isActive: boolean) => {
        const isDragged = draggedWidgetId === widgetId;
        const isDragOver = dragOverWidgetId === widgetId;
        return `w-full flex items-start justify-between p-4 rounded-xl border transition-all duration-200 select-none ${
            isDragged ? 'opacity-35 border-dashed border-indigo-500 scale-[0.98]' :
            isDragOver ? 'border-indigo-500 scale-[1.01] shadow-md bg-indigo-50/5 dark:bg-indigo-500/5' :
            isActive 
                ? 'glass-chat-item-active border-indigo-200 dark:border-indigo-500/40' 
                : 'bg-white dark:bg-slate-900 glass-chat-item border-slate-200 dark:border-slate-800/80'
        }`;
    };

    const renderDragHandle = (widgetId: string) => (
        <Tooltip content="Arrastar para ordenar" position="top">
            <div
                className="cursor-grab active:cursor-grabbing p-2 sm:p-1.5 text-slate-400 hover:text-indigo-500 rounded transition-colors mr-2 shrink-0 self-center touch-none select-none"
                onMouseDown={() => setDraggableWidgetId(widgetId)}
                onMouseUp={() => setDraggableWidgetId(null)}
                onTouchStart={(e) => handleTouchStart(widgetId, e)}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
            >
                <GripVertical size={16} />
            </div>
        </Tooltip>
    );

    if (!shouldRender) return null;

    // Descrição em português para cada widget
    const getWidgetDescription = (widgetId: string) => {
        switch (widgetId) {
            case 'collaboratorPerformance': return 'Monitore o desempenho por colaborador na execução de tarefas.';
            case 'clientTimeSpent': return 'Monitore o tempo total e médio dedicado por cliente e suas respectivas tarefas.';
            case 'topSegments': return 'Gráfico dos segmentos atendidos com maior representatividade.';
            case 'statusByUser': return 'Monitor em tempo real de tarefas concluídas, pendentes e em andamento por colaborador.';
            case 'upcomingDeadlines': return 'Listagem ordenada com os prazos de obrigações fiscais prestes a vencer.';
            case 'topTasks': return 'Ranking de tarefas com maior volume no período.';
            case 'documentAlerts': return 'Alerta de licenças e certificados digitais próximos do vencimento.';
            case 'clientStatus': return 'Métricas da base de clientes e gráfico de evolução (entradas vs. saídas) com filtro de período.';
            case 'taxRegimes': return 'Consolidado de regimes mais atendidos.';
            case 'loggedUsers': return 'Painel de monitoramento de colaboradores conectados no momento.';
            case 'notifiedExclusion': return 'Monitor de clientes excluídos do simples nacional.';
            case 'collaboratorsByDept': return 'Distribuição de colaboradores por setor.';
            case 'uncompletedTasks': return 'Painel de tarefas pendentes, atrasadas e em andamento por período.';
            case 'monthlyEvolution': return 'Gráfico de evolução mensal de tarefas.';
            case 'economicIndices': return 'Indicadores econômicos: cotação dólar, Selic, IGPM e IPCA.';
            case 'operationsCalendar': return 'Calendário tributário simplificado.';
            case 'clientCertificates': return 'Painel de controle de vencimento de certificado digital.';
            case 'clientLicenses': return 'Painel de controle de vencimento de licenças.';
            case 'notes': return 'Painel de anotações e lembretes importantes.';
            case 'documentAudit': return 'Controle de documentos deletados.';
            case 'supportAttendance': return 'Gerencie o tempo de atendimento.';
            case 'nfseOverview': return 'Controle de NFS-e em produção, franquias contratadas, tomadores e evolução mensal.';
            default: return 'Painel informativo customizável.';
        }
    };

    // Ordenar allWidgets com base no widgetsOrder
    const sortedWidgets = [...allWidgets].sort((a, b) => {
        const indexA = widgetsOrder.indexOf(a);
        const indexB = widgetsOrder.indexOf(b);
        return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
    });

    const filteredWidgets = sortedWidgets.filter(id => {
        const name = WIDGET_REGISTRY[id]?.name || '';
        const desc = getWidgetDescription(id) || '';
        const query = searchQuery.toLowerCase();
        return name.toLowerCase().includes(query) || desc.toLowerCase().includes(query);
    });

    return createPortal(
        <>
            {/* Backdrop */}
            <div 
                className={`fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-[9998] transition-opacity duration-300 ease-in-out ${isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                onClick={onClose}
            />
            
            {/* Drawer */}
            <div 
                onTransitionEnd={handleTransitionEnd}
                className={`fixed inset-y-0 right-0 w-full sm:w-[420px] bg-white/95 dark:bg-slate-900/95 glass-surface backdrop-blur-xl shadow-2xl z-[9999] flex flex-col transition-all duration-300 ease-[cubic-bezier(0.25, 0.1, 0.25, 1)] border-l border-slate-200 dark:border-slate-800 ${isVisible ? 'translate-x-0' : 'translate-x-full'}`}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-slate-200/60 dark:border-slate-800/60 bg-white/50 dark:bg-slate-900/50 glass-card-inset">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white dark:bg-slate-800 glass-control-pill border border-slate-200 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
                            <LayoutGrid size={18} className="text-slate-500 dark:text-slate-400" />
                        </div>
                        <div className="flex flex-col text-left">
                            <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                                Gerenciar Widgets
                            </h1>
                            <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
                        </div>
                    </div>
                    <DrawerBackButton onClick={onClose} />
                </div>

                {/* Content */}
                <div ref={widgetScrollRef} className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed px-1">
                        Ative os widgets que deseja exibir no painel do dashboard.
                    </p>

                    {/* Filtro de Busca */}
                    <div className="relative px-1">
                        <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar widgets pelo nome..."
                            className="w-full pl-8 pr-8 py-1.5 bg-slate-50 dark:bg-slate-800/50 glass-chat-field border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition-all duration-200"
                        />
                        {searchQuery && (
                            <Tooltip content="Limpar busca" position="top" className="absolute right-4 top-1/2 -translate-y-1/2 flex">
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                >
                                    <X size={12} />
                                </button>
                            </Tooltip>
                        )}
                    </div>

                    {/* Ações de Seleção Rápida */}
                    <div className="flex items-center justify-between px-1 py-0.5">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {activeWidgets.length} de {allWidgets.length} ativos
                        </span>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => toggleAllWidgets(true)}
                                disabled={allWidgets.length > 0 && allWidgets.every(id => activeWidgets.includes(id))}
                                className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 glass-control-pill text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1 cursor-pointer"
                            >
                                <CheckSquare size={12} className="text-indigo-500" />
                                Selecionar tudo
                            </button>

                            <button
                                type="button"
                                onClick={() => toggleAllWidgets(false)}
                                disabled={activeWidgets.length === 0}
                                className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 glass-control-pill text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1 cursor-pointer"
                            >
                                <Square size={12} className="text-slate-400" />
                                Desmarcar tudo
                            </button>
                        </div>
                    </div>

                    <div className="space-y-3">
                        {filteredWidgets.length === 0 ? (
                            <div className="text-center py-8 text-xs text-slate-400">
                                Nenhum widget encontrado para "{searchQuery}".
                            </div>
                        ) : filteredWidgets.map(id => {
                            const isActive = activeWidgets.includes(id);

                            return (
                                <div
                                    key={id}
                                    {...getDragProps(id)}
                                    className={getWidgetWrapperClass(id, isActive)}
                                >
                                    {renderDragHandle(id)}
                                    <div 
                                        className="flex-1 flex items-start justify-between cursor-pointer"
                                        onClick={() => toggleWidget(id)}
                                    >
                                        <div className="flex flex-col text-left pr-4">
                                            <span className={`text-[10px] font-black uppercase tracking-wider ${isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                                {WIDGET_REGISTRY[id].name}
                                            </span>
                                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                                                {getWidgetDescription(id)}
                                            </span>
                                        </div>
                                        <div className={`w-10 h-5.5 rounded-full flex items-center transition-colors p-1 shrink-0 mt-0.5 ${isActive ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}`}>
                                            <div className={`w-4 h-4 rounded-full bg-white shadow-sm transform transition-transform ${isActive ? 'translate-x-[18px]' : 'translate-x-0'}`} />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </>,
        document.body
    );
};
