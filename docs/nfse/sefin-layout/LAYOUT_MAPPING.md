# Matriz de Mapeamento — XML DPS (Sefin Nacional) × Banco de Dados

Referência para auditoria de campos entre o layout oficial da **DPS v1.00** e as tabelas do módulo NFS-e no Supabase.

---

## 1. Identificação da DPS (`DPS/infDPS`)

| Tag XML | Obrig. | Origem no Banco / Sistema | Observações |
| :--- | :---: | :--- | :--- |
| `@Id` | Sim | `nfse_invoices.dps_id` | 45 chars: `DPS` + `cLocEmi(7)` + `tpInsc(1)` + `nInsc(14)` + `serie(5)` + `nDPS(15)` |
| `tpAmb` | Sim | `nfse_patterns.environment` | `1` = Produção, `2` = Homologação |
| `dhEmi` | Sim | `nfse_invoices.issue_date` + hora atual | ISO 8601 com fuso (`YYYY-MM-DDTHH:mm:ss-03:00`) |
| `verAplic` | Sim | Constante `Contadoor_1.0` | Identificação da aplicação emissora |
| `serie` | Sim | `nfse_patterns.dps_series` | Até 5 dígitos |
| `nDPS` | Sim | `consume_next_dps_number(...)` | Sequencial atômico (1 a 15 dígitos) |
| `dCompet` | Sim | `payload_snapshot.dps_competence_date` | Formato `YYYY-MM-DD` |
| `tpEmit` | Sim | Constante `1` | `1` = Prestador |
| `finNFSe` | Sim | `nfse_pattern_services.fin_nfse` / `nfse_invoices.fin_nfse` | NT 009: `0`=Regular, `1`=Crédito, `2`=Débito |
| `cLocEmi` | Sim | `nfse_patterns.emitter_ibge_code` | Código IBGE 7 dígitos do emitente |
| `indDest` | Sim | `nfse_pattern_recipients.ind_dest` / `nfse_invoices.ind_dest` | NT 009 (após `toma`): `0`=Próprio Tomador, `1`=Diferente |

---

## 2. Prestador (`infDPS/prest`)

| Tag XML | Obrig. | Origem no Banco | Observações |
| :--- | :---: | :--- | :--- |
| `CNPJ` / `CPF` | Sim | `nfse_patterns.emitter_cnpj` | 14 dígitos (CNPJ) ou 11 dígitos (CPF) |
| `IM` | Cond. | `nfse_patterns.emitter_municipal_registration` | Opcional conforme município |
| `regTrib/opSimpNac` | Sim | `nfse_patterns.simples_optant` | `nao_optante`→`1`, `mei`→`2`, `me_epp`→`3` |
| `regTrib/regApTribSN` | Cond. | `nfse_patterns.simples_apuration_regime` | Obrigatório quando `opSimpNac = 3` (`1`, `2`, `3`) |
| `regTrib/regEspTrib` | Sim | `nfse_patterns.special_tax_regime` | `0` a `6` |

---

## 3. Tomador (`infDPS/toma`)

| Tag XML | Obrig. | Origem no Banco | Observações |
| :--- | :---: | :--- | :--- |
| `CNPJ` / `CPF` / `NIF` | Cond. | `nfse_invoices.recipient_document` | Conforme `document_type` |
| `cNaoNIF` | Cond. | `nfse_pattern_recipients.no_nif_reason` / `manual_recipient.no_nif_reason` | Quando exterior sem NIF (`0`, `1`, `2`) |
| `IM` | Não | `nfse_pattern_recipients.municipal_registration` | Inscrição municipal do tomador |
| `xNome` | Sim | `nfse_invoices.recipient_name` | Razão social / Nome completo |
| `end/endNac/cMun` | Cond. | `ibge_code` (7 dígitos) | Endereço nacional |
| `end/endNac/CEP` | Cond. | `zip_code` (8 dígitos) | Endereço nacional |
| `end/endExt/cPais` | Cond. | `foreign_country_code` (ISO 2 letras) | Endereço exterior |
| `end/endExt/cEndPost` | Cond. | `foreign_postal_code` | Código postal exterior |
| `end/endExt/xCidade` | Cond. | `city` | Cidade exterior |
| `end/endExt/xEstProvReg` | Cond. | `foreign_state_province` | Estado/Província/Região exterior |
| `end/xLgr`, `nro`, `xCpl`, `xBairro` | Cond. | `street`, `street_number`, `complement`, `neighborhood` | Logradouro completo |
| `fone` / `email` | Não | `phone` / `email` | Contato do tomador |

---

## 4. Serviço (`infDPS/serv`)

