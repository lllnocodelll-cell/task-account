import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-monitor-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface MonitorPage {
  sourcePage: 'documentacao_atual' | 'rtc';
  label: string;
  url: string;
}

interface DiscoveredFile {
  category: string;
  sourcePage: 'documentacao_atual' | 'rtc';
  fileName: string;
  fileUrl: string;
  detectedVersion: string | null;
}

type PageIssueType = 'ok' | 'broken_link' | 'empty_page' | 'transient_error';

interface PageHealthResult {
  sourcePage: 'documentacao_atual' | 'rtc';
  label: string;
  url: string;
  httpStatus: number | null;
  filesFound: number;
  issueType: PageIssueType;
  errorDetail: string | null;
}

const PARENT_DOCS_URL = 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica';
const HEALTH_ALERT_COOLDOWN_HOURS = 72;

const MONITORED_PAGES: MonitorPage[] = [
  {
    sourcePage: 'documentacao_atual',
    label: 'Documentação Atual (Anexos I, II, B e XSD)',
    url: 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual',
  },
  {
    sourcePage: 'rtc',
    label: 'Reforma Tributária / RTC (Anexos VI, VII, VIII e NTs)',
    url: 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  layout_dps: 'Layout DPS/NFS-e (Anexo I)',
  eventos: 'Eventos/Cancelamento (Anexo II)',
  servicos_nbs: 'Serviços cTribNac & NBS 2.0 (Anexo B)',
  leiaute_rtc: 'Leiautes RTC IBS/CBS (Anexo VI)',
  indop: 'Tabela cIndOp (Anexo VII / C)',
  correlacao_ibscbs: 'Correlação NBS × cIndOp × cClassTrib (Anexo VIII)',
  schema_xsd: 'Schemas XSD Oficiais',
  nota_tecnica: 'Nota Técnica Oficial',
  outro: 'Documentação Sefin Nacional',
};

function classifyFile(fileName: string, fileUrl: string): string {
  const lower = `${fileName} ${fileUrl}`.toLowerCase();
  if (/anexo[_-]?viii|correlacao/.test(lower)) return 'correlacao_ibscbs';
  if (/anexo[_-]?vii|anexo[_-]?c[_-]?indop|indop/.test(lower)) return 'indop';
  if (/anexo[_-]?vi|leiautesrn_rtc/.test(lower)) return 'leiaute_rtc';
  if (/anexo[_-]?b[_-]?nbs|lista[_-]?servico|ctribnac/.test(lower)) return 'servicos_nbs';
  if (/anexo[_-]?ii[_-]|pedregevt|evt/.test(lower)) return 'eventos';
  if (/anexo[_-]?i[_-]|dps[_-]?nfse/.test(lower)) return 'layout_dps';
  if (/\.zip$|xsd|schema/.test(lower)) return 'schema_xsd';
  if (/\.pdf$|nt[_-]?\d+|nota[_-]?tecnica/.test(lower)) return 'nota_tecnica';
  return 'outro';
}

function extractVersion(fileName: string): string | null {
  const match = fileName.match(/v\d+(?:[._-]\d+){1,3}(?:[_-]nt\d+)?(?:[_-]\d{8})?/i);
  if (match) return match[0];
  const ntMatch = fileName.match(/nt[_-]?\d+(?:[._-]\d+)?/i);
  if (ntMatch) return ntMatch[0].toUpperCase();
  const dateMatch = fileName.match(/202\d{5}/);
  return dateMatch ? dateMatch[0] : null;
}

function canonicalizeSefinFileUrl(rawUrl: string): string {
  return rawUrl
    .split('#')[0]
    .split('?')[0]
    .replace(/\/@@(?:download|display-file)\/file\/?$/i, '')
    .replace(/\/view\/?$/i, '');
}

function isRelevantTechnicalLink(canonicalUrl: string): boolean {
  const lower = canonicalUrl.toLowerCase();
  const hasRelevantExt = /\.(xlsx|xls|csv|zip|pdf)$/i.test(lower);
  if (!hasRelevantExt) return false;
  return /anexo|schema|xsd|leiaute|indop|correlacao|nbs|servico|nt[_-]?\d|nota[_-]?tecnica|guia|manual|dps|nfse|rtc|ibscbs/.test(
    lower
  );
}

function extractLinksFromHtml(
  html: string,
  baseUrl: string,
  sourcePage: 'documentacao_atual' | 'rtc'
): DiscoveredFile[] {
  const found = new Map<string, DiscoveredFile>();

  // O novo portal React/Volto do gov.br serializa URLs com "\u002F" dentro do JSON SSR
  // e adiciona "/@@download/file" ou "/@@display-file/file" nos links de arquivo.
  const decodedContent = html
    .replace(/\\u002[fF]/g, '/')
    .replace(/\\\//g, '/');

  const rawCandidates = new Set<string>();

  // 1. Links tradicionais <a href="...">
  const hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(decodedContent)) !== null) {
    rawCandidates.add(match[1].trim());
  }

  // 2. URLs de arquivos do portal gov.br/nfse embutidas no JSON de hidratação SSR (Volto/Plone)
  const embeddedUrlRegex =
    /(?:https?:\/\/www\.gov\.br)?\/nfse\/pt-br\/[^"'\s<>\\)]+?\.(?:xlsx|xls|csv|zip|pdf)(?:\/@@(?:download|display-file)\/file|\/view)?/gi;
  while ((match = embeddedUrlRegex.exec(decodedContent)) !== null) {
    rawCandidates.add(match[0].trim());
  }

  for (const rawHref of rawCandidates) {
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('javascript:')) {
      continue;
    }

    let resolvedUrl: string;
    try {
      resolvedUrl = canonicalizeSefinFileUrl(new URL(rawHref, baseUrl).toString());
    } catch {
      continue;
    }

    if (!resolvedUrl.startsWith('http')) continue;
    if (!isRelevantTechnicalLink(resolvedUrl)) continue;
    if (found.has(resolvedUrl)) continue;

    const urlObj = new URL(resolvedUrl);
    const segments = urlObj.pathname.split('/').filter(Boolean);
    const fileName = decodeURIComponent(segments[segments.length - 1] || resolvedUrl);

    found.set(resolvedUrl, {
      category: classifyFile(fileName, resolvedUrl),
      sourcePage,
      fileName,
      fileUrl: resolvedUrl,
      detectedVersion: extractVersion(fileName),
    });
  }

  return Array.from(found.values());
}

