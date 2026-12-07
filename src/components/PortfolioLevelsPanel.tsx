import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, Pencil, Shield } from 'lucide-react';
import { computeExposureStatus, formatBrl, formatPct, formatUsd } from '../utils/calculations';

interface PortfolioLevelsPanelProps {
  totalPortfolioUsd: number;
  btcSpotPrice: number;
  usdBrlRate: number;
  protectedUsd: number;
  longUsd: number;
  exposureUpdatedAt?: string;
  onSaveExposure: (params: {
    protectedUsd: number;
    longUsd: number;
    exposureUpdatedAt: string;
    overrideTotalUsd?: number;
  }) => Promise<void>;
}

const LEVELS = [
  {
    id: 'NEUTRAL',
    code: 'Nível 1',
    name: 'Neutro',
    range: '0% – 25%',
    min: 0,
    max: 25,
    barColor: 'bg-sky-500',
  },
  {
    id: 'DEFENSIVE',
    code: 'Nível 2',
    name: 'Defensivo',
    range: '25% – 60%',
    min: 25,
    max: 60,
    barColor: 'bg-emerald-500',
  },
  {
    id: 'MODERATE',
    code: 'Nível 3',
    name: 'Moderado',
    range: '60% – 95%',
    min: 60,
    max: 95,
    barColor: 'bg-amber-500',
  },
  {
    id: 'FULL',
    code: 'Nível 4',
    name: 'Pleno',
    range: '95% – 110%',
    min: 95,
    max: 110,
    barColor: 'bg-orange-500',
  },
  {
    id: 'LEVERAGED',
    code: 'Nível 5',
    name: 'Alavancado',
    range: '> 110%',
    min: 110,
    max: 150,
    barColor: 'bg-rose-500',
  },
];

function formatBrasiliaNow(): string {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? '00';
    return `${get('day')}/${get('month')}/${get('year')} - ${get('hour')}:${get('minute')} (Horário de Brasília)`.slice(
      0,
      40
    );
  } catch {
    return new Date().toLocaleString('pt-BR').slice(0, 40);
  }
}

