import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { DailySnapshot } from '../types/portfolio';
import { formatBtc, formatBrl, formatPct, formatUsd } from '../utils/calculations';

interface DailyUpdateModalProps {
  isOpen: boolean;
  currentBalanceBtc: number;
  btcSpotPrice: number;
  usdBrlRate: number;
  editingSnapshot: DailySnapshot | null;
  onClose: () => void;
  onSaveDailyUpdate: (snapshot: DailySnapshot, newSpotPrice: number) => Promise<void>;
}

type InputMode = 'NEW_BALANCE' | 'DAILY_PNL';

export const DailyUpdateModal: React.FC<DailyUpdateModalProps> = ({
  isOpen,
  currentBalanceBtc,
  btcSpotPrice,
  usdBrlRate,
  editingSnapshot,
  onClose,
  onSaveDailyUpdate,
}) => {
  const [mode, setMode] = useState<InputMode>('NEW_BALANCE');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 16));
  const [newBalanceInput, setNewBalanceInput] = useState(currentBalanceBtc.toFixed(4));
  const [dailyPnlInput, setDailyPnlInput] = useState('0.0050');
  const [spotInput, setSpotInput] = useState(String(Math.round(btcSpotPrice)));
  const [notes, setNotes] = useState('Atualização diária da carteira');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingSnapshot) {
      setMode('DAILY_PNL');
      setDate(editingSnapshot.date.slice(0, 16));
      setDailyPnlInput(String(editingSnapshot.pnlBtc));
      setNewBalanceInput(editingSnapshot.resultingBalanceBtc.toFixed(4));
      setSpotInput(String(Math.round(editingSnapshot.btcPrice)));
      setNotes(editingSnapshot.notes ?? 'Atualização diária da carteira');
    } else {
      setMode('NEW_BALANCE');
      setDate(new Date().toISOString().slice(0, 16));
      setNewBalanceInput(currentBalanceBtc.toFixed(4));
      setDailyPnlInput('0.0050');
      setSpotInput(String(Math.round(btcSpotPrice)));
      setNotes('Atualização diária da carteira');
    }
  }, [isOpen, editingSnapshot, currentBalanceBtc, btcSpotPrice]);

  const preview = useMemo(() => {
    const spot = Math.max(1, Number(spotInput) || btcSpotPrice);
    let pnlBtc = 0;
    let resultingBalanceBtc = currentBalanceBtc;

    if (mode === 'NEW_BALANCE') {
      resultingBalanceBtc = Math.max(0, Number(newBalanceInput) || 0);
      const baseBalance = editingSnapshot
        ? currentBalanceBtc - editingSnapshot.pnlBtc
        : currentBalanceBtc;
      pnlBtc = resultingBalanceBtc - baseBalance;
    } else {
      pnlBtc = Number(dailyPnlInput) || 0;
      const baseBalance = editingSnapshot
        ? editingSnapshot.resultingBalanceBtc - editingSnapshot.pnlBtc
        : currentBalanceBtc;
      resultingBalanceBtc = Math.max(0, baseBalance + pnlBtc);
    }

    const pnlUsd = pnlBtc * spot;
    const resultingUsd = resultingBalanceBtc * spot;
    const dailyRoiPct =
      currentBalanceBtc > 0 ? (pnlBtc / currentBalanceBtc) * 100 : 0;

    return {
      spot,
      pnlBtc,
      pnlUsd,
      resultingBalanceBtc,
      resultingUsd,
      dailyRoiPct,
    };
  }, [
    mode,
    newBalanceInput,
    dailyPnlInput,
    spotInput,
    btcSpotPrice,
    currentBalanceBtc,
    editingSnapshot,
  ]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveDailyUpdate(
        {
          id: editingSnapshot?.id ?? `snap-day-${Date.now()}`,
          date,
          pnlBtc: preview.pnlBtc,
          btcPrice: preview.spot,
          resultingBalanceBtc: preview.resultingBalanceBtc,
          source: editingSnapshot?.source ?? 'DAILY_UPDATE',
          notes: notes.trim() || 'Atualização diária',
        },
        preview.spot
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingSnapshot ? 'Editar Atualização' : 'Atualização Diária da Carteira'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Atualize o saldo em BTC e a cotação do dia para medir a evolução real da estratégia
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!editingSnapshot && (
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Saldo anterior registrado
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatBtc(currentBalanceBtc, false, 4)} ·{' '}
                {formatUsd(currentBalanceBtc * btcSpotPrice, false, 0)} ·{' '}
                {formatBrl(currentBalanceBtc * btcSpotPrice * usdBrlRate, false, 0)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMode('NEW_BALANCE')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'NEW_BALANCE'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Informar Novo Saldo (BTC)
            </button>
            <button
              type="button"
              onClick={() => setMode('DAILY_PNL')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === 'DAILY_PNL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Informar Lucro / Perda (BTC)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Data / Hora
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            {mode === 'NEW_BALANCE' ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Saldo Atual Total (BTC)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.0001"
                  value={newBalanceInput}
                  onChange={(e) => setNewBalanceInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Resultado do Dia (BTC)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={dailyPnlInput}
                  onChange={(e) => setDailyPnlInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Cotação BTC/USD
              </label>
              <input
                type="number"
                min="100"
                step="50"
                value={spotInput}
                onChange={(e) => setSpotInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Observação
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Fechamento do dia na corretora"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 grid grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Resultado</div>
              <div
                className={`font-mono font-semibold tabular-nums mt-0.5 ${
                  preview.pnlBtc >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatBtc(preview.pnlBtc, true, 4)}
              </div>
              <div className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {formatUsd(preview.pnlUsd, true, 0)} ·{' '}
                {formatBrl(preview.pnlUsd * usdBrlRate, true, 0)}
              </div>
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400">Variação (%)</div>
              <div
                className={`font-mono font-semibold tabular-nums mt-0.5 ${
                  preview.dailyRoiPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatPct(preview.dailyRoiPct, true, 2)}
              </div>
            </div>

            <div>
              <div className="text-slate-500 dark:text-slate-400">Patrimônio</div>
              <div className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {formatBtc(preview.resultingBalanceBtc, false, 4)}
              </div>
              <div className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                {formatUsd(preview.resultingUsd, false, 0)} ·{' '}
                {formatBrl(preview.resultingUsd * usdBrlRate, false, 0)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {saving
                ? 'Salvando...'
                : editingSnapshot
                ? 'Salvar Alterações'
                : 'Confirmar Atualização'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
