# Controle de Versões e Updates — Layout Sefin Nacional (NFS-e / DPS)

Este diretório centraliza o versionamento oficial do layout da **Declaração de Prestação de Serviços (DPS)** e da **NFS-e Nacional** (CGNFS-e / Receita Federal / SERPRO).

---

## Versão Atual Suportada

| Item | Valor |
| :--- | :--- |
| **Layout DPS / NFS-e** | `v1.02` (NT 009 — Reforma Tributária IBS/CBS e Comércio Exterior `comExt`) |
| **Ambiente Homologação (Produção Restrita)** | `https://sefin.producaorestrita.nfse.gov.br/SefinNacional` |
| **Ambiente Produção** | `https://sefin.nfse.gov.br/SefinNacional` |
| **Endpoints Principais** | `POST /nfse` (Emissão DPS), `GET /nfse/{chaveAcesso}` (Consulta), `GET /danfse/{chaveAcesso}` (PDF DANFSe), `POST /nfse/{chaveAcesso}/eventos` (Cancelamento `e101101`) |
| **Autenticação** | mTLS com Certificado Digital ICP-Brasil A1 (`.pfx`) + Assinatura XMLDSig (RSA-SHA256) |
| **Motor XML no Projeto** | `supabase/functions/nfse-sefin/dpsXmlBuilder.ts` |
| **Anexo B (Lista de Serviços + NBS 2.0)** | `v1.01` (22/01/2026) — `anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx` (338 `cTribNac` + 917 NBS 2.0) |
| **Anexo VII (Tabela `cIndOp` IBS/CBS)** | `v1.03.00 NT 009` — `anexovii-indop_ibscbs_v1-03-00-nt009.xlsx` (28 códigos `cIndOp` NFS-e) |
| **Anexo VIII (Correlação LC 116 × NBS × IBS/CBS)** | `v01.02.00` (26/10/2026) — `anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx` (204 subitens correlacionados + 36 `cClassTrib`) |
| **Catálogo Gerado no Frontend** | `components/nfse/nfseNationalCatalog.ts` (regenerar via `node docs/nfse/sefin-layout/scripts/generate_catalog.mjs`) |
| **Monitor Automático Sefin** | Edge Function `nfse-sefin-monitor` agendada via `pg_cron` (`0 3 * * *` — diariamente às 00:00 BRT) com alerta em `public.notifications` |

---

## Como Atualizar Quando Sair Nova Nota Técnica da Sefin

1. **Baixar os novos Schemas XSD** em [gov.br/nfse](https://www.gov.br/nfse/pt-br) (*Documentação Técnica → Schemas XSD*).
2. **Substituir os arquivos** em `docs/nfse/sefin-layout/xsd/` e rodar:
   ```bash
   git diff docs/nfse/sefin-layout/xsd/
   ```
3. **Analisar o Diff**: identificar todas as tags adicionadas, removidas, renomeadas ou com nova regra de obrigatoriedade/tamanho.
4. **Atualizar a Matriz**: refletir as alterações em [`LAYOUT_MAPPING.md`](./LAYOUT_MAPPING.md) e, se houver novos campos, criar uma migration aditiva em `supabase/migrations/`.
5. **Atualizar o Builder XML**: ajustar `supabase/functions/nfse-sefin/dpsXmlBuilder.ts` (ou criar uma versão paralela para período de transição entre Homologação e Produção).
6. **Registrar abaixo no Changelog** e testar primeiro em **Produção Restrita (Homologação)** antes de liberar em Produção.

---

## Histórico de Versões (Changelog)

### `v1.00` — Base Inicial Sefin Nacional + IBS/CBS + Exportação
- Estrutura completa da DPS (`infDPS`, `prest`, `toma`, `serv`, `comExt`, `valores`, `tribMun`, `tribFed`, `totTrib`, `IBSCBS`).
- Suporte a tomador nacional (CNPJ/CPF) e tomador exterior (`NIF`, `cNaoNIF`, `endExt`, `cPais`).
- Suporte a cancelamento oficial via evento `e101101` (`cMotivo` + `xMotivo`).
- Suporte a Certificado A1 do Escritório (Procuração Eletrônica) e do Cliente.
