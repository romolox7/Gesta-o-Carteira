import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { CapitalFlow, DailySnapshot, PortfolioProfile } from '../types/portfolio';
import { formatBtc, formatBrl, formatUsd } from '../utils/calculations';

interface MonthlySeedRow {
  id: string;
  month: string; // YYYY-MM
  pnlBtc: string;
  btcPrice: string;
}

interface WalletSetupModalProps {
  isOpen: boolean;
  currentBtcSpot: number;
  usdBrlRate: number;
  existingProfile: PortfolioProfile | null;
  onClose: () => void;
  onSubmitSetup: (params: {
    profile: Omit<PortfolioProfile, 'id'>;
    initialFlow: CapitalFlow;
    initialSnapshots: DailySnapshot[];
    clearPrevious: boolean;
  }) => Promise<void>;
}

export const WalletSetupModal: React.FC<WalletSetupModalProps> = ({
  isOpen,
  currentBtcSpot,
  usdBrlRate,
  existingProfile,
  onClose,
  onSubmitSetup,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [portfolioName, setPortfolioName] = useState(
    existingProfile?.portfolioName ?? 'Carteira Inversa BTC'
  );
  const [exchange, setExchange] = useState(existingProfile?.exchange ?? 'Deribit');
  const [startedAt, setStartedAt] = useState(existingProfile?.startedAt ?? todayStr);
  const [initialCapitalBtc, setInitialCapitalBtc] = useState('1.0000');
  const [initialBtcPrice, setInitialBtcPrice] = useState(String(Math.round(currentBtcSpot)));
  const [currentBalanceBtc, setCurrentBalanceBtc] = useState('1.0000');
  const [spotPriceNow, setSpotPriceNow] = useState(String(Math.round(currentBtcSpot)));
  const [monthlyRows, setMonthlyRows] = useState<MonthlySeedRow[]>([]);
  const [clearPrevious, setClearPrevious] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const computed = useMemo(() => {
    const initCap = Math.max(0, Number(initialCapitalBtc) || 0);
    const curBal = Math.max(0, Number(currentBalanceBtc) || 0);
    const spot = Math.max(1, Number(spotPriceNow) || currentBtcSpot);
    const totalPriorPnlBtc = curBal - initCap;
    const allocatedMonthlyBtc = monthlyRows.reduce(
      (acc, r) => acc + (Number(r.pnlBtc) || 0),
      0
    );
    const remainderBtc = totalPriorPnlBtc - allocatedMonthlyBtc;

    return {
      initCap,
      curBal,
      spot,
      totalPriorPnlBtc,
      allocatedMonthlyBtc,
      remainderBtc,
    };
  }, [initialCapitalBtc, currentBalanceBtc, spotPriceNow, currentBtcSpot, monthlyRows]);

  if (!isOpen) return null;

  const handleAddMonthRow = () => {
    const d = new Date();
    d.setMonth(d.getMonth() - (monthlyRows.length + 1));
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setMonthlyRows((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}-${prev.length}`,
        month: ym,
        pnlBtc: '0.0000',
        btcPrice: String(Math.round(computed.spot)),
      },
    ]);
  };

  const handleUpdateMonthRow = (
    id: string,
    field: keyof MonthlySeedRow,
    val: string
  ) => {
    setMonthlyRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: val } : r))
    );
  };

  const handleRemoveMonthRow = (id: string) => {
    setMonthlyRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const initCap = Number(initialCapitalBtc);
    const initPx = Number(initialBtcPrice);
    const curBal = Number(currentBalanceBtc);
    const spotNow = Number(spotPriceNow);

    if (!initCap || initCap <= 0 || !initPx || initPx <= 0 || curBal < 0 || !spotNow || spotNow <= 0) {
      setErrorMsg('Preencha valores válidos maiores que zero para capital e cotações.');
      return;
    }

    setSaving(true);
    try {
      const startIso = `${startedAt}T09:00`;
      const initialFlow: CapitalFlow = {
        id: `flow-init-${Date.now()}`,
        date: startIso,
        type: 'DEPOSIT',
        amountBtc: initCap,
        btcPriceAtFlow: initPx,
        description: `Capital inicial (${exchange.trim() || 'Corretora'})`,
      };

      const initialSnapshots: DailySnapshot[] = [];
      let runningBal = initCap;

      const sortedRows = [...monthlyRows].sort((a, b) => a.month.localeCompare(b.month));
      sortedRows.forEach((r, idx) => {
        const pnl = Number(r.pnlBtc) || 0;
        const px = Math.max(1, Number(r.btcPrice) || spotNow);
        if (Math.abs(pnl) > 0.0000001) {
          runningBal = Math.max(0, runningBal + pnl);
          initialSnapshots.push({
            id: `snap-hist-${Date.now()}-${idx}`,
            date: `${r.month}-28T18:00`,
            pnlBtc: pnl,
            btcPrice: px,
            resultingBalanceBtc: runningBal,
            source: 'INITIAL_HISTORY',
            notes: `Resultado mensal importado (${r.month})`,
          });
        }
      });

      const remainingPnl = curBal - runningBal;
      if (Math.abs(remainingPnl) > 0.000005) {
        initialSnapshots.push({
          id: `snap-hist-base-${Date.now()}`,
          date: `${todayStr}T09:00`,
          pnlBtc: remainingPnl,
          btcPrice: spotNow,
          resultingBalanceBtc: curBal,
          source: 'INITIAL_HISTORY',
          notes:
            sortedRows.length > 0
              ? 'Ajuste de saldo acumulado até a data atual'
              : 'Resultado acumulado anterior até a data atual',
        });
      }

      await onSubmitSetup({
        profile: {
          portfolioName: portfolioName.trim() || 'Carteira Inversa BTC',
          exchange: exchange.trim() || 'Deribit',
          btcSpotPrice: spotNow,
          startedAt,
          setupCompleted: true,
        },
        initialFlow,
        initialSnapshots,
        clearPrevious,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao salvar configuração da carteira.'
      );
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
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Configurar Minha Carteira Atual
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Informe seu saldo real em Bitcoin hoje e o capital inicial para começar as atualizações diárias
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nome da Carteira
              </label>
              <input
                type="text"
                value={portfolioName}
                onChange={(e) => setPortfolioName(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Corretora Principal
              </label>
              <input
                type="text"
                value={exchange}
                onChange={(e) => setExchange(e.target.value)}
                placeholder="Ex: Deribit, Bybit, Binance"
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Data de Início
              </label>
              <input
                type="date"
                value={startedAt}
                onChange={(e) => setStartedAt(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                1. Capital Inicial Investido
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Valor Inicial (BTC)
                  </label>
                  <input
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    value={initialCapitalBtc}
                    onChange={(e) => setInitialCapitalBtc(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    BTC/USD no Início
                  </label>
                  <input
                    type="number"
                    min="100"
                    step="50"
                    value={initialBtcPrice}
                    onChange={(e) => setInitialBtcPrice(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                2. Saldo Atual da Carteira Hoje
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Saldo Atual (BTC)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.0001"
                    value={currentBalanceBtc}
                    onChange={(e) => setCurrentBalanceBtc(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    BTC/USD Hoje
                  </label>
                  <input
                    type="number"
                    min="100"
                    step="50"
                    value={spotPriceNow}
                    onChange={(e) => setSpotPriceNow(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Calculated Summary */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Patrimônio Hoje</div>
              <div className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {formatBtc(computed.curBal, false, 4)}
              </div>
              <div className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                {formatUsd(computed.curBal * computed.spot, false, 0)} ·{' '}
                {formatBrl(computed.curBal * computed.spot * usdBrlRate, false, 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                Lucro/Prejuízo Acumulado
              </div>
              <div
                className={`font-mono font-semibold tabular-nums mt-0.5 ${
                  computed.totalPriorPnlBtc >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatBtc(computed.totalPriorPnlBtc, true, 4)}
              </div>
              <div className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {formatUsd(computed.totalPriorPnlBtc * computed.spot, true, 0)} ·{' '}
                {formatBrl(computed.totalPriorPnlBtc * computed.spot * usdBrlRate, true, 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                Saldo não alocado em meses
              </div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {formatBtc(computed.remainderBtc, true, 4)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Será lançado na data de hoje
              </div>
            </div>
          </div>

          {/* Optional Past Monthly Breakdown for Bar Chart */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Histórico Mensal Anterior (Opcional)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Adicione seus fechamentos de meses passados para preencher o gráfico de barras desde o início
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddMonthRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar Mês
              </button>
            </div>

            {monthlyRows.length > 0 && (
              <div className="space-y-2">
                {monthlyRows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="month"
                      value={row.month}
                      onChange={(e) =>
                        handleUpdateMonthRow(row.id, 'month', e.target.value)
                      }
                      className="col-span-4 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      step="0.0001"
                      value={row.pnlBtc}
                      onChange={(e) =>
                        handleUpdateMonthRow(row.id, 'pnlBtc', e.target.value)
                      }
                      placeholder="Lucro BTC (ex: 0.045)"
                      className="col-span-4 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      min="100"
                      step="100"
                      value={row.btcPrice}
                      onChange={(e) =>
                        handleUpdateMonthRow(row.id, 'btcPrice', e.target.value)
                      }
                      placeholder="BTC/USD"
                      className="col-span-3 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMonthRow(row.id)}
                      aria-label="Remover mês"
                      className="col-span-1 p-1.5 text-slate-400 hover:text-rose-500 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={clearPrevious}
              onChange={(e) => setClearPrevious(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-amber-500 focus:ring-amber-500"
            />
            Substituir lançamentos anteriores por esta configuração inicial
          </label>

          {errorMsg && (
            <div className="text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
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
              {saving ? 'Salvando...' : 'Salvar Minha Carteira'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
