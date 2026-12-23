import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronUp, Globe, MapPin, Pencil, RotateCcw, Users } from 'lucide-react';
import { Toggle } from '../ui/Toggle';
import { Tooltip } from '../ui/Tooltip';
import { SearchableSelect } from '../ui/Input';
import { NfseMunicipalityPicker } from './NfseMunicipalityPicker';
import { findIbgeMunicipalityByNameAndState, loadIbgeMunicipalities } from './nfseMunicipalities';
import { findCountryByCode, NFSE_SUPPLY_COUNTRY_SELECT_OPTIONS } from './nfseCountries';

export interface IssLocationValue {
  city: string;
  state: string;
  ibge: string;
}

interface NfseIssLocationsBarProps {
  /** Chave de contexto para recalcular automaticamente se Fornecimento == Incidência ao trocar serviço/padrão */
  contextKey?: string;
  supplyCountryCode?: string;
  supply: IssLocationValue;
  incidence: IssLocationValue;
  emitterLocation?: IssLocationValue | null;
  recipientLocation?: IssLocationValue | null;
  onChangeSupplyCountryCode?: (countryCode: string) => void;
  onChangeSupply: (next: IssLocationValue) => void;
  onChangeIncidence: (next: IssLocationValue) => void;
}

/**
 * Faixa resumo minimalista de Local do Fornecimento e Local de Incidência do ISSQN
 * com alertas de pendência, edição sob demanda (transição suave), busca oficial IBGE
 * e atalhos rápidos de Prestador / Tomador.
 */