export const PortfolioLevelsPanel: React.FC<PortfolioLevelsPanelProps> = ({
  totalPortfolioUsd,
  btcSpotPrice,
  usdBrlRate,
  protectedUsd,
  longUsd,
  exposureUpdatedAt,
  onSaveExposure,
}) => {
  const [editing, setEditing] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [protectedInput, setProtectedInput] = useState(String(protectedUsd));
  const [longInput, setLongInput] = useState(String(longUsd));
  const [alertTotalUsd, setAlertTotalUsd] = useState<string>('');
  const [syncTotalToWallet, setSyncTotalToWallet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setProtectedInput(String(protectedUsd));
      setLongInput(String(longUsd));
    }
  }, [protectedUsd, longUsd, editing]);

  const effectiveProtected = editing ? Math.max(0, Number(protectedInput) || 0) : protectedUsd;
  const effectiveLong = editing ? Math.max(0, Number(longInput) || 0) : longUsd;
  const effectiveTotal =
    editing && syncTotalToWallet && Number(alertTotalUsd) > 0
      ? Number(alertTotalUsd)
      : totalPortfolioUsd;

  const status = useMemo(
    () => computeExposureStatus(effectiveTotal, effectiveProtected, effectiveLong),
    [effectiveTotal, effectiveProtected, effectiveLong]
  );

  // Position on 0% -> 150% scale
  const markerLeftPct = Math.max(0, Math.min(100, (status.deltaPct / 150) * 100));

  const levelToneClass =
    status.levelId === 'SHORT_NET'
      ? 'text-indigo-600 dark:text-indigo-400'
      : status.levelId === 'NEUTRAL'
      ? 'text-sky-600 dark:text-sky-400'
      : status.levelId === 'DEFENSIVE'
      ? 'text-emerald-600 dark:text-emerald-400'
      : status.levelId === 'MODERATE'
      ? 'text-amber-600 dark:text-amber-400'
      : status.levelId === 'FULL'
      ? 'text-orange-600 dark:text-orange-400'
      : 'text-rose-600 dark:text-rose-400';

  const handleParseAlertText = () => {
    setParseFeedback(null);
    const totalMatch = pasteText.match(/Total:\s*\$?([\d.,]+)/i);
    const protMatch = pasteText.match(/Protegido:\s*\$?([\d.,]+)/i);
    const longMatch = pasteText.match(/Posi[çc][ãa]o\s+Long:\s*\$?([\d.,]+)/i);

    const parseNum = (raw?: string) => {
      if (!raw) return null;
      // Handle formats like 32897.96 or 32,897.96 or 32.897,96
      let normalized = raw.trim();
      if (normalized.includes(',') && normalized.includes('.')) {
        normalized =
          normalized.lastIndexOf(',') > normalized.lastIndexOf('.')
            ? normalized.replace(/\./g, '').replace(',', '.')
            : normalized.replace(/,/g, '');
      } else if (normalized.includes(',')) {
        normalized = normalized.replace(',', '.');
      }
      const n = Number(normalized);
      return Number.isFinite(n) ? n : null;
    };

    const pTotal = parseNum(totalMatch?.[1]);
    const pProt = parseNum(protMatch?.[1]);
    const pLong = parseNum(longMatch?.[1]);

    if (pProt === null && pLong === null && pTotal === null) {
      setParseFeedback(
        'Não foi possível identificar Total, Protegido ou Posição Long no texto.'
      );
      return;
    }

    if (pProt !== null) setProtectedInput(String(pProt));
    if (pLong !== null) setLongInput(String(pLong));
    if (pTotal !== null) {
      setAlertTotalUsd(String(pTotal));
      setSyncTotalToWallet(true);
    }
    setParseFeedback('Parâmetros preenchidos a partir do texto.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const pVal = Math.max(0, Number(protectedInput) || 0);
      const lVal = Math.max(0, Number(longInput) || 0);
      const overrideTot =
        syncTotalToWallet && Number(alertTotalUsd) > 0
          ? Number(alertTotalUsd)
          : undefined;

      await onSaveExposure({
        protectedUsd: pVal,
        longUsd: lVal,
        exposureUpdatedAt: formatBrasiliaNow(),
        overrideTotalUsd: overrideTot,
      });
      setEditing(false);
      setShowPasteBox(false);
      setParseFeedback(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Status da Carteira em Níveis (BTCUSD Cross)
            </h2>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className={`text-sm font-semibold ${levelToneClass}`}>
              {status.levelCode} — {status.levelLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {status.levelDescription}
            {exposureUpdatedAt ? ` · Leitura: ${exposureUpdatedAt}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Atualizar Proteção / Long
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setShowPasteBox(false);
                setParseFeedback(null);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancelar Edição
            </button>
          )}
        </div>
      </div>

      {/* Inline Editor when active */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="mt-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Parâmetros Cross Margin (BTCUSD)
            </div>
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              {showPasteBox ? 'Ocultar importador de texto' : 'Colar texto do alerta 🔔'}
            </button>
          </div>

          {showPasteBox && (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Cole aqui seu resumo (ex:\nTotal: $32897.96 USD\nProtegido: $5080 USD (cross)\nPosição Long: $2500 USD (cross))`}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleParseAlertText}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Extrair Valores do Texto
                </button>
                {parseFeedback && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {parseFeedback}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Protegido — Short Cross (USD)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={protectedInput}
                onChange={(e) => setProtectedInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Posição Long Cross (USD)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={longInput}
                onChange={(e) => setLongInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Total da Carteira (USD)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={syncTotalToWallet ? alertTotalUsd : totalPortfolioUsd.toFixed(2)}
                onChange={(e) => {
                  setSyncTotalToWallet(true);
                  setAlertTotalUsd(e.target.value);
                }}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {syncTotalToWallet && Number(alertTotalUsd) > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncTotalToWallet}
                onChange={(e) => setSyncTotalToWallet(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-amber-500 focus:ring-amber-500"
              />
              Atualizar também o saldo diário da carteira para{' '}
              <span className="font-mono font-semibold">
                {formatUsd(Number(alertTotalUsd), false, 2)} (
                {(Number(alertTotalUsd) / Math.max(btcSpotPrice, 1)).toFixed(4)} BTC)
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {saving ? 'Salvando...' : 'Salvar Níveis'}
            </button>
          </div>
        </form>
      )}

      {/* 4 Core Cross Parameters Grid */}
      <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="pb-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total na Carteira (BTCUSD)
          </div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatUsd(status.totalUsd, false, 2)}
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            {formatBrl(status.totalUsd * usdBrlRate, false, 0)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {(status.totalUsd / Math.max(btcSpotPrice, 1)).toFixed(4)} BTC (base 100%)
          </div>
        </div>

        <div className="pb-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-sky-500" />
            Protegido (cross)
          </div>
          <div className="mt-1 text-lg font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
            {formatUsd(status.protectedUsd, false, 0)}
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            {formatBrl(status.protectedUsd * usdBrlRate, false, 0)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            % Protegida: {formatPct(status.protectedPct, false, 2)}
          </div>
        </div>

        <div className="pb-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Posição Long (cross)
          </div>
          <div className="mt-1 text-lg font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatUsd(status.longUsd, false, 0)}
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            {formatBrl(status.longUsd * usdBrlRate, false, 0)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            % Longada: {formatPct(status.longPct, false, 2)}
          </div>
        </div>

        <div className="pb-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Exposição Total (Delta)
          </div>
          <div className={`mt-1 text-lg font-mono font-bold tabular-nums ${levelToneClass}`}>
            {formatPct(status.deltaPct, false, 2)}
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            {formatUsd(status.netDeltaUsd, false, 0)} · {formatBrl(status.netDeltaUsd * usdBrlRate, false, 0)}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Delta líquido exposto ao BTC
          </div>
        </div>
      </div>

      {/* Visual Multi-Level Exposure Meter */}
      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
          <span>Escala de Exposição Líquida (Delta)</span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            Atual: {formatPct(status.deltaPct, false, 2)} ({status.levelCode})
          </span>
        </div>

        <div className="relative">
          {/* Segmented Bar (0-25, 25-60, 60-95, 95-110, 110-150) */}
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
            {LEVELS.map((lvl) => {
              const widthPct = ((lvl.max - lvl.min) / 150) * 100;
              const isActive = status.levelId === lvl.id;
              return (
                <div
                  key={lvl.id}
                  style={{ width: `${widthPct}%` }}
                  className={`${lvl.barColor} h-full transition-opacity ${
                    isActive ? 'opacity-100' : 'opacity-30'
                  }`}
                />
              );
            })}
          </div>

          {/* Current Delta Marker */}
          <div
            className="absolute -top-1 w-1 h-4.5 rounded-full bg-slate-900 dark:bg-white shadow-xs transition-all duration-200"
            style={{ left: `calc(${markerLeftPct}% - 2px)` }}
          />
        </div>

        {/* Level Legend Grid */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
          {LEVELS.map((lvl) => {
            const isActive = status.levelId === lvl.id;
            return (
              <div
                key={lvl.id}
                className={`px-2.5 py-1.5 rounded-md border transition-colors ${
                  isActive
                    ? 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white font-semibold'
                    : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="truncate">
                  {lvl.code} · {lvl.name}
                </div>
                <div className="font-mono tabular-nums text-[10px] opacity-80">
                  {lvl.range}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
