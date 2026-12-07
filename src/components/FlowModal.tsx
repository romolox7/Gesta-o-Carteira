import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CapitalFlow } from '../types/portfolio';
import { formatBrl, formatUsd } from '../utils/calculations';

interface FlowModalProps {
  isOpen: boolean;
  btcSpotPrice: number;
  usdBrlRate: number;
  editingFlow: CapitalFlow | null;
  onClose: () => void;
  onSaveFlow: (flow: CapitalFlow) => Promise<void>;
}

export const FlowModal: React.FC<FlowModalProps> = ({
  isOpen,
  btcSpotPrice,
  usdBrlRate,
  editingFlow,
  onClose,
  onSaveFlow,
}) => {
  const nowIso = new Date().toISOString().slice(0, 16);

  const [date, setDate] = useState(nowIso);
  const [type, setType] = useState<'DEPOSIT' | 'WITHDRAWAL'>('DEPOSIT');
  const [amountBtc, setAmountBtc] = useState('0.25');
  const [btcPriceAtFlow, setBtcPriceAtFlow] = useState(String(Math.round(btcSpotPrice)));
  const [description, setDescription] = useState('Aporte de BTC na carteira');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingFlow) {
      setDate(editingFlow.date.slice(0, 16));
      setType(editingFlow.type);
      setAmountBtc(String(editingFlow.amountBtc));
      setBtcPriceAtFlow(String(editingFlow.btcPriceAtFlow));
      setDescription(editingFlow.description);
    } else {
      setDate(new Date().toISOString().slice(0, 16));
      setType('DEPOSIT');
      setAmountBtc('0.25');
      setBtcPriceAtFlow(String(Math.round(btcSpotPrice)));
      setDescription('Aporte de BTC na carteira');
    }
  }, [isOpen, editingFlow, btcSpotPrice]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountBtc);
    const px = Number(btcPriceAtFlow);
    if (!amt || amt <= 0 || !px || px <= 0) return;

    setSaving(true);
    try {
      await onSaveFlow({
        id: editingFlow?.id ?? `flow-${Date.now()}`,
        date,
        type,
        amountBtc: amt,
        btcPriceAtFlow: px,
        description:
          description.trim() ||
          (type === 'DEPOSIT' ? 'Aporte em BTC' : 'Retirada em BTC'),
      });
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
              {editingFlow ? 'Editar Aporte / Retirada' : 'Registrar Aporte ou Retirada'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mantém o valor investido separado do rendimento real da estratégia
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
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setType('DEPOSIT')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                type === 'DEPOSIT'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Aporte na Carteira (+)
            </button>
            <button
              type="button"
              onClick={() => setType('WITHDRAWAL')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                type === 'WITHDRAWAL'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Retirada / Saque (−)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Data
              </label>
              <input
                type="datetime-local"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Quantidade (BTC)
              </label>
              <input
                type="number"
                min="0.0001"
                step="0.0001"
                value={amountBtc}
                onChange={(e) => setAmountBtc(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Cotação BTC (USD)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={btcPriceAtFlow}
                onChange={(e) => setBtcPriceAtFlow(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Equivalente na data (USD / Real)
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatUsd((Number(amountBtc) || 0) * (Number(btcPriceAtFlow) || 0), false, 0)} ·{' '}
              {formatBrl(
                (Number(amountBtc) || 0) * (Number(btcPriceAtFlow) || 0) * usdBrlRate,
                false,
                0
              )}
            </span>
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
              {saving ? 'Salvando...' : editingFlow ? 'Salvar Alterações' : 'Salvar Movimentação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
