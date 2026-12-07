import React from 'react';
import type { MonthlyPerformance } from '../types/portfolio';
import { formatBtc, formatBrl, formatPct, formatUsd } from '../utils/calculations';

interface MonthlyTableProps {
  data: MonthlyPerformance[];
  usdBrlRate: number;
  selectedMonthKey: string | null;
  onSelectMonth: (monthKey: string | null) => void;
}

export const MonthlyTable: React.FC<MonthlyTableProps> = ({
  data,
  usdBrlRate,
  selectedMonthKey,
  onSelectMonth,
}) => {
  const reversed = [...data].reverse();

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Demonstrativo Mensal: Aportes vs. Resultado
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Separação clara entre aportes feitos no mês, resultado da estratégia e patrimônio final em BTC, USD e Real (R$)
          </p>
        </div>
        {selectedMonthKey && (
          <button
            type="button"
            onClick={() => onSelectMonth(null)}
            className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline self-start sm:self-auto"
          >
            Mostrar todos os meses
          </button>
        )}
      </div>

      {reversed.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Nenhum registro mensal disponível ainda.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Mês</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Aportes Líq. (BTC)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Aportes (USD / R$)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Lucro Estratégia (BTC)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Lucro Data (USD / R$)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Lucro Spot (USD / R$)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Patrimônio (BTC)</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Patrimônio (USD / R$)</th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">ROI (BTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {reversed.map((m) => {
                const isSelected = selectedMonthKey === m.monthKey;
                return (
                  <tr
                    key={m.monthKey}
                    onClick={() => onSelectMonth(isSelected ? null : m.monthKey)}
                    className={`h-11 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-amber-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2 pl-5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {m.monthLabel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {Math.abs(m.depositsNetBtc) > 0.00001
                        ? formatBtc(m.depositsNetBtc, true, 4)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {Math.abs(m.depositsNetUsd) > 1 ? (
                        <div>
                          <div>{formatUsd(m.depositsNetUsd, true, 0)}</div>
                          <div className="text-[11px] opacity-80">
                            {formatBrl(m.depositsNetUsd * usdBrlRate, true, 0)}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        m.pnlBtc >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatBtc(m.pnlBtc, true, 4)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        m.pnlUsdAtClose >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      <div>{formatUsd(m.pnlUsdAtClose, true, 0)}</div>
                      <div className="text-[11px] opacity-80">
                        {formatBrl(m.pnlUsdAtClose * usdBrlRate, true, 0)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      <div>{formatUsd(m.pnlUsdAtSpot, true, 0)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBrl(m.pnlUsdAtSpot * usdBrlRate, true, 0)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">
                      {formatBtc(m.endingBalanceBtc, false, 4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      <div>{formatUsd(m.endingBalanceUsdAtSpot, false, 0)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatBrl(m.endingBalanceUsdAtSpot * usdBrlRate, false, 0)}
                      </div>
                    </td>
                    <td
                      className={`py-2 pl-3 pr-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        m.roiBtcPct >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatPct(m.roiBtcPct, true, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
