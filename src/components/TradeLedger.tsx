import React, { useMemo, useState } from 'react';
import { Download, Pencil, Trash2 } from 'lucide-react';
import type { CapitalFlow, DailySnapshot } from '../types/portfolio';
import { formatBtc, formatBrl, formatUsd } from '../utils/calculations';

interface TradeLedgerProps {
  flows: CapitalFlow[];
  snapshots: DailySnapshot[];
  btcSpotPrice: number;
  usdBrlRate: number;
  selectedMonthKey: string | null;
  onClearMonthFilter: () => void;
  onEditFlow: (flow: CapitalFlow) => void;
  onDeleteFlow: (id: string) => void;
  onEditSnapshot: (snapshot: DailySnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
  onOpenNewFlow: () => void;
  onOpenDailyUpdate: () => void;
}

type LedgerTab = 'DAILY' | 'FLOWS';

export const TradeLedger: React.FC<TradeLedgerProps> = ({
  flows,
  snapshots,
  btcSpotPrice,
  usdBrlRate,
  selectedMonthKey,
  onClearMonthFilter,
  onEditFlow,
  onDeleteFlow,
  onEditSnapshot,
  onDeleteSnapshot,
  onOpenNewFlow,
  onOpenDailyUpdate,
}) => {
  const [activeTab, setActiveTab] = useState<LedgerTab>('DAILY');

  const filteredSnapshots = useMemo(() => {
    return [...snapshots]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((s) => {
        if (selectedMonthKey) {
          const dt = new Date(s.date);
          const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          if (key !== selectedMonthKey) return false;
        }
        return true;
      });
  }, [snapshots, selectedMonthKey]);

  const sortedFlows = useMemo(() => {
    return [...flows]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((f) => {
        if (selectedMonthKey) {
          const dt = new Date(f.date);
          const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
          if (key !== selectedMonthKey) return false;
        }
        return true;
      });
  }, [flows, selectedMonthKey]);

  const exportCsv = () => {
    const headers = [
      'Tipo',
      'Data',
      'Descricao',
      'Variacao_BTC',
      'Cotacao_BTC_USD',
      'Valor_USD_Na_Data',
      'Valor_BRL_Na_Data',
      'Saldo_Resultante_BTC',
    ];
    const snapRows = filteredSnapshots.map((s) => [
      s.source === 'INITIAL_HISTORY' ? 'Historico_Inicial' : 'Atualizacao_Diaria',
      s.date,
      `"${(s.notes ?? '').replace(/"/g, '""')}"`,
      s.pnlBtc.toFixed(6),
      s.btcPrice.toFixed(2),
      (s.pnlBtc * s.btcPrice).toFixed(2),
      (s.pnlBtc * s.btcPrice * usdBrlRate).toFixed(2),
      s.resultingBalanceBtc.toFixed(6),
    ]);
    const flowRows = sortedFlows.map((f) => {
      const signed = f.type === 'DEPOSIT' ? f.amountBtc : -f.amountBtc;
      return [
        f.type === 'DEPOSIT' ? 'Aporte' : 'Saque',
        f.date,
        `"${f.description.replace(/"/g, '""')}"`,
        signed.toFixed(6),
        f.btcPriceAtFlow.toFixed(2),
        (signed * f.btcPriceAtFlow).toFixed(2),
        (signed * f.btcPriceAtFlow * usdBrlRate).toFixed(2),
        '',
      ];
    });
    const csvContent = [
      headers.join(','),
      ...snapRows.map((r) => r.join(',')),
      ...flowRows.map((r) => r.join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bitmargin_carteira_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setActiveTab('DAILY')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'DAILY'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Atualizações Diárias ({snapshots.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('FLOWS')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'FLOWS'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Aportes & Retiradas ({flows.length})
            </button>
          </div>

          {selectedMonthKey && (
            <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
              <span>Mês filtrado: {selectedMonthKey}</span>
              <button
                type="button"
                onClick={onClearMonthFilter}
                className="underline hover:no-underline"
              >
                Limpar
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={exportCsv}
            disabled={snapshots.length === 0 && flows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
          {activeTab === 'DAILY' ? (
            <button
              type="button"
              onClick={onOpenDailyUpdate}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              + Atualizar Dia
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNewFlow}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              + Novo Aporte / Saque
            </button>
          )}
        </div>
      </div>

      {activeTab === 'DAILY' &&
        (filteredSnapshots.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Nenhuma atualização diária registrada ainda.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Registre diariamente o novo saldo da carteira para acompanhar a evolução em BTC e Dólar.
            </p>
            <button
              type="button"
              onClick={onOpenDailyUpdate}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Registrar Atualização Diária
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Data</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Origem · Observação</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cotação BTC</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Resultado (BTC)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Resultado (USD / R$)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Patrimônio (BTC)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Patrimônio (USD / R$)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredSnapshots.map((s) => (
                  <tr
                    key={s.id}
                    className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2 pl-5 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(s.date).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {s.source === 'INITIAL_HISTORY'
                          ? 'Histórico Inicial'
                          : 'Atualização Diária'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {s.notes || 'Sem observações'}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatUsd(s.btcPrice, false, 0)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        s.pnlBtc >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatBtc(s.pnlBtc, true, 4)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        s.pnlBtc >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      <div>{formatUsd(s.pnlBtc * s.btcPrice, true, 0)}</div>
                      <div className="text-[11px] opacity-80">
                        {formatBrl(s.pnlBtc * s.btcPrice * usdBrlRate, true, 0)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">
                      {formatBtc(s.resultingBalanceBtc, false, 4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      <div>{formatUsd(s.resultingBalanceBtc * s.btcPrice, false, 0)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBrl(s.resultingBalanceBtc * s.btcPrice * usdBrlRate, false, 0)}
                      </div>
                    </td>
                    <td className="py-2 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSnapshot(s)}
                          aria-label={`Editar atualização ${s.id}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSnapshot(s.id)}
                          aria-label={`Excluir atualização ${s.id}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {activeTab === 'FLOWS' &&
        (sortedFlows.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Nenhum aporte ou retirada registrado.
            </p>
            <button
              type="button"
              onClick={onOpenNewFlow}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Registrar Aporte Inicial
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Data</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Tipo</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Descrição</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Valor (BTC)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Cotação na Data</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Custo na Data (USD / R$)</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Hoje (USD / R$)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {sortedFlows.map((f) => {
                  const signedBtc = f.type === 'DEPOSIT' ? f.amountBtc : -f.amountBtc;
                  const valAtFlow = signedBtc * f.btcPriceAtFlow;
                  const valAtSpot = signedBtc * btcSpotPrice;
                  return (
                    <tr
                      key={f.id}
                      className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 pl-5 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {new Date(f.date).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            f.type === 'DEPOSIT'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {f.type === 'DEPOSIT' ? 'Aporte +' : 'Retirada −'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {f.description}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          f.type === 'DEPOSIT'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {formatBtc(signedBtc, true, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatUsd(f.btcPriceAtFlow, false, 0)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        <div>{formatUsd(valAtFlow, true, 0)}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatBrl(valAtFlow * usdBrlRate, true, 0)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <div>{formatUsd(valAtSpot, true, 0)}</div>
                        <div className="text-[11px] opacity-80">
                          {formatBrl(valAtSpot * usdBrlRate, true, 0)}
                        </div>
                      </td>
                      <td className="py-2 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditFlow(f)}
                            aria-label={`Editar movimentação ${f.id}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFlow(f.id)}
                            aria-label={`Excluir movimentação ${f.id}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  );
};
