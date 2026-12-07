import React, { useMemo, useState } from 'react';
import type { MonthlyPerformance } from '../types/portfolio';
import { formatBtc, formatBrl, formatPct, formatUsd } from '../utils/calculations';

interface MonthlyPnlBarChartProps {
  data: MonthlyPerformance[];
  btcSpotPrice: number;
  usdBrlRate: number;
  selectedMonthKey: string | null;
  onSelectMonth?: (monthKey: string | null) => void;
}

type BarUnit = 'BTC' | 'USD_CLOSE' | 'USD_SPOT' | 'BRL_SPOT';

export const MonthlyPnlBarChart: React.FC<MonthlyPnlBarChartProps> = ({
  data,
  btcSpotPrice,
  usdBrlRate,
  selectedMonthKey,
  onSelectMonth,
}) => {
  const [unit, setUnit] = useState<BarUnit>('BTC');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMonths = useMemo(
    () => data.filter((d) => d.tradeCount > 0 || Math.abs(d.pnlBtc) > 0.000001),
    [data]
  );

  const availableYears = useMemo(() => {
    return Array.from(new Set(activeMonths.map((d) => String(d.year)))).sort();
  }, [activeMonths]);

  const filteredData = useMemo(() => {
    if (yearFilter === 'ALL') return activeMonths;
    return activeMonths.filter((d) => String(d.year) === yearFilter);
  }, [activeMonths, yearFilter]);

  const getValue = (item: MonthlyPerformance) => {
    if (unit === 'BTC') return item.pnlBtc;
    if (unit === 'USD_CLOSE') return item.pnlUsdAtClose;
    if (unit === 'BRL_SPOT') return item.pnlUsdAtSpot * usdBrlRate;
    return item.pnlUsdAtSpot;
  };

  const summary = useMemo(() => {
    if (filteredData.length === 0) return null;
    const positiveMonths = filteredData.filter((d) => d.pnlBtc >= 0).length;
    const totalBtc = filteredData.reduce((a, b) => a + b.pnlBtc, 0);
    const totalUsd = filteredData.reduce(
      (a, b) =>
        a +
        (unit === 'USD_SPOT' || unit === 'BRL_SPOT'
          ? b.pnlUsdAtSpot
          : b.pnlUsdAtClose),
      0
    );
    const best = filteredData.reduce((prev, cur) =>
      cur.pnlBtc > prev.pnlBtc ? cur : prev
    );
    const worst = filteredData.reduce((prev, cur) =>
      cur.pnlBtc < prev.pnlBtc ? cur : prev
    );
    const avgBtc = totalBtc / filteredData.length;
    const avgUsd = totalUsd / filteredData.length;

    return {
      positiveMonths,
      negativeMonths: filteredData.length - positiveMonths,
      totalBtc,
      totalUsd,
      best,
      worst,
      avgBtc,
      avgUsd,
    };
  }, [filteredData, unit]);

  const width = 820;
  const height = 310;
  const padLeft = 72;
  const padRight = 24;
  const padTop = 30;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { minVal, maxVal, zeroY, ticks } = useMemo(() => {
    const vals = filteredData.map(getValue);
    const rawMax = Math.max(0, ...vals);
    const rawMin = Math.min(0, ...vals);
    const span =
      rawMax - rawMin ||
      (unit === 'BTC' ? 0.1 : unit === 'BRL_SPOT' ? 25000 : 5000);
    const maxV = rawMax + span * 0.14;
    const minV = rawMin < 0 ? rawMin - span * 0.14 : 0;
    const totalSpan = maxV - minV || 1;
    const zY = padTop + (maxV / totalSpan) * plotH;

    const tickCount = 5;
    const generatedTicks: number[] = [];
    for (let i = 0; i <= tickCount; i++) {
      generatedTicks.push(minV + (totalSpan * i) / tickCount);
    }

    return { minVal: minV, maxVal: maxV, zeroY: zY, ticks: generatedTicks };
  }, [filteredData, unit, usdBrlRate, plotH]);

  const mapY = (v: number) => {
    const totalSpan = maxVal - minVal || 1;
    return padTop + ((maxVal - v) / totalSpan) * plotH;
  };

  const formatAxisTick = (v: number) => {
    if (unit === 'BTC') {
      if (Math.abs(v) < 0.00001) return '0';
      return `${v > 0 ? '+' : ''}${v.toFixed(3)} ₿`;
    }
    const prefix = unit === 'BRL_SPOT' ? 'R$' : '$';
    if (Math.abs(v) < 1) return `${prefix}0`;
    const k = v / 1000;
    if (Math.abs(k) >= 1) {
      return `${v < 0 ? '-' : ''}${prefix}${Math.abs(k).toFixed(1)}k`;
    }
    return `${v < 0 ? '-' : ''}${prefix}${Math.abs(v).toFixed(0)}`;
  };

  const formatBarLabel = (v: number) => {
    if (unit === 'BTC') {
      return `${v >= 0 ? '+' : ''}${v.toFixed(3)}`;
    }
    const prefix = unit === 'BRL_SPOT' ? 'R$' : '$';
    const abs = Math.abs(v);
    if (abs >= 1000) {
      return `${v >= 0 ? '+' : '-'}${prefix}${(abs / 1000).toFixed(1)}k`;
    }
    return `${v >= 0 ? '+' : '-'}${prefix}${abs.toFixed(0)}`;
  };

  const activeItem = hoveredIdx !== null ? filteredData[hoveredIdx] : null;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Lucro Mensal da Estratégia
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Ganho líquido por mês (descontando novos aportes e saques) · Clique em uma barra para filtrar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {availableYears.length > 1 && (
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => setYearFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  yearFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Todos
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearFilter(yr)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    yearFilter === yr
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setUnit('BTC')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                unit === 'BTC'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              BTC (₿)
            </button>
            <button
              type="button"
              onClick={() => setUnit('USD_CLOSE')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                unit === 'USD_CLOSE'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              USD (Na Data)
            </button>
            <button
              type="button"
              onClick={() => setUnit('USD_SPOT')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                unit === 'USD_SPOT'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              USD (Spot)
            </button>
            <button
              type="button"
              onClick={() => setUnit('BRL_SPOT')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                unit === 'BRL_SPOT'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Real (R$)
            </button>
          </div>
        </div>
      </div>

      {filteredData.length === 0 ? (
        <div className="h-[280px] flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Nenhum resultado mensal registrado ainda.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Use &quot;Atualizar Dia&quot; para acompanhar o lucro mensal em BTC e Dólar.
          </p>
        </div>
      ) : (
        <div className="relative mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 min-h-[28px] text-xs">
            {activeItem ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 dark:text-slate-200">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {activeItem.monthLabel}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    activeItem.pnlBtc >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatBtc(activeItem.pnlBtc, true, 4)}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatUsd(
                    unit === 'USD_SPOT' || unit === 'BRL_SPOT'
                      ? activeItem.pnlUsdAtSpot
                      : activeItem.pnlUsdAtClose,
                    true,
                    0
                  )}{' '}
                  ·{' '}
                  {formatBrl(
                    (unit === 'USD_SPOT' || unit === 'BRL_SPOT'
                      ? activeItem.pnlUsdAtSpot
                      : activeItem.pnlUsdAtClose) * usdBrlRate,
                    true,
                    0
                  )}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  ROI: {formatPct(activeItem.roiBtcPct, true, 2)}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Patrimônio final: {formatBtc(activeItem.endingBalanceBtc, false, 4)}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4 text-slate-500 dark:text-slate-400">
                <span>Passe o cursor sobre as barras para ver BTC, USD, Real (R$), ROI e patrimônio.</span>
                {selectedMonthKey && (
                  <button
                    type="button"
                    onClick={() => onSelectMonth?.(null)}
                    className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                  >
                    Limpar filtro ({selectedMonthKey})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[600px] h-auto select-none"
              role="img"
              aria-label="Gráfico de barras de lucro mensal"
            >
              {ticks.map((t, i) => {
                const y = mapY(t);
                const isZero = Math.abs(t) < (maxVal - minVal) * 0.02;
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      className={
                        isZero
                          ? 'stroke-slate-300 dark:stroke-slate-700'
                          : 'stroke-slate-200/80 dark:stroke-slate-800/90'
                      }
                      strokeWidth={isZero ? 1.2 : 1}
                      strokeDasharray={isZero ? undefined : '3 4'}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                    >
                      {formatAxisTick(t)}
                    </text>
                  </g>
                );
              })}

              <line
                x1={padLeft}
                x2={width - padRight}
                y1={zeroY}
                y2={zeroY}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth={1.25}
              />

              {filteredData.map((item, idx) => {
                const val = getValue(item);
                const slotW = plotW / filteredData.length;
                const barW = Math.min(42, Math.max(16, slotW * 0.56));
                const centerX = padLeft + slotW * idx + slotW / 2;
                const x = centerX - barW / 2;

                const valY = mapY(val);
                const barY = val >= 0 ? valY : zeroY;
                const barH = Math.max(2, Math.abs(zeroY - valY));

                const isPositive = val >= 0;
                const isHovered = hoveredIdx === idx;
                const isSelected = selectedMonthKey === item.monthKey;
                const isDimmed =
                  (hoveredIdx !== null && !isHovered) ||
                  (selectedMonthKey !== null && !isSelected && hoveredIdx === null);

                return (
                  <g
                    key={item.monthKey}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() =>
                      onSelectMonth?.(isSelected ? null : item.monthKey)
                    }
                  >
                    <rect
                      x={padLeft + slotW * idx}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                    />

                    {(isHovered || isSelected) && (
                      <rect
                        x={padLeft + slotW * idx + 2}
                        y={padTop}
                        width={slotW - 4}
                        height={plotH}
                        rx={6}
                        className="fill-slate-200/50 dark:fill-slate-800/40"
                      />
                    )}

                    <rect
                      x={x}
                      y={barY}
                      width={barW}
                      height={barH}
                      rx={3}
                      className={`transition-opacity duration-150 ${
                        isPositive
                          ? 'fill-emerald-600 dark:fill-emerald-500'
                          : 'fill-rose-600 dark:fill-rose-500'
                      } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                    />

                    {isSelected && (
                      <rect
                        x={x - 1.5}
                        y={barY - 1.5}
                        width={barW + 3}
                        height={barH + 3}
                        rx={4}
                        fill="none"
                        className="stroke-amber-500"
                        strokeWidth={1.5}
                      />
                    )}

                    <text
                      x={centerX}
                      y={isPositive ? barY - 7 : barY + barH + 13}
                      textAnchor="middle"
                      className={`text-[10px] font-mono font-medium tabular-nums transition-opacity duration-150 ${
                        isPositive
                          ? 'fill-emerald-700 dark:fill-emerald-400'
                          : 'fill-rose-700 dark:fill-rose-400'
                      } ${isDimmed ? 'opacity-50' : 'opacity-100'}`}
                    >
                      {formatBarLabel(val)}
                    </text>

                    <text
                      x={centerX}
                      y={height - 14}
                      textAnchor="middle"
                      className={`text-[11px] font-medium tabular-nums ${
                        isSelected || isHovered
                          ? 'fill-slate-900 dark:fill-white font-semibold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {item.monthLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {summary && (
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Lucro Acumulado ({filteredData.length} meses)
            </div>
            <div
              className={`mt-1 text-sm font-mono font-semibold tabular-nums ${
                summary.totalBtc >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatBtc(summary.totalBtc, true, 4)}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatUsd(summary.totalBtc * btcSpotPrice, true, 0)} ·{' '}
              {formatBrl(summary.totalBtc * btcSpotPrice * usdBrlRate, true, 0)}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Média Mensal</div>
            <div
              className={`mt-1 text-sm font-mono font-semibold tabular-nums ${
                summary.avgBtc >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatBtc(summary.avgBtc, true, 4)}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatUsd(summary.avgUsd, true, 0)} ·{' '}
              {formatBrl(summary.avgUsd * usdBrlRate, true, 0)} / mês
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Melhor Mês</div>
            <div className="mt-1 text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {summary.best.monthLabel} · {formatBtc(summary.best.pnlBtc, true, 4)}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatUsd(summary.best.pnlUsdAtClose, true, 0)} ·{' '}
              {formatBrl(summary.best.pnlUsdAtClose * usdBrlRate, true, 0)}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Meses Positivos</div>
            <div className="mt-1 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {summary.positiveMonths} de {filteredData.length} meses
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Pior: {summary.worst.monthLabel} ({formatBtc(summary.worst.pnlBtc, true, 4)})
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
