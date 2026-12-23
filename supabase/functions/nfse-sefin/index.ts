// Supabase Edge Function: nfse-sefin
// Transmissão direta de DPS, download de DANFSe (PDF) e Cancelamento (e101101) na API Sefin Nacional

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { buildCancelEventXmlV1, buildDpsXmlV1 } from './dpsXmlBuilder.ts';
import {
  gunzipBase64ToString,
  gzipStringToBase64,
  parsePemBundleJson,
  signNfseXml,
} from './xmlCrypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SEFIN_ENDPOINTS = {
  homologacao: 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
  producao: 'https://sefin.nfse.gov.br/SefinNacional',
} as const;

const ADN_ENDPOINTS = {
  homologacao: 'https://adn.producaorestrita.nfse.gov.br',
  producao: 'https://adn.nfse.gov.br',
} as const;

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

async function mtlsRequest(params: {
  url: string;
  method: 'GET' | 'POST';
  cert: string;
  key: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}): Promise<{ status: number; ok: boolean; bodyBytes: Uint8Array; bodyText: string }> {
  const proxyUrl = (Deno.env.get('SEFIN_MTLS_PROXY_URL') || '').trim().replace(/\/+$/, '');
  const proxySecret = (Deno.env.get('SEFIN_MTLS_PROXY_SECRET') || '').trim();

  if (!proxyUrl || !proxySecret) {
    throw new Error(
      'Proxy mTLS Sefin não configurado. Defina os secrets SEFIN_MTLS_PROXY_URL e SEFIN_MTLS_PROXY_SECRET nas Edge Functions do Supabase (veja sefin-mtls-proxy/README.md).'
    );
  }

  const res = await fetch(`${proxyUrl}/proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-proxy-secret': proxySecret,
    },
    body: JSON.stringify({
      url: params.url,
      method: params.method,
      cert: params.cert,
      key: params.key,
      headers: params.headers || {},
      body: params.body || null,
      timeoutMs: params.timeoutMs ?? 25000,
    }),
    signal: AbortSignal.timeout((params.timeoutMs ?? 25000) + 5000),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || typeof payload.status !== 'number') {
    throw new Error(
      payload?.error || `Erro ao comunicar com o sefin-mtls-proxy (HTTP ${res.status}).`
    );
  }

  const binary = atob(payload.bodyBase64 || '');
  const bodyBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bodyBytes[i] = binary.charCodeAt(i);
  }
  return {
    status: payload.status,
    ok: Boolean(payload.ok),
    bodyBytes,
    bodyText: new TextDecoder().decode(bodyBytes),
  };
}

function extractSefinErrorMessage(payload: any, fallbackStatus: number): string {
  if (!payload) return `Erro HTTP ${fallbackStatus} na Sefin Nacional.`;
  if (Array.isArray(payload.erros) && payload.erros.length > 0) {
    return payload.erros
      .map((e: any) => {
        const code = e.Codigo || e.codigo || 'ERR';
        const desc = e.Descricao || e.descricao || e.mensagem || JSON.stringify(e);
        const comp = e.Complemento || e.complemento || '';
        return comp ? `${code}: ${desc} (${comp})` : `${code}: ${desc}`;
      })
      .join(' | ');
  }
  if (payload.erro) {
    const code = payload.erro.Codigo || payload.erro.codigo || 'ERR';
    const desc = payload.erro.Descricao || payload.erro.descricao || JSON.stringify(payload.erro);
    const comp = payload.erro.Complemento || payload.erro.complemento || '';
    return comp ? `${code}: ${desc} (${comp})` : `${code}: ${desc}`;
  }
  if (payload.message || payload.mensagem) return String(payload.message || payload.mensagem);
  return `Rejeição Sefin Nacional (HTTP ${fallbackStatus}).`;
}

async function loadActiveCertificatePem(params: {
  adminClient: any;
  orgId: string;
  pattern: Record<string, any>;
}) {
  const { adminClient, orgId, pattern } = params;

  const ownerType = pattern.credential_mode === 'certificado_cliente' ? 'cliente' : 'escritorio';
  let query = adminClient
    .from('nfse_certificates')
    .select('*')
    .eq('org_id', orgId)
    .eq('owner_type', ownerType)
    .eq('is_active', true);

  if (ownerType === 'cliente') {
    query = query.eq('client_id', pattern.client_id);
  }

  let { data: certRow, error: certErr } = await query.maybeSingle();
  if (certErr) throw certErr;

  // Fallback automático: se o padrão estiver como "certificado_cliente", mas o próprio escritório
  // for o emitente (mesmo CNPJ) ou já tiver Certificado A1 do Escritório cadastrado, reutiliza-o.
  if (!certRow && ownerType === 'cliente') {
    const { data: officeCert, error: officeErr } = await adminClient
      .from('nfse_certificates')
      .select('*')
      .eq('org_id', orgId)
      .eq('owner_type', 'escritorio')
      .eq('is_active', true)
      .maybeSingle();
    if (officeErr) throw officeErr;

    const patternDigits = String(pattern.emitter_cnpj || '').replace(/\D/g, '');
    const officeDigits = String(officeCert?.holder_cnpj || '').replace(/\D/g, '');
    if (officeCert && (!patternDigits || !officeDigits || patternDigits === officeDigits)) {
      certRow = officeCert;
    }
  }

  if (!certRow || !certRow.pfx_storage_path) {
    throw new Error(
      ownerType === 'escritorio'
        ? 'Certificado A1 do Escritório não configurado. Acesse Perfil > Organização e cadastre o arquivo .pfx do escritório.'
        : 'Certificado A1 do Prestador não configurado. Suba o arquivo .pfx nas credenciais deste Padrão NFS-e ou altere o modo para Procuração do Contador.'
    );
  }

  const { data: certBlob, error: dlErr } = await adminClient.storage
    .from('nfse-files')
    .download(certRow.pfx_storage_path);

  if (dlErr || !certBlob) {
    throw new Error(`Falha ao baixar o Certificado A1 do Storage: ${dlErr?.message || 'arquivo não encontrado'}`);
  }

  const certBytes = new Uint8Array(await certBlob.arrayBuffer());
  const pem = parsePemBundleJson(certBytes);
  return { certRow, pem };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ ok: false, error: 'Token de autenticação ausente.' }, 401);
    }

    // Valida usuário autenticado
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return jsonResponse({ ok: false, error: 'Sessão inválida ou expirada.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json();
    const { action, invoice_id: invoiceId, org_id: orgId } = body || {};

    if (!orgId) {
      return jsonResponse({ ok: false, error: 'Parâmetro org_id é obrigatório.' }, 400);
    }

    // Garante que o usuário pertence à organização informada
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, org_id')
      .eq('id', user.id)
      .maybeSingle();

    const userOrgId = profile?.org_id || profile?.id;
    if (!userOrgId || userOrgId !== orgId) {
      return jsonResponse({ ok: false, error: 'Acesso negado à organização informada.' }, 403);
    }

    // =====================================================
    // AÇÃO 0: CONSULTAR PARÂMETROS MUNICIPAIS (cTribMun / ALÍQUOTAS NO ADN)
    // =====================================================
    if (action === 'municipal_params') {
      const ibge = String(body.ibge_code || '').replace(/\D/g, '').slice(0, 7);
      const cTribNacDigits = String(body.national_code || '').replace(/\D/g, '').slice(0, 6);
      const patternIdParam = body.pattern_id ? String(body.pattern_id) : null;
      const envKeyParam: 'homologacao' | 'producao' =
        body.environment === 'homologacao' ? 'homologacao' : 'producao';

      if (ibge.length !== 7) {
        return jsonResponse({ ok: false, error: 'Informe um Código IBGE válido de 7 dígitos.' }, 400);
      }

      // Carrega padrão (se fornecido) para reutilizar o certificado A1 correspondente; caso contrário usa cert do escritório
      let patternForCert: Record<string, any> = {
        credential_mode: 'procuracao_escritorio',
        client_id: null,
        emitter_cnpj: null,
      };
      if (patternIdParam) {
        const { data: patRow } = await adminClient
          .from('nfse_patterns')
          .select('*')
          .eq('id', patternIdParam)
          .eq('org_id', orgId)
          .maybeSingle();
        if (patRow) patternForCert = patRow;
      }

      const { pem } = await loadActiveCertificatePem({
        adminClient,
        orgId,
        pattern: patternForCert,
      });

      const adnBase = ADN_ENDPOINTS[envKeyParam];
      const todayIso = new Date().toISOString().slice(0, 10);
      const dotted6 =
        cTribNacDigits.length === 6
          ? `${cTribNacDigits.slice(0, 2)}.${cTribNacDigits.slice(2, 4)}.${cTribNacDigits.slice(4, 6)}`
          : cTribNacDigits;

      // Sonda o convênio do município + alíquotas para sufixos 000 e 001..010 no formato oficial XX.XX.XX.XXX
      const suffixes = ['000', '001', '002', '003', '004', '005', '006', '007', '008', '009', '010'];
      const probes: { name: string; suffix?: string; url: string }[] = [
        { name: 'adn_convenio', url: `${adnBase}/parametrizacao/${ibge}/convenio` },
      ];
      if (cTribNacDigits.length === 6) {
        suffixes.forEach((suf) => {
          probes.push({
            name: `adn_aliquota_${suf}`,
            suffix: suf,
            url: `${adnBase}/parametrizacao/${ibge}/${dotted6}.${suf}/${todayIso}/aliquota`,
          });
        });
      }

      const results = await Promise.all(
        probes.map(async (probe) => {
          try {
            const resp = await mtlsRequest({
              url: probe.url,
              method: 'GET',
              cert: pem.certChainPem,
              key: pem.keyPem,
              headers: { Accept: 'application/json' },
              timeoutMs: 15000,
            });
            let parsed: any = null;
            try {
              parsed = resp.bodyText ? JSON.parse(resp.bodyText) : null;
            } catch {
              parsed = null;
            }
            return {
              name: probe.name,
              suffix: probe.suffix,
              url: probe.url,
              status: resp.status,
              ok: resp.ok,
              data: parsed,
              rawPreview: resp.bodyText ? resp.bodyText.slice(0, 800) : '',
            };
          } catch (e: any) {
            return {
              name: probe.name,
              suffix: probe.suffix,
              url: probe.url,
              status: 0,
              ok: false,
              data: null,
              rawPreview: e?.message || 'Erro de rede',
            };
          }
        })
      );

      // Extrai todos os cTribMun vigentes retornados pelo endpoint /aliquota (formato { aliquotas: { "17.19.01.001": [{ Incidencia, Aliq, DtIni, DtFim }] } })
      const itemsMap = new Map<string, { code: string; description: string; rate?: number | null }>();
      results.forEach((r) => {
        if (!r.ok || !r.data || !r.data.aliquotas || typeof r.data.aliquotas !== 'object') return;
        for (const [fullCode, entries] of Object.entries<any>(r.data.aliquotas)) {
          const list = Array.isArray(entries) ? entries : [];
          // Pega a entrada vigente (DtFim === null) ou a primeira disponível
          const active = list.find((e: any) => !e?.DtFim) || list[0];
          const suffix =
            r.suffix ||
            String(fullCode).replace(/\D/g, '').slice(-3) ||
            '';
          if (!suffix) continue;
          const rateRaw = active?.Aliq ?? active?.aliq ?? active?.aliquota ?? null;
          const rate =
            rateRaw !== null && rateRaw !== undefined && !Number.isNaN(Number(rateRaw))
              ? Number(rateRaw)
              : null;
          const incidencia = active?.Incidencia || active?.incidencia || '';
          const dtIni = active?.DtIni ? String(active.DtIni).slice(0, 10) : '';
          const codeValue = suffix === '000' ? '' : suffix;
          const descParts = [
            suffix === '000' ? 'Padrão do município (sem cTribMun)' : `Desdobramento municipal ${fullCode}`,
            incidencia ? `Incidência: ${incidencia}` : '',
            dtIni ? `Vigência: ${dtIni}` : '',
          ].filter(Boolean);
          itemsMap.set(suffix, {
            code: codeValue,
            description: descParts.join(' • '),
            rate,
          });
        }
      });

      const convenioResult = results.find((r) => r.name === 'adn_convenio');

      return jsonResponse({
        ok: true,
        environment: envKeyParam,
        ibge_code: ibge,
        national_code: cTribNacDigits,
        convenio: convenioResult?.ok ? convenioResult.data?.parametrosConvenio || null : null,
        items: Array.from(itemsMap.values()),
        diagnostics: results
          .filter((r) => r.name === 'adn_convenio' || r.ok)
          .map((r) => ({
            name: r.name,
            url: r.url,
            status: r.status,
            ok: r.ok,
            preview: r.rawPreview,
          })),
      });
    }

    if (!invoiceId) {
      return jsonResponse({ ok: false, error: 'Parâmetro invoice_id é obrigatório.' }, 400);
    }

    // Carrega nota, padrão, serviço e tomador
    const { data: invoice, error: invErr } = await adminClient
      .from('nfse_invoices')
      .select('*')
      .eq('id', invoiceId)
      .eq('org_id', orgId)
      .single();

    if (invErr || !invoice) {
      return jsonResponse({ ok: false, error: 'Registro de NFS-e não encontrado.' }, 404);
    }

    const { data: pattern, error: patErr } = await adminClient
      .from('nfse_patterns')
      .select('*')
      .eq('id', invoice.pattern_id)
      .eq('org_id', orgId)
      .single();

    if (patErr || !pattern) {
      return jsonResponse({ ok: false, error: 'Padrão NFS-e vinculado não encontrado.' }, 404);
    }

    const envKey: 'homologacao' | 'producao' =
      (pattern.environment || invoice.environment) === 'producao' ? 'producao' : 'homologacao';
    const sefinBase = SEFIN_ENDPOINTS[envKey];
    const adnBase = ADN_ENDPOINTS[envKey];

    const { certRow, pem } = await loadActiveCertificatePem({ adminClient, orgId, pattern });

    {
      // =====================================================
      // AÇÃO 1: EMITIR DPS -> NFS-e NA SEFIN NACIONAL
      // =====================================================
      if (action === 'emit') {
        const [svcRes, recRes] = await Promise.all([
          invoice.service_id
            ? adminClient.from('nfse_pattern_services').select('*').eq('id', invoice.service_id).maybeSingle()
            : Promise.resolve({ data: null }),
          invoice.recipient_id
            ? adminClient.from('nfse_pattern_recipients').select('*').eq('id', invoice.recipient_id).maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        // Aloca número de DPS atomicamente caso ainda não tenha sido alocado
        let dpsNumber = Number(invoice.dps_number) || 0;
        if (!dpsNumber || invoice.status === 'rascunho' || invoice.status === 'rejeitada') {
          const { data: allocated, error: allocErr } = await adminClient.rpc('consume_next_dps_number', {
            p_pattern_id: pattern.id,
            p_org_id: orgId,
          });
          if (allocErr || !allocated) {
            throw new Error(`Falha ao alocar numeração de DPS: ${allocErr?.message || 'retorno vazio'}`);
          }
          dpsNumber = Number(allocated);
        }

        const { dpsId, xml: unsignedXml } = buildDpsXmlV1({
          pattern,
          service: svcRes.data || null,
          recipient: recRes.data || null,
          invoice,
          dpsNumber,
        });

        const signedXml = await signNfseXml({
          xml: unsignedXml,
          targetTag: 'infDPS',
          rootCloseTag: '</DPS>',
          referenceId: dpsId,
          pem,
        });

        // Salva XML da DPS assinado no Storage privado
        const xmlDpsPath = `${orgId}/invoices/${invoice.id}/dps_${dpsId}.xml`;
        await adminClient.storage
          .from('nfse-files')
          .upload(xmlDpsPath, new TextEncoder().encode(signedXml), {
            contentType: 'application/xml',
            upsert: true,
          });

        const dpsXmlGZipB64 = await gzipStringToBase64(signedXml);

        const sefinRes = await mtlsRequest({
          url: `${sefinBase}/nfse`,
          method: 'POST',
          cert: pem.certChainPem,
          key: pem.keyPem,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ dpsXmlGZipB64 }),
        });

        const rawText = sefinRes.bodyText;
        let sefinData: any = null;
        try {
          sefinData = rawText ? JSON.parse(rawText) : null;
        } catch {
          sefinData = { raw: rawText };
        }

        if (!sefinRes.ok || !sefinData?.chaveAcesso) {
          const errMsg = extractSefinErrorMessage(sefinData, sefinRes.status);
          await adminClient
            .from('nfse_invoices')
            .update({
              dps_number: dpsNumber,
              dps_id: dpsId,
              status: 'rejeitada',
              xml_dps_path: xmlDpsPath,
              error_message: errMsg,
              sefin_response_raw: sefinData,
              updated_at: new Date().toISOString(),
            })
            .eq('id', invoice.id)
            .eq('org_id', orgId);

          return jsonResponse({
            ok: false,
            status: 'rejeitada',
            dps_id: dpsId,
            error: errMsg,
            raw: sefinData,
          });
        }

        const accessKey = String(sefinData.chaveAcesso);
        let nfseNumber = sefinData.nNFSe ? String(sefinData.nNFSe) : accessKey.slice(23, 36).replace(/^0+/, '') || accessKey.slice(-9);
        let xmlNfsePath: string | null = null;
        let danfsePdfPath: string | null = null;

        // Salva XML oficial da NFS-e autorizada (se retornado em GZip Base64)
        if (sefinData.nfseXmlGZipB64) {
          try {
            const nfseXmlText = await gunzipBase64ToString(sefinData.nfseXmlGZipB64);
            const nMatch = nfseXmlText.match(/<nNFSe>(\d+)<\/nNFSe>/);
            if (nMatch?.[1]) nfseNumber = nMatch[1];

            xmlNfsePath = `${orgId}/invoices/${invoice.id}/nfse_${accessKey}.xml`;
            await adminClient.storage
              .from('nfse-files')
              .upload(xmlNfsePath, new TextEncoder().encode(nfseXmlText), {
                contentType: 'application/xml',
                upsert: true,
              });
          } catch {
            // Não bloqueia autorização se falhar decodificação opcional do XML retornado
          }
        }

        // Baixa PDF oficial do DANFSe no servidor ADN da Sefin Nacional
        try {
          const pdfRes = await mtlsRequest({
            url: `${adnBase}/danfse/${accessKey}`,
            method: 'GET',
            cert: pem.certChainPem,
            key: pem.keyPem,
            headers: { Accept: 'application/pdf' },
          });
          if (pdfRes.ok && pdfRes.bodyBytes.length > 0) {
            danfsePdfPath = `${orgId}/invoices/${invoice.id}/danfse_${accessKey}.pdf`;
            await adminClient.storage
              .from('nfse-files')
              .upload(danfsePdfPath, pdfRes.bodyBytes, {
                contentType: 'application/pdf',
                upsert: true,
              });
          }
        } catch {
          // PDF pode ser baixado posteriormente via action 'danfse'
        }

        const nowIso = new Date().toISOString();
        await adminClient
          .from('nfse_invoices')
          .update({
            dps_number: dpsNumber,
            dps_id: dpsId,
            nfse_number: nfseNumber,
            access_key: accessKey,
            status: 'autorizada',
            transmission_provider: 'sefin_nacional',
            protocol_number: sefinData.protocolo || accessKey,
            authorized_at: nowIso,
            xml_dps_path: xmlDpsPath,
            xml_nfse_path: xmlNfsePath,
            danfse_pdf_path: danfsePdfPath,
            error_message: null,
            sefin_response_raw: sefinData,
            updated_at: nowIso,
          })
          .eq('id', invoice.id)
          .eq('org_id', orgId);

        return jsonResponse({
          ok: true,
          status: 'autorizada',
          nfse_number: nfseNumber,
          access_key: accessKey,
          dps_id: dpsId,
          xml_nfse_path: xmlNfsePath,
          danfse_pdf_path: danfsePdfPath,
        });
      }

      // =====================================================
      // AÇÃO 2: CANCELAR NFS-e NA SEFIN NACIONAL (e101101)
      // =====================================================
      if (action === 'cancel') {
        const cancellationCode = String(body.cancellation_code || '1');
        const reason = String(body.reason || '').trim();
        if (reason.length < 15) {
          return jsonResponse(
            { ok: false, error: 'A Sefin Nacional exige justificativa com pelo menos 15 caracteres.' },
            400
          );
        }
        if (!invoice.access_key) {
          return jsonResponse(
            { ok: false, error: 'Esta nota não possui Chave de Acesso autorizada na Sefin.' },
            400
          );
        }

        const { eventId, xml: unsignedEvt } = buildCancelEventXmlV1({
          environment: envKey,
          accessKey: invoice.access_key,
          // No evento e101101 (Cancelamento pelo Prestador), CNPJAutor deve ser sempre o Prestador,
          // mesmo quando assinado/transmitido pelo Certificado A1 do Contador (Procurador).
          authorDocument: pattern.emitter_cnpj || invoice.emitter_cnpj,
          cancellationCode,
          reason,
        });

        const signedEvt = await signNfseXml({
          xml: unsignedEvt,
          targetTag: 'infPedReg',
          rootCloseTag: '</pedRegEvento>',
          referenceId: eventId,
          pem,
        });

        const pedidoRegistroEventoXmlGZipB64 = await gzipStringToBase64(signedEvt);
        const cancelRes = await mtlsRequest({
          url: `${sefinBase}/nfse/${invoice.access_key}/eventos`,
          method: 'POST',
          cert: pem.certChainPem,
          key: pem.keyPem,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ pedidoRegistroEventoXmlGZipB64 }),
        });

        const rawText = cancelRes.bodyText;
        let cancelData: any = null;
        try {
          cancelData = rawText ? JSON.parse(rawText) : null;
        } catch {
          cancelData = { raw: rawText };
        }

        if (!cancelRes.ok) {
          const errMsg = extractSefinErrorMessage(cancelData, cancelRes.status);
          return jsonResponse({ ok: false, status: 'rejeitada', error: errMsg, raw: cancelData });
        }

        const cancelXmlPath = `${orgId}/invoices/${invoice.id}/cancel_${eventId}.xml`;
        await adminClient.storage
          .from('nfse-files')
          .upload(cancelXmlPath, new TextEncoder().encode(signedEvt), {
            contentType: 'application/xml',
            upsert: true,
          });

        const nowIso = new Date().toISOString();
        await adminClient
          .from('nfse_invoices')
          .update({
            status: 'cancelada',
            cancellation_code: cancellationCode,
            cancellation_reason: reason,
            cancellation_protocol: cancelData?.protocolo || eventId,
            cancellation_xml_path: cancelXmlPath,
            cancelled_at: nowIso,
            sefin_response_raw: cancelData,
            updated_at: nowIso,
          })
          .eq('id', invoice.id)
          .eq('org_id', orgId);

        return jsonResponse({ ok: true, status: 'cancelada' });
      }

      // =====================================================
      // AÇÃO 3: BAIXAR / GERAR DANFSe (PDF OFICIAL NO ADN)
      // =====================================================
      if (action === 'danfse') {
        if (!invoice.access_key) {
          return jsonResponse(
            { ok: false, error: 'Esta nota não possui Chave de Acesso autorizada para gerar o DANFSe.' },
            400
          );
        }

        if (invoice.danfse_pdf_path) {
          return jsonResponse({ ok: true, danfse_pdf_path: invoice.danfse_pdf_path });
        }

        const pdfRes = await mtlsRequest({
          url: `${adnBase}/danfse/${invoice.access_key}`,
          method: 'GET',
          cert: pem.certChainPem,
          key: pem.keyPem,
          headers: { Accept: 'application/pdf' },
        });

        if (!pdfRes.ok || pdfRes.bodyBytes.length === 0) {
          return jsonResponse(
            {
              ok: false,
              error: `Não foi possível baixar o DANFSe no ADN Sefin (HTTP ${pdfRes.status}).`,
            },
            502
          );
        }

        const danfsePdfPath = `${orgId}/invoices/${invoice.id}/danfse_${invoice.access_key}.pdf`;
        const { error: upErr } = await adminClient.storage
          .from('nfse-files')
          .upload(danfsePdfPath, pdfRes.bodyBytes, {
            contentType: 'application/pdf',
            upsert: true,
          });
        if (upErr) {
          throw new Error(`Falha ao salvar DANFSe no Storage: ${upErr.message}`);
        }

        await adminClient
          .from('nfse_invoices')
          .update({
            danfse_pdf_path: danfsePdfPath,
            updated_at: new Date().toISOString(),
          })
          .eq('id', invoice.id)
          .eq('org_id', orgId);

        return jsonResponse({ ok: true, danfse_pdf_path: danfsePdfPath });
      }

      return jsonResponse({ ok: false, error: `Ação desconhecida: ${action}` }, 400);
    }
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Erro interno na função nfse-sefin.' }, 500);
  }
});
