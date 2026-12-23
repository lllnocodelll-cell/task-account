import React, { useState } from 'react';
import { Globe, Loader2, MapPin, Search } from 'lucide-react';
import { Input, SearchableSelect, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { supabase } from '../../utils/supabaseClient';
import { toTitleCase } from '../../utils/stringUtils';
import { useToast } from '../../contexts/ToastContext';
import {
  NfsePartyInfo,
  NfsePartyLocationScope,
  PARTY_NO_NIF_REASON_OPTIONS,
} from './nfseTypes';
import {
  formatCepDisplay,
  formatCpfCnpjDisplay,
  normalizeDocumentDigits,
} from './nfseCalculations';
import { lookupAddressByCep } from './nfseService';
import { NfseMunicipalityPicker } from './NfseMunicipalityPicker';
import { findCountryByCode, NFSE_COUNTRY_SELECT_OPTIONS } from './nfseCountries';

interface NfsePartyFieldsProps {
  value: NfsePartyInfo;
  onChange: (next: NfsePartyInfo) => void;
  entityLabel: string; // Ex.: 'Destinatário IBS/CBS' | 'Intermediário do Serviço'
}

/**
 * Componente reutilizável para preenchimento completo de Estabelecimento/Pessoa
 * conforme o padrão oficial do Emissor Nacional NFS-e (NT 009 v1.02):
 * - Destinatário para apuração do IBS/CBS (<dest> quando indDest = 1)
 * - Intermediário do Serviço (<interm>)
 */
export const NfsePartyFields: React.FC<NfsePartyFieldsProps> = ({
  value,
  onChange,
  entityLabel,
}) => {
  const { addToast } = useToast();
  const [isSearchingCnpj, setIsSearchingCnpj] = useState(false);
  const [isSearchingCep, setIsSearchingCep] = useState(false);

  const patch = (partial: Partial<NfsePartyInfo>) => {
    onChange({ ...value, ...partial });
  };

  const docDigits = normalizeDocumentDigits(value.document_number);
  const isCnpjReady = value.location_scope === 'brasil' && docDigits.length === 14;

  const handleSearchCnpj = async () => {
    if (docDigits.length !== 14) {
      addToast('warning', 'CNPJ inválido', `Informe um CNPJ com 14 dígitos para buscar o ${entityLabel}.`);
      return;
    }

    try {
      setIsSearchingCnpj(true);
      const { data, error } = await supabase.functions.invoke('fetch-cnpj', { body: { cnpj: docDigits } });
      if (error || !data || data.error) {
        throw new Error(error?.message || data?.error || 'Não foi possível consultar este CNPJ.');
      }

      patch({
        document_number: docDigits,
        legal_name: toTitleCase(String(data.razao_social || '').trim()) || value.legal_name,
        email: data.email ? String(data.email).trim().toLowerCase() : value.email,
        phone: data.ddd_telefone_1 || value.phone,
        zip_code: data.cep ? String(data.cep).replace(/\D/g, '') : value.zip_code,
        street: toTitleCase(String(data.logradouro || '').trim()) || value.street,
        street_number: data.numero ? String(data.numero).trim() : value.street_number,
        complement: toTitleCase(String(data.complemento || '').trim()) || value.complement,
        neighborhood: toTitleCase(String(data.bairro || '').trim()) || value.neighborhood,
        city: toTitleCase(String(data.municipio || '').trim()) || value.city,
        state: data.uf ? String(data.uf).trim().toUpperCase() : value.state,
        ibge_code: data.codigo_municipio_ibge ? String(data.codigo_municipio_ibge) : value.ibge_code,
      });
      addToast('success', 'CNPJ localizado', `Dados de ${entityLabel} preenchidos automaticamente.`);
    } catch (err: any) {
      addToast('error', 'Consulta CNPJ', err?.message || 'Falha ao consultar CNPJ.');
    } finally {
      setIsSearchingCnpj(false);
    }
  };

  const handleSearchCep = async (cepOverride?: string) => {
    if (value.location_scope !== 'brasil') return;
    const cepDigits = normalizeDocumentDigits(cepOverride ?? value.zip_code);
    if (cepDigits.length !== 8) {
      addToast('warning', 'CEP inválido', 'Informe um CEP válido com 8 dígitos para buscar.');
      return;
    }

    try {
      setIsSearchingCep(true);
      const addr = await lookupAddressByCep(cepDigits);
      patch({
        zip_code: addr.zipCode,
        street: addr.street || value.street,
        complement: value.complement || addr.complement,
        neighborhood: addr.neighborhood || value.neighborhood,
        city: addr.city || value.city,
        state: addr.state || value.state,
        ibge_code: addr.ibge || value.ibge_code,
      });
      addToast('success', 'Endereço localizado', `${addr.city}/${addr.state} preenchido automaticamente pelo CEP.`);
    } catch (err: any) {
      addToast('error', 'Consulta CEP', err?.message || 'Não foi possível consultar este CEP.');
    } finally {
      setIsSearchingCep(false);
    }
  };

  const handleScopeChange = (nextScope: NfsePartyLocationScope) => {
    if (nextScope === value.location_scope) return;
    patch({ location_scope: nextScope });
  };

  return (
    <div className="space-y-3.5">
      {/* Seletor de Localização: Brasil vs Exterior */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 glass-chat-item">
        <div className="flex items-center gap-2">
          {value.location_scope === 'exterior' ? (
            <Globe size={14} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
          ) : (
            <MapPin size={14} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
          )}
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Onde está localizado o estabelecimento/domicílio? *
          </span>
        </div>

        <div className="h-9 w-full sm:w-52 shrink-0 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => handleScopeChange('brasil')}
            className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
              value.location_scope === 'brasil'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Brasil
          </button>
          <button
            type="button"
            onClick={() => handleScopeChange('exterior')}
            className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
              value.location_scope === 'exterior'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Exterior
          </button>
        </div>
      </div>

      {/* BLOCO BRASIL */}
      {value.location_scope === 'brasil' ? (
        <div className="space-y-3">
          {/* Linha 1: CPF/CNPJ + Buscar CNPJ + Inscrição Municipal */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <Input
                label="CPF ou CNPJ *"
                value={formatCpfCnpjDisplay(value.document_number)}
                onChange={(e) =>
                  patch({ document_number: normalizeDocumentDigits(e.target.value).slice(0, 14) })
                }
                placeholder="000.000.000-00 ou 00.000.000/0001-00"
                className="glass-chat-field font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <Button
                type="button"
                variant="secondary"
                className="w-full h-10"
                loading={isSearchingCnpj}
                disabled={!isCnpjReady}
                onClick={() => void handleSearchCnpj()}
                icon={<Search size={14} />}
              >
                Buscar CNPJ
              </Button>
            </div>
            <div className="sm:col-span-4">
              <Input
                label="Inscrição Municipal (IM)"
                value={value.municipal_registration}
                onChange={(e) => patch({ municipal_registration: e.target.value })}
                placeholder="Opcional"
                className="glass-chat-field"
              />
            </div>
          </div>

          {/* Linha 2: Nome / Razão Social + Contato */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-5">
              <Input
                label="Nome / Razão Social *"
                value={value.legal_name}
                onChange={(e) => patch({ legal_name: e.target.value })}
                placeholder={`Nome ou razão social do ${entityLabel.toLowerCase()}`}
                className="glass-chat-field"
              />
            </div>
            <div className="lg:col-span-3">
              <Input
                label="Telefone"
                value={value.phone}
                onChange={(e) => patch({ phone: e.target.value })}
                placeholder="(11) 99999-9999"
                className="glass-chat-field"
              />
            </div>
            <div className="lg:col-span-4">
              <Input
                label="E-mail"
                type="email"
                value={value.email}
                onChange={(e) => patch({ email: e.target.value })}
                placeholder="contato@empresa.com.br"
                className="glass-chat-field"
              />
            </div>
          </div>

          {/* Linha 3: Endereço Nacional (CEP + Logradouro + Número + Complemento) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <div className="relative">
                <Input
                  label="CEP"
                  value={formatCepDisplay(value.zip_code)}
                  onChange={(e) => {
                    const rawVal = e.target.value;
                    patch({ zip_code: normalizeDocumentDigits(rawVal).slice(0, 8) });
                    if (normalizeDocumentDigits(rawVal).length === 8) {
                      void handleSearchCep(rawVal);
                    }
                  }}
                  placeholder="00000-000"
                  className="glass-chat-field pr-9"
                />
                <div className="absolute right-1.5 bottom-1.5">
                  <Tooltip content="Buscar endereço e código IBGE por CEP (ViaCEP)" position="top">
                    <button
                      type="button"
                      disabled={isSearchingCep}
                      onClick={() => void handleSearchCep()}
                      className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {isSearchingCep ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
            <div className="sm:col-span-5">
              <Input
                label="Logradouro"
                value={value.street}
                onChange={(e) => patch({ street: e.target.value })}
                placeholder="Rua / Avenida"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Número"
                value={value.street_number}
                onChange={(e) => patch({ street_number: e.target.value })}
                placeholder="S/N"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Complemento"
                value={value.complement}
                onChange={(e) => patch({ complement: e.target.value })}
                placeholder="Sala / Bloco"
                className="glass-chat-field"
              />
            </div>
          </div>

          {/* Linha 4: Bairro + Buscador Inteligente de Município IBGE */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <Input
                label="Bairro"
                value={value.neighborhood}
                onChange={(e) => patch({ neighborhood: e.target.value })}
                placeholder="Bairro"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-8">
              <NfseMunicipalityPicker
                label="Município / UF / Código IBGE"
                city={value.city}
                state={value.state}
                ibge={value.ibge_code}
                hasError={Boolean(value.city.trim()) && value.ibge_code.replace(/\D/g, '').length !== 7}
                placeholder="Buscar município (preenche UF e IBGE automaticamente)..."
                onSelect={({ city, state, ibge }) => patch({ city, state, ibge_code: ibge })}
                onClear={() => patch({ city: '', state: '', ibge_code: '' })}
              />
            </div>
          </div>
        </div>
      ) : (
        /* BLOCO EXTERIOR */
        <div className="space-y-3">
          {/* Linha 1: O NIF será informado? (Sim/Não) + Campo NIF ou Motivo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                O NIF será informado? *
              </label>
              <div className="h-10 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => patch({ inform_nif: true })}
                  className={`rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    value.inform_nif
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => patch({ inform_nif: false, no_nif_reason: value.no_nif_reason || '1' })}
                  className={`rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    !value.inform_nif
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Não
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              {value.inform_nif ? (
                <Input
                  label="NIF (Número de Identificação Fiscal) *"
                  value={value.nif}
                  onChange={(e) => patch({ nif: e.target.value })}
                  placeholder="Informe o número NIF no exterior"
                  className="glass-chat-field font-mono"
                />
              ) : (
                <Select
                  label="Motivo da não informação do NIF *"
                  value={value.no_nif_reason || '1'}
                  onChange={(e) => patch({ no_nif_reason: e.target.value })}
                  options={PARTY_NO_NIF_REASON_OPTIONS}
                  className="glass-chat-field"
                />
              )}
            </div>
          </div>

          {/* Linha 2: Nome / Razão Social + Contatos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-5">
              <Input
                label="Nome / Razão Social *"
                value={value.legal_name}
                onChange={(e) => patch({ legal_name: e.target.value })}
                placeholder={`Nome ou razão social do ${entityLabel.toLowerCase()}`}
                className="glass-chat-field"
              />
            </div>
            <div className="lg:col-span-3">
              <Input
                label="Telefone"
                value={value.phone}
                onChange={(e) => patch({ phone: e.target.value })}
                placeholder="+1 555-0100"
                className="glass-chat-field"
              />
            </div>
            <div className="lg:col-span-4">
              <Input
                label="E-mail"
                type="email"
                value={value.email}
                onChange={(e) => patch({ email: e.target.value })}
                placeholder="contact@company.com"
                className="glass-chat-field"
              />
            </div>
          </div>

          {/* Linha 3: Logradouro, Número, Complemento, Bairro */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <Input
                label="Logradouro"
                value={value.street}
                onChange={(e) => patch({ street: e.target.value })}
                placeholder="Street / Avenue / Road"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Número"
                value={value.street_number}
                onChange={(e) => patch({ street_number: e.target.value })}
                placeholder="S/N"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Complemento"
                value={value.complement}
                onChange={(e) => patch({ complement: e.target.value })}
                placeholder="Suite / Apt"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Bairro"
                value={value.neighborhood}
                onChange={(e) => patch({ neighborhood: e.target.value })}
                placeholder="District / Bairro"
                className="glass-chat-field"
              />
            </div>
          </div>

          {/* Linha 4: Cidade, Código Postal, Estado/Província/Região e País (Seletor ISO) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <Input
                label="Cidade"
                value={value.city}
                onChange={(e) => patch({ city: e.target.value })}
                placeholder="Ex.: Miami / Lisboa"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Código de Endereçamento Postal"
                value={value.zip_code}
                onChange={(e) => patch({ zip_code: e.target.value })}
                placeholder="Ex.: 10001 / SW1A 1AA"
                className="glass-chat-field font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Estado, província ou região"
                value={value.foreign_state_province}
                onChange={(e) => patch({ foreign_state_province: e.target.value })}
                placeholder="Ex.: Florida / Lisboa"
                className="glass-chat-field"
              />
            </div>
            <div className="sm:col-span-3">
              <SearchableSelect
                label="País *"
                placeholder="Selecione o país..."
                value={value.foreign_country_code}
                onChange={(code) => {
                  const found = findCountryByCode(code);
                  patch({
                    foreign_country_code: code,
                    foreign_country: found ? found.name : '',
                  });
                }}
                triggerClassName="glass-chat-field"
                options={NFSE_COUNTRY_SELECT_OPTIONS}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