export const NfseIssLocationsBar: React.FC<NfseIssLocationsBarProps> = ({
  contextKey,
  supplyCountryCode = 'BR',
  supply,
  incidence,
  emitterLocation,
  recipientLocation,
  onChangeSupplyCountryCode,
  onChangeSupply,
  onChangeIncidence,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const normalizedCountryCode = (supplyCountryCode || 'BR').trim().toUpperCase().slice(0, 2) || 'BR';
  const isForeignSupply = normalizedCountryCode !== 'BR';
  const supplyCountryInfo = findCountryByCode(normalizedCountryCode);

  const computeIsSame = (a: IssLocationValue, b: IssLocationValue) =>
    (a.city || '').trim().toLowerCase() === (b.city || '').trim().toLowerCase() &&
    (a.state || '').trim().toUpperCase() === (b.state || '').trim().toUpperCase() &&
    (a.ibge || '').replace(/\D/g, '') === (b.ibge || '').replace(/\D/g, '');

  const [sameAsSupply, setSameAsSupply] = useState<boolean>(() => computeIsSame(supply, incidence));

  useEffect(() => {
    setSameAsSupply(computeIsSame(supply, incidence));
    setIsEditing(false);
  }, [contextKey]);

  const status = useMemo(() => {
    const supplyCity = (supply.city || '').trim();
    const supplyState = (supply.state || '').trim().toUpperCase();
    const supplyIbge = (supply.ibge || '').replace(/\D/g, '');

    const incidenceCity = (incidence.city || '').trim();
    const incidenceState = (incidence.state || '').trim().toUpperCase();
    const incidenceIbge = (incidence.ibge || '').replace(/\D/g, '');

    const isSameLocation =
      !isForeignSupply &&
      sameAsSupply &&
      supplyCity.toLowerCase() === incidenceCity.toLowerCase() &&
      supplyState === incidenceState &&
      supplyIbge === incidenceIbge;

    const supplyCityMissing = !isForeignSupply && !supplyCity;
    const supplyStateMissing = !isForeignSupply && supplyState.length !== 2;
    const supplyIbgeInvalid = !isForeignSupply && supplyIbge.length !== 7;

    const incidenceCityMissing = !isForeignSupply && !isSameLocation && !incidenceCity;
    const incidenceStateMissing = !isForeignSupply && !isSameLocation && incidenceState.length !== 2;
    const incidenceIbgeInvalid = !isForeignSupply && !isSameLocation && incidenceIbge.length !== 7;

    const missingItems: string[] = [];
    if (supplyCityMissing) missingItems.push('Município do Fornecimento');
    if (supplyStateMissing) missingItems.push('UF do Fornecimento');
    if (supplyIbgeInvalid) {
      missingItems.push(
        supplyIbge.length === 0
          ? 'Código IBGE do Fornecimento'
          : 'Código IBGE do Fornecimento (precisa ter 7 dígitos)'
      );
    }
    if (!isSameLocation) {
      if (incidenceCityMissing) missingItems.push('Município de Incidência do ISSQN');
      if (incidenceStateMissing) missingItems.push('UF de Incidência do ISSQN');
      if (incidenceIbgeInvalid) {
        missingItems.push(
          incidenceIbge.length === 0
            ? 'Código IBGE de Incidência do ISSQN'
            : 'Código IBGE de Incidência do ISSQN (precisa ter 7 dígitos)'
        );
      }
    }

    const onlyIbgeMissing =
      missingItems.length > 0 &&
      !supplyCityMissing &&
      !supplyStateMissing &&
      !incidenceCityMissing &&
      !incidenceStateMissing;

    return {
      supplyCity,
      supplyState,
      supplyIbge,
      incidenceCity,
      incidenceState,
      incidenceIbge,
      isSameLocation,
      supplyCityMissing,
      supplyStateMissing,
      supplyIbgeInvalid,
      incidenceCityMissing,
      incidenceStateMissing,
      incidenceIbgeInvalid,
      missingItems,
      hasMissing: missingItems.length > 0,
      onlyIbgeMissing,
    };
  }, [supply, incidence, sameAsSupply, isForeignSupply]);

  const hasEmitterLoc = Boolean(
    emitterLocation && (emitterLocation.city?.trim() || emitterLocation.state?.trim() || emitterLocation.ibge?.trim())
  );
  const hasRecipientLoc = Boolean(
    recipientLocation && (recipientLocation.city?.trim() || recipientLocation.ibge?.replace(/\D/g, ''))
  );

  const applyLocationWithIbgeResolve = async (
    source: IssLocationValue,
    target: 'both' | 'supply' | 'incidence'
  ) => {
    let city = (source.city || '').trim();
    let state = (source.state || '').trim().toUpperCase().slice(0, 2);
    let ibge = (source.ibge || '').replace(/\D/g, '').slice(0, 7);

    if (ibge.length !== 7 && city) {
      try {
        const list = await loadIbgeMunicipalities();
        const match = findIbgeMunicipalityByNameAndState(list, city, state);
        if (match) {
          city = match.name;
          state = match.state;
          ibge = match.ibge;
        }
      } catch {
        // segue com os dados disponíveis
      }
    }

    const nextLoc = { city, state, ibge };
    if (target === 'both') {
      onChangeSupply(nextLoc);
      onChangeIncidence(nextLoc);
    } else if (target === 'supply') {
      onChangeSupply(nextLoc);
    } else {
      onChangeIncidence(nextLoc);
    }
  };

  return (
    <div
      className={`rounded-xl border transition-colors overflow-hidden ${
        status.hasMissing
          ? 'bg-amber-50/55 dark:bg-amber-500/10 border-amber-300/80 dark:border-amber-500/35'
          : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/80 glass-chat-item'
      }`}
    >
      {/* Linha Resumo Compacta */}
      <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`p-1.5 rounded-lg shrink-0 mt-0.5 sm:mt-0 ${
              status.hasMissing
                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400'
                : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {status.hasMissing ? (
              <MapPin size={14} />
            ) : isForeignSupply ? (
              <Globe size={14} />
            ) : (
              <MapPin size={14} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 text-xs">
            {/* Resumo: Local do Fornecimento */}
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                Fornecimento
              </span>
              {isForeignSupply ? (
                <>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                    {supplyCountryInfo ? `${supplyCountryInfo.name} (${supplyCountryInfo.code})` : normalizedCountryCode}
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
                    Exterior
                  </span>
                </>
              ) : (
                <>
                  {status.supplyCity || status.supplyState ? (
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {status.supplyCity || 'Sem município'}
                      {status.supplyState ? ` / ${status.supplyState}` : ' / Sem UF'}
                    </span>
                  ) : (
                    <span className="font-medium italic text-amber-700 dark:text-amber-300">Não informado</span>
                  )}
                  {status.supplyIbgeInvalid ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
                      {status.supplyIbge.length === 0 ? 'Sem IBGE' : `IBGE ${status.supplyIbge} (7 díg.)`}
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/70">
                      IBGE {status.supplyIbge}
                    </span>
                  )}
                </>
              )}
            </div>

            {!isForeignSupply && (
              <>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-600 select-none">•</span>

                {/* Resumo: Local de Incidência do ISSQN */}
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                    Incidência ISSQN
                  </span>
                  {status.isSameLocation ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300">
                      Mesmo local
                    </span>
                  ) : (
                    <>
                      {status.incidenceCity || status.incidenceState ? (
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {status.incidenceCity || 'Sem município'}
                          {status.incidenceState ? ` / ${status.incidenceState}` : ' / Sem UF'}
                        </span>
                      ) : (
                        <span className="font-medium italic text-amber-700 dark:text-amber-300">Não informado</span>
                      )}
                      {status.incidenceIbgeInvalid ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30">
                          {status.incidenceIbge.length === 0 ? 'Sem IBGE' : `IBGE ${status.incidenceIbge} (7 díg.)`}
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/70">
                          IBGE {status.incidenceIbge}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Badge de Pendência + Botão Alterar / Recolher */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {status.hasMissing && (
            <Tooltip content={`Pendente: ${status.missingItems.join(' • ')}`} position="top">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 cursor-help">
                <AlertTriangle size={11} className="shrink-0" />
                <span>
                  {status.onlyIbgeMissing
                    ? 'IBGE pendente'
                    : `${status.missingItems.length} ${status.missingItems.length === 1 ? 'pendência' : 'pendências'}`}
                </span>
              </span>
            </Tooltip>
          )}

          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
              isEditing
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/35'
                : status.hasMissing
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {isEditing ? (
              <>
                <ChevronUp size={13} />
                <span>Recolher</span>
              </>
            ) : (
              <>
                <Pencil size={12} />
                <span>{status.hasMissing ? 'Preencher' : 'Alterar locais'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Painel Expansível Sob Demanda com Transição Suave */}
      <div
        aria-hidden={!isEditing}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
          isEditing ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-3.5 pb-3.5 pt-3 border-t border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-900/35 space-y-3">
            {/* País do Fornecimento (Brasil = município IBGE; Exterior = cPaisPrestacao, desabilita município) */}
            {onChangeSupplyCountryCode && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <SearchableSelect
                    label="País do Fornecimento *"
                    placeholder="Selecione o país..."
                    value={normalizedCountryCode}
                    clearable={false}
                    onChange={(code) => onChangeSupplyCountryCode((code || 'BR').toUpperCase())}
                    triggerClassName="glass-chat-field"
                    options={NFSE_SUPPLY_COUNTRY_SELECT_OPTIONS}
                  />
                </div>
                <div className="md:col-span-7">
                  {isForeignSupply ? (
                    <div className="h-10 px-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
                      <Globe size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="truncate">
                        Prestação no exterior (<strong className="font-mono">{normalizedCountryCode}</strong>) — município desabilitado conforme XSD Sefin.
                      </span>
                    </div>
                  ) : (
                    <div className="h-10 px-3 rounded-xl bg-white/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Toggle
                          checked={sameAsSupply}
                          onChange={(checked) => {
                            setSameAsSupply(checked);
                            if (checked) {
                              onChangeIncidence({ ...supply });
                            }
                          }}
                        />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                          Incidência no mesmo município
                        </span>
                      </div>
                      {sameAsSupply && (
                        <div className="flex items-center gap-1 shrink-0">
                          {hasEmitterLoc && emitterLocation && (
                            <Tooltip content="Preencher com o município e código IBGE do Prestador" position="top">
                              <button
                                type="button"
                                onClick={() => void applyLocationWithIbgeResolve(emitterLocation, 'both')}
                                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                              >
                                <RotateCcw size={11} />
                                <span>Prestador</span>
                              </button>
                            </Tooltip>
                          )}
                          {hasRecipientLoc && recipientLocation && (
                            <Tooltip
                              content={`Preencher com o município do Tomador (${recipientLocation.city || '—'}${recipientLocation.state ? `/${recipientLocation.state}` : ''})`}
                              position="top"
                            >
                              <button
                                type="button"
                                onClick={() => void applyLocationWithIbgeResolve(recipientLocation, 'both')}
                                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors cursor-pointer"
                              >
                                <Users size={11} />
                                <span>Tomador</span>
                              </button>
                            </Tooltip>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Seletores Inteligentes de Município (somente quando País = Brasil) */}
            {!isForeignSupply && (
              <div className={`grid grid-cols-1 gap-3 ${sameAsSupply ? '' : 'md:grid-cols-2'}`}>
                <NfseMunicipalityPicker
                  label={
                    sameAsSupply
                      ? 'Município de Fornecimento e Incidência do ISSQN *'
                      : 'Local do Fornecimento *'
                  }
                  city={supply.city}
                  state={supply.state}
                  ibge={supply.ibge}
                  hasError={
                    status.supplyCityMissing || status.supplyStateMissing || status.supplyIbgeInvalid
                  }
                  headerAction={
                    !sameAsSupply && hasEmitterLoc && emitterLocation ? (
                      <Tooltip content="Copiar município e IBGE do Prestador" position="top">
                        <button
                          type="button"
                          onClick={() => void applyLocationWithIbgeResolve(emitterLocation, 'supply')}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                        >
                          <RotateCcw size={11} />
                          <span>Usar do Prestador</span>
                        </button>
                      </Tooltip>
                    ) : undefined
                  }
                  onSelect={(next) => {
                    onChangeSupply(next);
                    if (sameAsSupply) onChangeIncidence(next);
                  }}
                  onClear={() => {
                    const empty = { city: '', state: '', ibge: '' };
                    onChangeSupply(empty);
                    if (sameAsSupply) onChangeIncidence(empty);
                  }}
                />

                {!sameAsSupply && (
                  <NfseMunicipalityPicker
                    label="Local de Incidência do ISSQN *"
                    city={incidence.city}
                    state={incidence.state}
                    ibge={incidence.ibge}
                    hasError={
                      status.incidenceCityMissing ||
                      status.incidenceStateMissing ||
                      status.incidenceIbgeInvalid
                    }
                    headerAction={
                      hasRecipientLoc && recipientLocation ? (
                        <Tooltip
                          content={`Usar município do Tomador (${recipientLocation.city || '—'}${recipientLocation.state ? `/${recipientLocation.state}` : ''})`}
                          position="top"
                        >
                          <button
                            type="button"
                            onClick={() => void applyLocationWithIbgeResolve(recipientLocation, 'incidence')}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                          >
                            <Users size={11} />
                            <span>Usar do Tomador</span>
                          </button>
                        </Tooltip>
                      ) : undefined
                    }
                    onSelect={(next) => onChangeIncidence(next)}
                    onClear={() => onChangeIncidence({ city: '', state: '', ibge: '' })}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