| Tag XML | Obrig. | Origem no Banco | Observações |
| :--- | :---: | :--- | :--- |
| `locPrest/cLocPrestacao` | Sim | `payload_snapshot.supply_location.ibge` | IBGE 7 dígitos do local da prestação |
| `cServ/cTribNac` | Sim | `nfse_invoices.national_code` | 6 dígitos (LC 116 nacional) |
| `cServ/cTribMun` | Não | `nfse_invoices.municipal_code` | Código municipal quando aplicável |
| `cServ/xDescServ` | Sim | `nfse_invoices.service_description` | Descrição com tags já resolvidas |
| `cServ/cNBS` | Cond. | `nfse_invoices.nbs_code` | 9 dígitos (obrigatório em exportação/NBS) |
| `comExt/mdPrestacao` | Cond. | `export_comex.mode` | `1`..`4` |
| `comExt/vincPrest` | Cond. | `export_comex.party_link` | `0`..`6`, `9` |
| `comExt/tpMoeda` | Cond. | `export_comex.currency_code` | Código ISO numérico (ex.: `220`, `818`) |
| `comExt/vServMoeda` | Cond. | `export_comex.foreign_amount` | Valor em moeda estrangeira |
| `comExt/mecAFComexP` | Cond. | `export_comex.mec_comex_emitter` | `00`..`07` |
| `comExt/mecAFComexT` | Cond. | `export_comex.mec_comex_recipient` | `00` |
| `comExt/movTempBens` | Cond. | `export_comex.temp_goods_link` | `0`, `1`, `2` |
| `comExt/mdic` | Cond. | `export_comex.mdic_share` | `0` (Não) / `1` (Sim) |
| `infoCompl/xInfComp` | Não | `payload_snapshot.additional_info` | Informações complementares / Nº Pedido |

---

## 5. Valores e Tributos (`infDPS/valores`)

| Tag XML | Obrig. | Origem no Banco | Observações |
| :--- | :---: | :--- | :--- |
| `vServPrest/vServ` | Sim | `nfse_invoices.gross_amount` | Valor bruto dos serviços |
| `vDescCondIncond/vDescIncond` | Não | `nfse_invoices.discount_amount` | Desconto incondicionado |
| `vDescCondIncond/vDescCond` | Não | `payload_snapshot.conditional_discount` | Desconto condicionado |
| `vDedRed/vDR` | Não | `nfse_invoices.deductions_amount` | Dedução/redução da base ISSQN |
| `trib/tribMun/tribISSQN` | Sim | `payload_snapshot.iss_operation_nature` | `tributavel`→`1`, `imune`→`2`, `exportacao`→`3`, `nao_incidencia`→`4` |
| `trib/tribMun/tpImunidade` | Cond. | `nfse_pattern_services.iss_immunity_type` | Obrigatório se `tribISSQN = 2` |
| `trib/tribMun/tpRetISSQN` | Sim | `nfse_invoices.iss_retained` | `1` = Não retido, `2` = Retido pelo tomador |
| `trib/tribMun/pAliq` | Cond. | `nfse_invoices.iss_rate` | Alíquota ISSQN (%) |
| `trib/tribFed/piscofins/CST` | Cond. | `nfse_pattern_services.pis_cofins_cst` | `00`..`09` |
| `trib/tribFed/piscofins/vBCPisCofins` | Cond. | `nfse_invoices.csrf_base` | Base PIS/COFINS |
| `trib/tribFed/piscofins/pAliqPis` | Cond. | `nfse_pattern_services.pis_rate` | Alíquota PIS (%) |
| `trib/tribFed/piscofins/pAliqCofins` | Cond. | `nfse_pattern_services.cofins_rate` | Alíquota COFINS (%) |
| `trib/tribFed/piscofins/vPis` / `vCofins` | Cond. | `payload_snapshot.tax_split_amounts` | Valores desdobrados |
| `trib/tribFed/piscofins/tpRetPisCofins` | Cond. | `nfse_invoices.pis_cofins_csll_type` | `0`, `3`..`9` |
| `trib/tribFed/vRetCP` | Cond. | `nfse_invoices.inss_amount` | INSS retido |
| `trib/tribFed/vRetIRRF` | Cond. | `nfse_invoices.irrf_amount` | IRRF retido |
| `trib/tribFed/vRetCSLL` | Cond. | `payload_snapshot.tax_split_amounts.csll_amount` | CSLL retida |
| `trib/totTrib/pTotTribSN` / `vTotTrib` | Sim | `nfse_invoices.approx_tax_amount` | Tributos aproximados (Lei 12.741 / IBPT) |
| `IBSCBS` (NT 009 v1.02) | Cond. | `payload_snapshot.ibs_cbs` + `recipient_flags.use_consumption` | `indFinal`, `cIndOp`, `valores/trib/gIBSCBS/CST` e `cClassTrib` |