/**
 * Consulta a página pai de Documentação Técnica no gov.br/nfse para sugerir possíveis novos links
 * caso alguma URL monitorada retorne 404/410 ou 0 arquivos.
 */
async function discoverCandidateDocUrls(): Promise<string[]> {
  try {
    const res = await fetch(PARENT_DOCS_URL, {
      headers: {
        'User-Agent': 'Contadoor-SefinMonitor/1.2 (+https://www.gov.br/nfse)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return [];
    const html = (await res.text()).replace(/\\u002[fF]/g, '/').replace(/\\\//g, '/');
    const candidates = new Set<string>();
    const urlRegex = /(?:https?:\/\/www\.gov\.br)?\/nfse\/pt-br\/biblioteca\/documentacao-tecnica\/[a-z0-9_-]+/gi;
    let match: RegExpExecArray | null;
    while ((match = urlRegex.exec(html)) !== null) {
      try {
        const resolved = new URL(match[0].trim(), PARENT_DOCS_URL).toString().split('#')[0];
        if (resolved !== PARENT_DOCS_URL && !/\.(css|js|png|jpg|svg|ico)$/i.test(resolved)) {
          candidates.add(resolved);
        }
      } catch {
        // ignora URLs malformadas
      }
    }
    return Array.from(candidates).slice(0, 8);
  } catch {
    return [];
  }
}

async function notifyGestores(
  admin: ReturnType<typeof createClient>,
  payload: { title: string; message: string; type: 'warning' | 'alert' | 'info'; link: string }
): Promise<number> {
  const { data: gestores, error: gestoresErr } = await admin
    .from('profiles')
    .select('id, org_id')
    .eq('role', 'gestor');

  if (gestoresErr || !gestores || gestores.length === 0) return 0;

  const notificationRows = gestores.map((g: any) => ({
    user_id: g.id,
    org_id: g.org_id || null,
    title: payload.title,
    message: payload.message,
    type: payload.type,
    read: false,
    link: payload.link,
  }));

  const { error: notifErr } = await admin.from('notifications').insert(notificationRows);
  return notifErr ? 0 : notificationRows.length;
}

async function handleHealthCheckAlert(
  admin: ReturnType<typeof createClient>,
  pageResults: PageHealthResult[]
): Promise<{ healthAlertSent: boolean; healthNotificationsSent: number; candidateUrls: string[] }> {
  const issues = pageResults.filter((p) => p.issueType !== 'ok');
  if (issues.length === 0) {
    return { healthAlertSent: false, healthNotificationsSent: 0, candidateUrls: [] };
  }

  const hasImmediateIssue = issues.some(
    (p) => p.issueType === 'broken_link' || p.issueType === 'empty_page'
  );

  // Busca execuções recentes para:
  // 1) verificar anti-spam (72h cooldown)
  // 2) verificar falha consecutiva (2 dias) para erros transitórios (5xx/timeout)
  const cutoffIso = new Date(Date.now() - HEALTH_ALERT_COOLDOWN_HOURS * 60 * 60 * 1000).toISOString();
  const { data: recentRuns } = await admin
    .from('nfse_sefin_monitor_runs')
    .select('id, executed_at, status, details')
    .order('executed_at', { ascending: false })
    .limit(5);

  const alreadyNotifiedRecently = (recentRuns || []).some(
    (run: any) =>
      run.executed_at >= cutoffIso && Boolean(run.details?.health_alert_sent)
  );

  if (alreadyNotifiedRecently) {
    return { healthAlertSent: false, healthNotificationsSent: 0, candidateUrls: [] };
  }

  const previousRunHadIssue = Boolean(
    recentRuns &&
      recentRuns.length > 0 &&
      (recentRuns[0].status === 'error' ||
        (Array.isArray(recentRuns[0].details?.page_issues) &&
          recentRuns[0].details.page_issues.length > 0))
  );

  if (!hasImmediateIssue && !previousRunHadIssue) {
    // Erro transitório pela primeira vez: aguarda a próxima execução (2º dia consecutivo)
    return { healthAlertSent: false, healthNotificationsSent: 0, candidateUrls: [] };
  }

  const candidateUrls = hasImmediateIssue ? await discoverCandidateDocUrls() : [];

  const issueLines = issues.map((issue) => {
    if (issue.issueType === 'broken_link') {
      return `• ${issue.label}: link retornou HTTP ${issue.httpStatus} (endereço possivelmente alterado) — ${issue.url}`;
    }
    if (issue.issueType === 'empty_page') {
      return `• ${issue.label}: página retornou 0 arquivos técnicos (estrutura HTML possivelmente alterada) — ${issue.url}`;
    }
    return `• ${issue.label}: indisponível por 2 execuções seguidas (${issue.errorDetail || `HTTP ${issue.httpStatus}`})`;
  });

  const suggestionBlock =
    candidateUrls.length > 0
      ? `\n\nLinks ativos encontrados na página raiz de Documentação Técnica:\n${candidateUrls
          .slice(0, 5)
          .map((u) => `• ${u}`)
          .join('\n')}`
      : '';

  const title = hasImmediateIssue
    ? 'Monitor Sefin NFS-e — Link oficial possivelmente alterado'
    : 'Monitor Sefin NFS-e — Falha recorrente ao consultar gov.br';

  const message = `A verificação automática da documentação da Sefin Nacional detectou um problema:\n${issueLines.join('\n')}${suggestionBlock}`;

  const sentCount = await notifyGestores(admin, {
    title,
    message,
    type: 'alert',
    link: '/nfse',
  });

  return {
    healthAlertSent: sentCount > 0,
    healthNotificationsSent: sentCount,
    candidateUrls,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const monitorSecret = Deno.env.get('SEFIN_MONITOR_SECRET') || '';

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing Supabase environment variables.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Autenticação: segredo do pg_cron OU usuário gestor autenticado via Bearer JWT
  const headerSecret = req.headers.get('x-monitor-secret') || '';
  let authorized = Boolean(monitorSecret && headerSecret && headerSecret === monitorSecret);
  let triggerSource: 'cron' | 'manual' = authorized ? 'cron' : 'manual';

  if (!authorized) {
    const authHeader = req.headers.get('authorization') || '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (jwt) {
      const { data: userRes } = await admin.auth.getUser(jwt);
      const userId = userRes?.user?.id;
      if (userId) {
        const { data: profile } = await admin
          .from('profiles')
          .select('role')
          .eq('id', userId)
          .maybeSingle();
        if (profile?.role === 'gestor') {
          authorized = true;
          triggerSource = 'manual';
        }
      }
    }
  }

  if (!authorized) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized monitor invocation.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    let bodyTrigger: string | undefined;
    try {
      const body = await req.json();
      if (body?.trigger === 'manual' || body?.trigger === 'cron') {
        bodyTrigger = body.trigger;
      }
    } catch {
      // body vazio é permitido
    }
    if (bodyTrigger === 'manual' || bodyTrigger === 'cron') {
      triggerSource = bodyTrigger;
    }

    const discoveredMap = new Map<string, DiscoveredFile>();
    const pageResults: PageHealthResult[] = [];

    for (const page of MONITORED_PAGES) {
      try {
        const res = await fetch(page.url, {
          headers: {
            'User-Agent': 'Contadoor-SefinMonitor/1.1 (+https://www.gov.br/nfse)',
            Accept: 'text/html,application/xhtml+xml',
          },
        });

        if (res.status === 404 || res.status === 410) {
          pageResults.push({
            sourcePage: page.sourcePage,
            label: page.label,
            url: page.url,
            httpStatus: res.status,
            filesFound: 0,
            issueType: 'broken_link',
            errorDetail: `HTTP ${res.status}`,
          });
          continue;
        }

        if (!res.ok) {
          pageResults.push({
            sourcePage: page.sourcePage,
            label: page.label,
            url: page.url,
            httpStatus: res.status,
            filesFound: 0,
            issueType: 'transient_error',
            errorDetail: `HTTP ${res.status}`,
          });
          continue;
        }

        const html = await res.text();
        const links = extractLinksFromHtml(html, page.url, page.sourcePage);
        for (const item of links) {
          if (!discoveredMap.has(item.fileUrl)) {
            discoveredMap.set(item.fileUrl, item);
          }
        }

        pageResults.push({
          sourcePage: page.sourcePage,
          label: page.label,
          url: page.url,
          httpStatus: res.status,
          filesFound: links.length,
          issueType: links.length === 0 ? 'empty_page' : 'ok',
          errorDetail: links.length === 0 ? '0 arquivos técnicos encontrados na página' : null,
        });
      } catch (fetchErr: any) {
        pageResults.push({
          sourcePage: page.sourcePage,
          label: page.label,
          url: page.url,
          httpStatus: null,
          filesFound: 0,
          issueType: 'transient_error',
          errorDetail: fetchErr?.message || 'Erro de conexão/timeout',
        });
      }
    }

    const pageIssues = pageResults.filter((p) => p.issueType !== 'ok');
    const healthOutcome = await handleHealthCheckAlert(admin, pageResults);

    const discovered = Array.from(discoveredMap.values());
    if (discovered.length === 0) {
      const errorMsg = pageIssues
        .map((p) => `${p.sourcePage}: ${p.errorDetail || p.issueType}`)
        .join(' | ');

      await admin.from('nfse_sefin_monitor_runs').insert({
        trigger_source: triggerSource,
        status: 'error',
        total_files_found: 0,
        new_files_count: 0,
        error_message: errorMsg || 'Nenhum arquivo técnico encontrado nas páginas monitoradas.',
        details: {
          page_results: pageResults,
          page_issues: pageIssues,
          health_alert_sent: healthOutcome.healthAlertSent,
          health_notifications_sent: healthOutcome.healthNotificationsSent,
          candidate_urls: healthOutcome.candidateUrls,
        },
      });

      return new Response(
        JSON.stringify({
          ok: false,
          error: errorMsg || 'Nenhum arquivo técnico encontrado.',
          pageResults,
          healthAlertSent: healthOutcome.healthAlertSent,
          candidateUrls: healthOutcome.candidateUrls,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const { data: existingRows, error: existingErr } = await admin
      .from('nfse_sefin_monitor_items')
      .select('id, file_url, status');

    if (existingErr) throw existingErr;

    const existingUrlSet = new Set((existingRows || []).map((r: any) => r.file_url));
    const isInitialBaseline = existingUrlSet.size === 0;
    const nowIso = new Date().toISOString();

    const newFiles = discovered.filter((item) => !existingUrlSet.has(item.fileUrl));
    const seenUrls = discovered.filter((item) => existingUrlSet.has(item.fileUrl)).map((i) => i.fileUrl);

    if (seenUrls.length > 0) {
      await admin
        .from('nfse_sefin_monitor_items')
        .update({ last_seen_at: nowIso })
        .in('file_url', seenUrls);
    }

    let notificationsSent = 0;

    if (newFiles.length > 0) {
      const rowsToInsert = newFiles.map((item) => ({
        category: item.category,
        source_page: item.sourcePage,
        file_name: item.fileName,
        file_url: item.fileUrl,
        detected_version: item.detectedVersion,
        status: isInitialBaseline ? 'baseline' : 'novo_pendente',
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        notified_at: isInitialBaseline ? null : nowIso,
      }));

      const { error: insertErr } = await admin
        .from('nfse_sefin_monitor_items')
        .insert(rowsToInsert);

      if (insertErr) throw insertErr;

      // Dispara notificação apenas quando NÃO for a carga inicial (baseline)
      if (!isInitialBaseline) {
        const summaryLines = newFiles.slice(0, 5).map((f) => {
          const label = CATEGORY_LABELS[f.category] || f.category;
          return `• ${label}: ${f.fileName}`;
        });
        if (newFiles.length > 5) {
          summaryLines.push(`• ... e mais ${newFiles.length - 5} arquivo(s) no portal gov.br/nfse.`);
        }

        const title =
          newFiles.length === 1
            ? `Atualização Sefin NFS-e: ${CATEGORY_LABELS[newFiles[0].category] || 'Novo arquivo'}`
            : `Sefin NFS-e: ${newFiles.length} novas atualizações detectadas`;

        const message = `Novos arquivos oficiais detectados no portal gov.br/nfse:\n${summaryLines.join('\n')}`;

        notificationsSent = await notifyGestores(admin, {
          title,
          message,
          type: 'warning',
          link: '/nfse',
        });
      }
    }

    await admin.from('nfse_sefin_monitor_runs').insert({
      trigger_source: triggerSource,
      status: pageIssues.length > 0 ? 'error' : 'ok',
      total_files_found: discovered.length,
      new_files_count: isInitialBaseline ? 0 : newFiles.length,
      error_message:
        pageIssues.length > 0
          ? pageIssues.map((p) => `${p.sourcePage}: ${p.errorDetail || p.issueType}`).join(' | ')
          : null,
      details: {
        is_baseline: isInitialBaseline,
        notifications_sent: notificationsSent,
        page_results: pageResults,
        page_issues: pageIssues,
        health_alert_sent: healthOutcome.healthAlertSent,
        health_notifications_sent: healthOutcome.healthNotificationsSent,
        candidate_urls: healthOutcome.candidateUrls,
        new_files: newFiles.map((f) => ({
          category: f.category,
          file_name: f.fileName,
          version: f.detectedVersion,
        })),
      },
    });

    return new Response(
      JSON.stringify({
        ok: true,
        isBaseline: isInitialBaseline,
        totalFilesFound: discovered.length,
        newFilesCount: newFiles.length,
        notificationsSent,
        pageResults,
        healthAlertSent: healthOutcome.healthAlertSent,
        healthNotificationsSent: healthOutcome.healthNotificationsSent,
        newFiles: newFiles.map((f) => ({
          category: f.category,
          fileName: f.fileName,
          version: f.detectedVersion,
          fileUrl: f.fileUrl,
        })),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    const errMsg = err?.message || 'Erro inesperado no monitor Sefin.';
    await admin.from('nfse_sefin_monitor_runs').insert({
      trigger_source: triggerSource,
      status: 'error',
      total_files_found: 0,
      new_files_count: 0,
      error_message: errMsg,
    });

    return new Response(JSON.stringify({ ok: false, error: errMsg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
