import React, { useMemo, useState } from 'react';
import type { EquityPoint } from '../types/portfolio';
import { formatBtc, formatBrl, formatPct, formatUsd } from '../utils/calculations';

interface EquityCurveChartProps {
  points: EquityPoint[];
  usdBrlRate: number;
}

type CurveMode = 'BTC' | 'USD' | 'BRL' | 'ALPHA_BTC';

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  points,
  usdBrlRate,
}) => {
  const [mode, setMode] = useState<CurveMode>('BTC');
  const [showDrawdown, setShowDrawdown] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const getValue = (pt: EquityPoint) => {
    if (mode === 'BTC') return pt.equityBtc;
    if (mode === 'USD') return pt.equityUsd;
    if (mode === 'BRL') return pt.equityUsd * usdBrlRate;
    return pt.cumulativeTradingPnlBtc;
  };

  const getBaselineValue = (pt: EquityPoint): number | null => {
    if (mode === 'BTC') return pt.netDepositedBtc;
    if (mode === 'USD') return pt.netDepositedUsdAtPointSpot;
    if (mode === 'BRL') return pt.netDepositedUsdAtPointSpot * usdBrlRate;
    return null;
  };

  const width = 820;
  const height = showDrawdown ? 330 : 260;
  const padLeft = 74;
  const padRight = 24;
  const padTop = 24;
  const ddHeight = showDrawdown ? 60 : 0;
  const ddGap = showDrawdown ? 24 : 0;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const mainPlotH = height - padTop - padBottom - ddHeight - ddGap;
  const ddTop = padTop + mainPlotH + ddGap;

  const {
    minVal,
    maxVal,
    ticks,
    linePath,
    areaPath,
    depositLinePath,
    ddAreaPath,
    ddLinePath,
    minDd,
  } = useMemo(() => {
    if (points.length === 0) {
      return {
        minVal: 0,
        maxVal: 1,
        ticks: [0, 0.5, 1],
        linePath: '',
        areaPath: '',
        depositLinePath: '',
        ddAreaPath: '',
        ddLinePath: '',
        minDd: -5,
      };
    }

    const vals = points.map(getValue);
    const baseVals = points
      .map(getBaselineValue)
      .filter((v): v is number => v !== null);
    const allVals = [...vals, ...baseVals];

    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const span = rawMax - rawMin || (mode === 'USD' || mode === 'BRL' ? 10000 : 0.2);
    const minV =
      mode === 'ALPHA_BTC'
        ? Math.min(0, rawMin - span * 0.12)
        : Math.max(0, rawMin - span * 0.14);
    const maxV = rawMax + span * 0.12;
    const totalSpan = maxV - minV || 1;

    const tickCount = 4;
    const tks: number[] = [];
    for (let i = 0; i <= tickCount; i++) {
      tks.push(minV + (totalSpan * i) / tickCount);
    }

    const coords = points.map((pt, i) => {
      const x =
        points.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (points.length - 1)) * plotW;
      const y = padTop + ((maxV - getValue(pt)) / totalSpan) * mainPlotH;
      return { x, y };
    });

    const lPath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const baselineY = padTop + mainPlotH;
    const aPath =
      coords.length > 0
        ? `${lPath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    let depPath = '';
    if (mode !== 'ALPHA_BTC') {
      const depCoords = points.map((pt, i) => {
        const x =
          points.length === 1
            ? padLeft + plotW / 2
            : padLeft + (i / (points.length - 1)) * plotW;
        const bVal = getBaselineValue(pt) ?? 0;
        const y = padTop + ((maxV - bVal) / totalSpan) * mainPlotH;
        return { x, y };
      });
      depPath = depCoords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
        .join(' ');
    }

    const rawMinDd = Math.min(
      -2,
      ...points.map((p) => (mode === 'USD' || mode === 'BRL' ? p.drawdownUsdPct : p.drawdownBtcPct))
    );
    const mDd = rawMinDd * 1.15;
    const ddCoords = points.map((pt, i) => {
      const x =
        points.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (points.length - 1)) * plotW;
      const ddVal = mode === 'USD' || mode === 'BRL' ? pt.drawdownUsdPct : pt.drawdownBtcPct;
      const y = ddTop + (ddVal / mDd) * ddHeight;
      return { x, y };
    });

    const dlPath = ddCoords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const daPath =
      ddCoords.length > 0
        ? `M ${ddCoords[0].x.toFixed(1)} ${ddTop.toFixed(1)} ${ddCoords
            .map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
            .join(' ')} L ${ddCoords[ddCoords.length - 1].x.toFixed(1)} ${ddTop.toFixed(1)} Z`
        : '';

    return {
      minVal: minV,
      maxVal: maxV,
      ticks: tks,
      linePath: lPath,
      areaPath: aPath,
      depositLinePath: depPath,
      ddAreaPath: daPath,
      ddLinePath: dlPath,
      minDd: mDd,
    };
  }, [points, mode, usdBrlRate, mainPlotH, plotW, ddTop, ddHeight]);

  const mapY = (v: number) => {
    const span = maxVal - minVal || 1;
    return padTop + ((maxVal - v) / span) * mainPlotH;
  };

  const formatTick = (v: number) => {
    if (mode === 'USD') {
      if (v >= 1000) return `$${(v / 1000).toFixed(0)}k`;
      return `$${v.toFixed(0)}`;
    }
    if (mode === 'BRL') {
      if (v >= 1000) return `R$${(v / 1000).toFixed(0)}k`;
      return `R$${v.toFixed(0)}`;
    }
    return `${v.toFixed(2)} ₿`;
  };

  const activePt = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1] ?? null;
  const activeIdx = hoverIdx !== null ? hoverIdx : points.length - 1;

  const activeX =
    points.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (activeIdx / (points.length - 1)) * plotW;
  const activeY = activePt ? mapY(getValue(activePt)) : padTop;
  const activeDepositY =
    activePt && getBaselineValue(activePt) !== null
      ? mapY(getBaselineValue(activePt) as number)
      : null;

  const xLabelIndices = useMemo(() => {
    if (points.length <= 6) return points.map((_, i) => i);
    const idxs = new Set<number>();
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      idxs.add(Math.round((i / steps) * (points.length - 1)));
    }
    return Array.from(idxs);
  }, [points]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(width - padRight, relX));
    const ratio = (clamped - padLeft) / plotW;
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const strokeAccent =
    mode === 'USD'
      ? 'stroke-sky-500'
      : mode === 'BRL'
      ? 'stroke-teal-500'
      : mode === 'ALPHA_BTC'
      ? 'stroke-emerald-500'
      : 'stroke-amber-500';
  const fillGradId =
    mode === 'USD'
      ? 'eqGradUsd'
      : mode === 'BRL'
      ? 'eqGradBrl'
      : mode === 'ALPHA_BTC'
      ? 'eqGradPnl'
      : 'eqGradBtc';
  const dotFill =
    mode === 'USD'
      ? 'fill-sky-500'
      : mode === 'BRL'
      ? 'fill-teal-500'
      : mode === 'ALPHA_BTC'
      ? 'fill-emerald-500'
      : 'fill-amber-500';

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Evolução da Carteira: Com Gestão vs. Apenas Holder
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Linha sólida: carteira com gestão · Linha tracejada: se estivesse apenas em Holder · A distância mostra o ganho real da estratégia
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowDrawdown((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showDrawdown
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {showDrawdown ? 'Ocultar Drawdown' : 'Exibir Drawdown'}
          </button>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setMode('BTC')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'BTC'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              BTC (₿)
            </button>
            <button
              type="button"
              onClick={() => setMode('USD')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'USD'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Dólar (USD)
            </button>
            <button
              type="button"
              onClick={() => setMode('BRL')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'BRL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Real (R$)
            </button>
            <button
              type="button"
              onClick={() => setMode('ALPHA_BTC')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'ALPHA_BTC'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Lucro da Estratégia
            </button>
          </div>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="h-[260px] flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sem histórico patrimonial disponível.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Configure sua carteira atual ou registre um aporte em BTC para iniciar o gráfico.
          </p>
        </div>
      ) : (
        <div className="mt-5">
          {/* Active Point Telemetry Bar */}
          {activePt && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {new Date(activePt.date).toLocaleDateString('pt-BR')}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300 truncate max-w-[300px]">
                  {activePt.eventTitle}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Com Gestão: {formatBtc(activePt.equityBtc, false, 4)} (
                  {formatUsd(activePt.equityUsd, false, 0)} ·{' '}
                  {formatBrl(activePt.equityUsd * usdBrlRate, false, 0)})
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Apenas Holder:{' '}
                  {mode === 'USD'
                    ? formatUsd(activePt.netDepositedUsdAtPointSpot, false, 0)
                    : mode === 'BRL'
                    ? formatBrl(activePt.netDepositedUsdAtPointSpot * usdBrlRate, false, 0)
                    : formatBtc(activePt.netDepositedBtc, false, 4)}
                </span>
                <span
                  className={
                    activePt.cumulativeTradingPnlBtc >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  Diferença: {formatBtc(activePt.cumulativeTradingPnlBtc, true, 4)}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  DD:{' '}
                  {formatPct(
                    mode === 'USD' || mode === 'BRL'
                      ? activePt.drawdownUsdPct
                      : activePt.drawdownBtcPct,
                    false,
                    2
                  )}
                </span>
              </div>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[600px] h-auto select-none cursor-crosshair"
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setHoverIdx(null)}
              role="img"
              aria-label="Gráfico de evolução da carteira comparado aos aportes em BTC, Dólar e Real"
            >
              <defs>
                <linearGradient id="eqGradBtc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="eqGradUsd" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="eqGradBrl" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#14B8A6" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="eqGradPnl" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {ticks.map((t, i) => {
                const y = mapY(t);
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      className="stroke-slate-200/80 dark:stroke-slate-800/90"
                      strokeDasharray="3 4"
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                    >
                      {formatTick(t)}
                    </text>
                  </g>
                );
              })}

              <path d={areaPath} fill={`url(#${fillGradId})`} />

              {/* Dashed Reference Line: Total Deposited */}
              {depositLinePath && (
                <path
                  d={depositLinePath}
                  fill="none"
                  className="stroke-slate-400 dark:stroke-slate-500"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                />
              )}

              {/* Solid Portfolio Line */}
              <path
                d={linePath}
                fill="none"
                className={strokeAccent}
                strokeWidth={2.4}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Drawdown Subplot */}
              {showDrawdown && (
                <g>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={ddTop}
                    y2={ddTop}
                    className="stroke-slate-300 dark:stroke-slate-700"
                    strokeWidth={1}
                  />
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={ddTop + ddHeight}
                    y2={ddTop + ddHeight}
                    className="stroke-slate-200/80 dark:stroke-slate-800/80"
                    strokeDasharray="3 4"
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 10}
                    y={ddTop + 4}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                  >
                    0%
                  </text>
                  <text
                    x={padLeft - 10}
                    y={ddTop + ddHeight + 3}
                    textAnchor="end"
                    className="fill-rose-500/90 text-[10px] font-mono tabular-nums"
                  >
                    {minDd.toFixed(1)}%
                  </text>
                  <path d={ddAreaPath} className="fill-rose-500/20" />
                  <path
                    d={ddLinePath}
                    fill="none"
                    className="stroke-rose-500"
                    strokeWidth={1.4}
                  />
                </g>
              )}

              {/* X Axis Labels */}
              {xLabelIndices.map((idx) => {
                const pt = points[idx];
                const x =
                  points.length === 1
                    ? padLeft + plotW / 2
                    : padLeft + (idx / (points.length - 1)) * plotW;
                return (
                  <text
                    key={pt.id}
                    x={x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                  >
                    {pt.label}
                  </text>
                );
              })}

              {/* Crosshair */}
              {activePt && (
                <g>
                  <line
                    x1={activeX}
                    x2={activeX}
                    y1={padTop}
                    y2={showDrawdown ? ddTop + ddHeight : padTop + mainPlotH}
                    className="stroke-slate-400/70 dark:stroke-slate-500/70"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                  {activeDepositY !== null && (
                    <circle
                      cx={activeX}
                      cy={activeDepositY}
                      r={3.5}
                      className="fill-slate-400 dark:fill-slate-500 stroke-white dark:stroke-[#111827]"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    cx={activeX}
                    cy={activeY}
                    r={4.5}
                    className={`${dotFill} stroke-white dark:stroke-[#111827]`}
                    strokeWidth={2}
                  />
                </g>
              )}
            </svg>
          </div>
        </div>
      )}
    </section>
  );
};
