import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 8787);
const PROXY_SECRET = (process.env.SEFIN_PROXY_SECRET || '').trim();

const ALLOWED_HOSTS = new Set([
  'sefin.producaorestrita.nfse.gov.br',
  'sefin.nfse.gov.br',
  'adn.producaorestrita.nfse.gov.br',
  'adn.nfse.gov.br',
]);

function safeEqual(a, b) {
  const bufA = Buffer.from(a || '', 'utf8');
  const bufB = Buffer.from(b || '', 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Payload excede o limite de 5MB.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function forwardMtlsRequest({ url, method, cert, key, headers, body, timeoutMs = 25000 }) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      reject(new Error('URL de destino inválida.'));
      return;
    }

    if (parsedUrl.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsedUrl.hostname)) {
      reject(new Error(`Host não permitido pelo proxy Sefin: ${parsedUrl.hostname}`));
      return;
    }

    const bodyBuffer = body ? Buffer.from(body, 'utf8') : null;
    const reqHeaders = {
      ...(headers || {}),
      ...(bodyBuffer ? { 'Content-Length': String(bodyBuffer.length) } : {}),
    };

    const req = https.request(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: method || 'POST',
        cert,
        key,
        // TLS 1.2 + OpenSSL suporta nativamente a TLS Renegotiation exigida pelo IIS 10.0 da Sefin/SERPRO
        minVersion: 'TLSv1.2',
        maxVersion: 'TLSv1.2',
        rejectUnauthorized: false,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (upstreamRes) => {
        const chunks = [];
        upstreamRes.on('data', (chunk) => chunks.push(chunk));
        upstreamRes.on('end', () => {
          const buf = Buffer.concat(chunks);
          const status = upstreamRes.statusCode || 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            contentType: upstreamRes.headers['content-type'] || 'application/octet-stream',
            bodyBase64: buf.toString('base64'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout (${timeoutMs}ms) ao aguardar resposta da Sefin Nacional.`));
    });
    req.on('error', (err) => reject(err));

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'sefin-mtls-proxy',
      node: process.version,
      openssl: process.versions.openssl,
    });
  }

  if (req.method === 'POST' && req.url === '/proxy') {
    if (!PROXY_SECRET) {
      return sendJson(res, 500, {
        ok: false,
        error: 'SEFIN_PROXY_SECRET não configurado no servidor sefin-mtls-proxy.',
      });
    }

    const incomingSecret = String(req.headers['x-proxy-secret'] || '').trim();
    if (!safeEqual(incomingSecret, PROXY_SECRET)) {
      return sendJson(res, 401, { ok: false, error: 'Não autorizado.' });
    }

    try {
      const raw = await readRequestBody(req);
      const payload = JSON.parse(raw || '{}');
      const { url, method, cert, key, headers, body, timeoutMs } = payload;

      if (!url || !cert || !key) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Campos obrigatórios ausentes: url, cert e key.',
        });
      }

      const result = await forwardMtlsRequest({
        url,
        method,
        cert,
        key,
        headers,
        body,
        timeoutMs,
      });

      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        error: err?.message || 'Erro ao encaminhar requisição mTLS para a Sefin Nacional.',
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Rota não encontrada.' });
});

server.listen(PORT, () => {
  console.log(`[sefin-mtls-proxy] ouvindo na porta ${PORT} (Node ${process.version}, OpenSSL ${process.versions.openssl})`);
});
