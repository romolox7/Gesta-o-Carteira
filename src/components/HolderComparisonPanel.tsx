import React from 'react';
import { Scale, TrendingDown, TrendingUp } from 'lucide-react';
import type { PortfolioMetrics } from '../types/portfolio';
import { formatBrl, formatBtc, formatPct, formatUsd } from '../utils/calculations';

interface HolderComparisonPanelProps {
  metrics: PortfolioMetrics;
  usdBrlRate: number;
}

export const HolderComparisonPanel: React.FC<HolderComparisonPanelProps> = ({
  metrics,
  usdBrlRate,
}) => {
  const isAhead = metrics.alphaVsHolderBtc >= 0;
  const hasPortfolio =
    metrics.netDepositedBtc > 0 || metrics.currentBtc > 0;

  const managedBrl = metrics.currentUsd * usdBrlRate;
  const holderBrl = metrics.netDepositedValueAtSpotUsd * usdBrlRate;
  const alphaBrl = metrics.alphaVsHolderUsd * usdBrlRate;

  const roiDiffPp = metrics.roiUsdVsCostPct - metrics.holderRoiUsdVsCostPct;
  const multiplier =
    metrics.netDepositedBtc > 0
      ? metrics.currentBtc / metrics.netDepositedBtc
      : 1;

  // Bar proportions for visual comparison
  const maxBtcScale = Math.max(
    metrics.currentBtc,
    metrics.netDepositedBtc,
    0.0001
  );
  const managedWidthPct = Math.min(100, (metrics.currentBtc / maxBtcScale) * 100);
  const holderWidthPct = Math.min(
    100,
    (metrics.netDepositedBtc / maxBtcScale) * 100
  );

  const ddDiffPp = metrics.maxDrawdownUsdPct - metrics.holderMaxDrawdownUsdPct;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Scale className="w-4 h-4 text-amber-500 shrink-0" />
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Comparação: Carteira com Gestão vs. Apenas Holder
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Simulação exata com os mesmos aportes e saques caso você apenas guardasse BTC sem operar derivativos inversos
          </p>
        </div>

        {hasPortfolio && (
          <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
            {isAhead ? (
              <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <span
              className={
                isAhead
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {isAhead
                ? `Gestão superando Holder em ${formatBtc(metrics.alphaVsHolderBtc, true, 4)} (${formatPct(metrics.alphaVsHolderPct, true, 2)})`
                : `Holder à frente da Gestão em ${formatBtc(Math.abs(metrics.alphaVsHolderBtc), false, 4)} (${formatPct(metrics.alphaVsHolderPct, true, 2)})`}
            </span>
          </div>
        )}
      </div>

      {!hasPortfolio ? (
        <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Registre seus aportes e saldo atual para comparar o desempenho da gestão ativa contra o BTC parado (Holder).
        </div>
      ) : (
        <>
          {/* 3-Card Summary: Gestão vs Holder vs Alpha */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Com Gestão */}
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Com Gestão Ativa
                </span>
                <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                  {multiplier.toFixed(2)}x Holder
                </span>
              </div>
              <div className="mt-2 text-xl font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {formatBtc(metrics.currentBtc, false, 4)}
              </div>
              <div className="mt-1 text-xs font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {formatUsd(metrics.currentUsd, false, 0)} · {formatBrl(managedBrl, false, 0)}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-amber-500/20 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <span>Retorno USD s/ custo</span>
                <span className="font-semibold">
                  {formatPct(metrics.roiUsdVsCostPct, true, 2)}
                </span>
              </div>
            </div>

            {/* Apenas Holder */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Se Apenas Holder (BTC)
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Base 1,00x
                </span>
              </div>
              <div className="mt-2 text-xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {formatBtc(metrics.netDepositedBtc, false, 4)}
              </div>
              <div className="mt-1 text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                {formatUsd(metrics.netDepositedValueAtSpotUsd, false, 0)} ·{' '}
                {formatBrl(holderBrl, false, 0)}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>Retorno USD s/ custo</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatPct(metrics.holderRoiUsdVsCostPct, true, 2)}
                </span>
              </div>
            </div>

            {/* Diferença Líquida (Alpha) */}
            <div
              className={`rounded-lg border p-4 ${
                isAhead
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : 'border-rose-500/30 bg-rose-500/5'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Ganho Extra da Gestão
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    isAhead
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatPct(metrics.alphaVsHolderPct, true, 2)}
                </span>
              </div>
              <div
                className={`mt-2 text-xl font-mono font-bold tabular-nums ${
                  isAhead
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatBtc(metrics.alphaVsHolderBtc, true, 4)}
              </div>
              <div className="mt-1 text-xs font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {formatUsd(metrics.alphaVsHolderUsd, true, 0)} ·{' '}
                {formatBrl(alphaBrl, true, 0)}
              </div>
              <div
                className={`mt-2.5 pt-2.5 border-t flex items-center justify-between text-[11px] font-mono tabular-nums ${
                  isAhead
                    ? 'border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'border-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span>Excesso de retorno USD</span>
                <span className="font-semibold">
                  {roiDiffPp >= 0 ? '+' : ''}
                  {roiDiffPp.toFixed(2).replace('.', ',')} p.p.
                </span>
              </div>
            </div>
          </div>

          {/* Visual Comparative Bars + Detailed Metrics Matrix */}
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Visual Bars */}
            <div className="lg:col-span-5 space-y-3.5">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Com Gestão Ativa
                  </span>
                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {formatBtc(metrics.currentBtc, false, 4)} · {formatBrl(managedBrl, false, 0)}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${managedWidthPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Apenas Holder (BTC Parado)
                  </span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatBtc(metrics.netDepositedBtc, false, 4)} · {formatBrl(holderBrl, false, 0)}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-slate-400 dark:bg-slate-500 transition-all duration-300"
                    style={{ width: `${holderWidthPct}%` }}
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAhead
                  ? `Cada 1,0000 BTC mantido na estratégia rendeu o equivalente a ${multiplier.toFixed(4).replace('.', ',')} BTC em comparação ao Holder puro.`
                  : 'No momento, manter os Bitcoins parados sem operar derivativos teria preservado mais BTC.'}
              </p>
            </div>

            {/* Structured Comparison Table */}
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Indicador</th>
                    <th className="py-2 px-3 text-right">Com Gestão</th>
                    <th className="py-2 px-3 text-right">Apenas Holder</th>
                    <th className="py-2 pl-3 text-right">Diferença</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  <tr>
                    <td className="py-2 pr-3 font-sans font-medium text-slate-700 dark:text-slate-300">
                      Acúmulo de BTC
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-amber-600 dark:text-amber-400">
                      {formatPct(metrics.roiBtcPct, true, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500 dark:text-slate-400">
                      0,00%
                    </td>
                    <td
                      className={`py-2 pl-3 text-right font-semibold ${
                        isAhead
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatPct(metrics.alphaVsHolderPct, true, 2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans font-medium text-slate-700 dark:text-slate-300">
                      Retorno sobre Custo (USD / R$)
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatPct(metrics.roiUsdVsCostPct, true, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">
                      {formatPct(metrics.holderRoiUsdVsCostPct, true, 2)}
                    </td>
                    <td
                      className={`py-2 pl-3 text-right font-semibold ${
                        roiDiffPp >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {roiDiffPp >= 0 ? '+' : ''}
                      {roiDiffPp.toFixed(2).replace('.', ',')} p.p.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans font-medium text-slate-700 dark:text-slate-300">
                      Drawdown Máximo (USD)
                    </td>
                    <td className="py-2 px-3 text-right text-slate-800 dark:text-slate-200">
                      {formatPct(metrics.maxDrawdownUsdPct, false, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500 dark:text-slate-400">
                      {formatPct(metrics.holderMaxDrawdownUsdPct, false, 2)}
                    </td>
                    <td
                      className={`py-2 pl-3 text-right font-semibold ${
                        ddDiffPp >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {ddDiffPp >= 0 ? 'Menor em ' : 'Maior em '}
                      {Math.abs(ddDiffPp).toFixed(2).replace('.', ',')}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans font-medium text-slate-700 dark:text-slate-300">
                      Drawdown Máximo (BTC)
                    </td>
                    <td className="py-2 px-3 text-right text-rose-600 dark:text-rose-400">
                      {formatPct(metrics.maxDrawdownBtcPct, false, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-500 dark:text-slate-400">
                      0,00%
                    </td>
                    <td className="py-2 pl-3 text-right text-slate-500 dark:text-slate-400">
                      Risco operacional
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
