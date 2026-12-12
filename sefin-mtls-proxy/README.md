# Sefin mTLS Proxy (Node.js / OpenSSL)

Micro-serviço sem dependências externas responsável exclusivamente pelo transporte **HTTPS mTLS (HTTP/1.1 + TLS 1.2 Renegotiation)** entre a Supabase Edge Function `nfse-sefin` e os servidores Microsoft IIS 10.0 da **Sefin Nacional (SERPRO)**.

## Segurança
- Autenticação obrigatória via header `x-proxy-secret` (`SEFIN_PROXY_SECRET`).
- Allowlist estrita de domínios: aceita exclusivamente `sefin.producaorestrita.nfse.gov.br`, `sefin.nfse.gov.br`, `adn.producaorestrita.nfse.gov.br` e `adn.nfse.gov.br`.
- Não armazena certificados em disco nem banco de dados (tudo em memória por requisição).

## Deploy Rápido (Grátis — Render ou Railway)

### Opção A: Render (plano Free)
1. Crie um novo **Web Service** no [Render](https://render.com) apontando para o seu repositório.
2. Defina **Root Directory**: `sefin-mtls-proxy` e **Start Command**: `node server.mjs`.
3. Em **Environment Variables**, adicione:
   - `SEFIN_PROXY_SECRET`: uma chave aleatória forte (ex.: 32+ caracteres).
4. Copie a URL gerada (ex.: `https://contadoor-sefin-mtls-proxy.onrender.com`).

### Conectar no Supabase (Secrets da Edge Function)
Configure os 2 secrets no projeto Supabase (`Settings → Edge Functions → Secrets` ou via CLI):
```bash
npx supabase secrets set SEFIN_MTLS_PROXY_URL=https://SEU-SERVICO.onrender.com SEFIN_MTLS_PROXY_SECRET=SUA_CHAVE_SECRETA --remote=lpskaluntuupvnnpvtop
```
