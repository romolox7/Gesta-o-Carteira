import type {
  CapitalFlow,
  ComputedTrade,
  DailySnapshot,
  EquityPoint,
  InverseTrade,
  MonthlyPerformance,
  PortfolioMetrics,
} from '../types/portfolio';

const MONTH_NAMES_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function computeInverseTrade(trade: InverseTrade): ComputedTrade {
  const { side, contractsUsd, entryPrice, exitPrice, leverage, feeBtc, fundingBtc } = trade;

  const grossPnlBtc =
    side === 'LONG'
      ? contractsUsd * (1 / entryPrice - 1 / exitPrice)
      : contractsUsd * (1 / exitPrice - 1 / entryPrice);

  const netPnlBtc = grossPnlBtc - feeBtc + fundingBtc;
  const netPnlUsdAtExit = netPnlBtc * exitPrice;
  const marginBtc = contractsUsd / (entryPrice * Math.max(leverage, 1));
  const roePct = marginBtc > 0 ? (netPnlBtc / marginBtc) * 100 : 0;

  const startMs = new Date(trade.openedAt).getTime();
  const endMs = new Date(trade.closedAt).getTime();
  const durationHours = Math.max(0.25, (endMs - startMs) / (1000 * 60 * 60));

  return {
    ...trade,
    grossPnlBtc,
    netPnlBtc,
    netPnlUsdAtExit,
    marginBtc,
    roePct,
    durationHours,
    isWin: netPnlBtc >= 0,
  };
}

export function buildEquityCurve(
  trades: ComputedTrade[],
  flows: CapitalFlow[],
  snapshots: DailySnapshot[],
  currentBtcSpot: number
): EquityPoint[] {
  type TimelineEvent =
    | { kind: 'FLOW'; date: string; flow: CapitalFlow }
    | { kind: 'TRADE'; date: string; trade: ComputedTrade }
    | { kind: 'SNAPSHOT'; date: string; snapshot: DailySnapshot };

  const events: TimelineEvent[] = [
    ...flows.map((flow) => ({ kind: 'FLOW' as const, date: flow.date, flow })),
    ...trades.map((trade) => ({ kind: 'TRADE' as const, date: trade.closedAt, trade })),
    ...snapshots.map((snapshot) => ({
      kind: 'SNAPSHOT' as const,
      date: snapshot.date,
      snapshot,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (events.length === 0) {
    return [];
  }

  const points: EquityPoint[] = [];
  let equityBtc = 0;
  let netDepositedBtc = 0;
  let netDepositedUsdCost = 0;
  let cumulativeTradingPnlBtc = 0;

  let peakBtc = 0;
  let peakUsd = 0;
  let holderPeakUsd = 0;

  events.forEach((ev, idx) => {
    const dt = new Date(ev.date);
    const label = `${String(dt.getDate()).padStart(2, '0')}/${MONTH_NAMES_PT[dt.getMonth()]}`;

    if (ev.kind === 'FLOW') {
      const signed = ev.flow.type === 'DEPOSIT' ? ev.flow.amountBtc : -ev.flow.amountBtc;
      const signedUsd = signed * ev.flow.btcPriceAtFlow;
      equityBtc = Math.max(0, equityBtc + signed);
      netDepositedBtc += signed;
      netDepositedUsdCost += signedUsd;

      if (ev.flow.type === 'DEPOSIT') {
        peakBtc += ev.flow.amountBtc;
        peakUsd += ev.flow.amountBtc * ev.flow.btcPriceAtFlow;
        holderPeakUsd += ev.flow.amountBtc * ev.flow.btcPriceAtFlow;
      } else {
        peakBtc = Math.max(0, peakBtc - ev.flow.amountBtc);
        peakUsd = Math.max(0, peakUsd - ev.flow.amountBtc * ev.flow.btcPriceAtFlow);
        holderPeakUsd = Math.max(
          0,
          holderPeakUsd - ev.flow.amountBtc * ev.flow.btcPriceAtFlow
        );
      }

      const equityUsd = equityBtc * ev.flow.btcPriceAtFlow;
      const holderUsd = Math.max(0, netDepositedBtc) * ev.flow.btcPriceAtFlow;
      peakBtc = Math.max(peakBtc, equityBtc);
      peakUsd = Math.max(peakUsd, equityUsd);
      holderPeakUsd = Math.max(holderPeakUsd, holderUsd);

      const drawdownBtcPct = peakBtc > 0 ? ((equityBtc - peakBtc) / peakBtc) * 100 : 0;
      const drawdownUsdPct = peakUsd > 0 ? ((equityUsd - peakUsd) / peakUsd) * 100 : 0;
      const holderDrawdownUsdPct =
        holderPeakUsd > 0 ? ((holderUsd - holderPeakUsd) / holderPeakUsd) * 100 : 0;

      points.push({
        id: `flow-${ev.flow.id}`,
        date: ev.date,
        label,
        eventType: idx === 0 && ev.flow.type === 'DEPOSIT' ? 'INITIAL' : ev.flow.type,
        eventTitle: ev.flow.description,
        btcPrice: ev.flow.btcPriceAtFlow,
        equityBtc,
        equityUsd,
        netDepositedBtc,
        netDepositedUsdCost,
        netDepositedUsdAtPointSpot: holderUsd,
        cumulativeTradingPnlBtc,
        deltaBtc: signed,
        drawdownBtcPct,
        drawdownUsdPct,
        holderDrawdownUsdPct,
      });
    } else if (ev.kind === 'TRADE') {
      equityBtc = Math.max(0, equityBtc + ev.trade.netPnlBtc);
      cumulativeTradingPnlBtc += ev.trade.netPnlBtc;
      const equityUsd = equityBtc * ev.trade.exitPrice;
      const holderUsd = Math.max(0, netDepositedBtc) * ev.trade.exitPrice;

      peakBtc = Math.max(peakBtc, equityBtc);
      peakUsd = Math.max(peakUsd, equityUsd);
      holderPeakUsd = Math.max(holderPeakUsd, holderUsd);

      const drawdownBtcPct = peakBtc > 0 ? ((equityBtc - peakBtc) / peakBtc) * 100 : 0;
      const drawdownUsdPct = peakUsd > 0 ? ((equityUsd - peakUsd) / peakUsd) * 100 : 0;
      const holderDrawdownUsdPct =
        holderPeakUsd > 0 ? ((holderUsd - holderPeakUsd) / holderPeakUsd) * 100 : 0;

      points.push({
        id: `trade-${ev.trade.id}`,
        date: ev.date,
        label,
        eventType: 'TRADE',
        eventTitle: `${ev.trade.side} ${ev.trade.contract}`,
        btcPrice: ev.trade.exitPrice,
        equityBtc,
        equityUsd,
        netDepositedBtc,
        netDepositedUsdCost,
        netDepositedUsdAtPointSpot: holderUsd,
        cumulativeTradingPnlBtc,
        deltaBtc: ev.trade.netPnlBtc,
        drawdownBtcPct,
        drawdownUsdPct,
        holderDrawdownUsdPct,
      });
    } else {
      equityBtc = Math.max(0, equityBtc + ev.snapshot.pnlBtc);
      cumulativeTradingPnlBtc += ev.snapshot.pnlBtc;
      const equityUsd = equityBtc * ev.snapshot.btcPrice;
      const holderUsd = Math.max(0, netDepositedBtc) * ev.snapshot.btcPrice;

      peakBtc = Math.max(peakBtc, equityBtc);
      peakUsd = Math.max(peakUsd, equityUsd);
      holderPeakUsd = Math.max(holderPeakUsd, holderUsd);

      const drawdownBtcPct = peakBtc > 0 ? ((equityBtc - peakBtc) / peakBtc) * 100 : 0;
      const drawdownUsdPct = peakUsd > 0 ? ((equityUsd - peakUsd) / peakUsd) * 100 : 0;
      const holderDrawdownUsdPct =
        holderPeakUsd > 0 ? ((holderUsd - holderPeakUsd) / holderPeakUsd) * 100 : 0;

      points.push({
        id: `snap-${ev.snapshot.id}`,
        date: ev.date,
        label,
        eventType: 'SNAPSHOT',
        eventTitle:
          ev.snapshot.notes?.trim() ||
          (ev.snapshot.source === 'INITIAL_HISTORY'
            ? 'Histórico acumulado inicial'
            : 'Atualização de saldo'),
        btcPrice: ev.snapshot.btcPrice,
        equityBtc,
        equityUsd,
        netDepositedBtc,
        netDepositedUsdCost,
        netDepositedUsdAtPointSpot: holderUsd,
        cumulativeTradingPnlBtc,
        deltaBtc: ev.snapshot.pnlBtc,
        drawdownBtcPct,
        drawdownUsdPct,
        holderDrawdownUsdPct,
      });
    }
  });

  const last = points[points.length - 1];
  if (last) {
    const currentUsd = equityBtc * currentBtcSpot;
    const holderUsdNow = Math.max(0, netDepositedBtc) * currentBtcSpot;
    const peakUsdWithSpot = Math.max(peakUsd, currentUsd);
    const holderPeakUsdWithSpot = Math.max(holderPeakUsd, holderUsdNow);
    const ddUsd =
      peakUsdWithSpot > 0 ? ((currentUsd - peakUsdWithSpot) / peakUsdWithSpot) * 100 : 0;
    const holderDdUsd =
      holderPeakUsdWithSpot > 0
        ? ((holderUsdNow - holderPeakUsdWithSpot) / holderPeakUsdWithSpot) * 100
        : 0;

    points.push({
      id: 'mark-now',
      date: new Date().toISOString(),
      label: 'Hoje',
      eventType: 'SNAPSHOT',
      eventTitle: 'Valor de mercado atual (Spot BTC)',
      btcPrice: currentBtcSpot,
      equityBtc,
      equityUsd: currentUsd,
      netDepositedBtc,
      netDepositedUsdCost,
      netDepositedUsdAtPointSpot: holderUsdNow,
      cumulativeTradingPnlBtc,
      deltaBtc: 0,
      drawdownBtcPct: last.drawdownBtcPct,
      drawdownUsdPct: ddUsd,
      holderDrawdownUsdPct: holderDdUsd,
    });
  }

  return points;
}

export function buildMonthlyPerformance(
  trades: ComputedTrade[],
  flows: CapitalFlow[],
  snapshots: DailySnapshot[],
  currentBtcSpot: number
): MonthlyPerformance[] {
  if (trades.length === 0 && snapshots.length === 0 && flows.length === 0) return [];

  const sortedTrades = [...trades].sort(
    (a, b) => new Date(a.closedAt).getTime() - new Date(b.closedAt).getTime()
  );
  const sortedSnapshots = [...snapshots].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const sortedFlows = [...flows].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const monthTradeMap = new Map<string, ComputedTrade[]>();
  const monthSnapMap = new Map<string, DailySnapshot[]>();
  const monthFlowMap = new Map<string, CapitalFlow[]>();
  const monthKeys = new Set<string>();

  sortedTrades.forEach((t) => {
    const dt = new Date(t.closedAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthKeys.add(key);
    const list = monthTradeMap.get(key) ?? [];
    list.push(t);
    monthTradeMap.set(key, list);
  });

  sortedSnapshots.forEach((s) => {
    const dt = new Date(s.date);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthKeys.add(key);
    const list = monthSnapMap.get(key) ?? [];
    list.push(s);
    monthSnapMap.set(key, list);
  });

  sortedFlows.forEach((f) => {
    const dt = new Date(f.date);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthKeys.add(key);
    const list = monthFlowMap.get(key) ?? [];
    list.push(f);
    monthFlowMap.set(key, list);
  });

  const keys = Array.from(monthKeys).sort();

  return keys.map((key) => {
    const [yearStr, monthStr] = key.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const monthStart = new Date(year, monthIndex, 1, 0, 0, 0).getTime();
    const monthEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59).getTime();

    const monthTrades = monthTradeMap.get(key) ?? [];
    const monthSnaps = monthSnapMap.get(key) ?? [];
    const monthFlows = monthFlowMap.get(key) ?? [];

    const priorFlowBtc = sortedFlows
      .filter((f) => new Date(f.date).getTime() < monthStart)
      .reduce((acc, f) => acc + (f.type === 'DEPOSIT' ? f.amountBtc : -f.amountBtc), 0);

    const priorTradeBtc = sortedTrades
      .filter((t) => new Date(t.closedAt).getTime() < monthStart)
      .reduce((acc, t) => acc + t.netPnlBtc, 0);

    const priorSnapBtc = sortedSnapshots
      .filter((s) => new Date(s.date).getTime() < monthStart)
      .reduce((acc, s) => acc + s.pnlBtc, 0);

    const depositsNetBtc = monthFlows.reduce(
      (acc, f) => acc + (f.type === 'DEPOSIT' ? f.amountBtc : -f.amountBtc),
      0
    );
    const depositsNetUsd = monthFlows.reduce(
      (acc, f) =>
        acc +
        (f.type === 'DEPOSIT'
          ? f.amountBtc * f.btcPriceAtFlow
          : -f.amountBtc * f.btcPriceAtFlow),
      0
    );

    const inMonthDeposits = sortedFlows
      .filter((f) => {
        const ts = new Date(f.date).getTime();
        return ts >= monthStart && ts <= monthEnd && f.type === 'DEPOSIT';
      })
      .reduce((acc, f) => acc + f.amountBtc, 0);

    const priorCapital = priorFlowBtc + priorTradeBtc + priorSnapBtc;
    const startingCapitalBtc = Math.max(
      0.0001,
      priorCapital > 0.0001 ? priorCapital : inMonthDeposits
    );

    let pnlBtc = 0;
    let pnlUsdAtClose = 0;
    let grossProfitBtc = 0;
    let grossLossBtc = 0;
    let wins = 0;
    let losses = 0;

    monthTrades.forEach((t) => {
      pnlBtc += t.netPnlBtc;
      pnlUsdAtClose += t.netPnlUsdAtExit;
      if (t.netPnlBtc >= 0) {
        wins += 1;
        grossProfitBtc += t.netPnlBtc;
      } else {
        losses += 1;
        grossLossBtc += t.netPnlBtc;
      }
    });

    monthSnaps.forEach((s) => {
      pnlBtc += s.pnlBtc;
      pnlUsdAtClose += s.pnlBtc * s.btcPrice;
      if (s.pnlBtc >= 0) {
        wins += 1;
        grossProfitBtc += s.pnlBtc;
      } else {
        losses += 1;
        grossLossBtc += s.pnlBtc;
      }
    });

    const endingBalanceBtc = Math.max(0, priorCapital + depositsNetBtc + pnlBtc);
    const tradeCount = monthTrades.length + monthSnaps.length;
    const winRatePct = tradeCount > 0 ? (wins / tradeCount) * 100 : 0;
    const roiBtcPct = startingCapitalBtc > 0 ? (pnlBtc / startingCapitalBtc) * 100 : 0;

    return {
      monthKey: key,
      monthLabel: `${MONTH_NAMES_PT[monthIndex]}/${String(year).slice(-2)}`,
      year,
      monthIndex,
      pnlBtc,
      pnlUsdAtClose,
      pnlUsdAtSpot: pnlBtc * currentBtcSpot,
      depositsNetBtc,
      depositsNetUsd,
      endingBalanceBtc,
      endingBalanceUsdAtSpot: endingBalanceBtc * currentBtcSpot,
      grossProfitBtc,
      grossLossBtc,
      tradeCount,
      wins,
      losses,
      winRatePct,
      startingCapitalBtc,
      roiBtcPct,
    };
  });
}

export function computePortfolioMetrics(
  trades: ComputedTrade[],
  flows: CapitalFlow[],
  snapshots: DailySnapshot[],
  equityCurve: EquityPoint[],
  monthly: MonthlyPerformance[],
  currentBtcSpot: number
): PortfolioMetrics {
  const totalDepositsBtc = flows
    .filter((f) => f.type === 'DEPOSIT')
    .reduce((acc, f) => acc + f.amountBtc, 0);

  const totalWithdrawalsBtc = flows
    .filter((f) => f.type === 'WITHDRAWAL')
    .reduce((acc, f) => acc + f.amountBtc, 0);

  const netDepositedBtc = totalDepositsBtc - totalWithdrawalsBtc;

  const netDepositedCostUsd = flows.reduce(
    (acc, f) =>
      acc +
      (f.type === 'DEPOSIT'
        ? f.amountBtc * f.btcPriceAtFlow
        : -f.amountBtc * f.btcPriceAtFlow),
    0
  );

  const netDepositedValueAtSpotUsd = netDepositedBtc * currentBtcSpot;

  const sortedTrades = [...trades].sort(
    (a, b) => new Date(a.closedAt).getTime() - new Date(b.closedAt).getTime()
  );
  const dailyUpdates = snapshots.filter((s) => s.source === 'DAILY_UPDATE');

  const totalTradePnlBtc = sortedTrades.reduce((acc, t) => acc + t.netPnlBtc, 0);
  const totalSnapPnlBtc = snapshots.reduce((acc, s) => acc + s.pnlBtc, 0);
  const totalRealizedPnlBtc = totalTradePnlBtc + totalSnapPnlBtc;

  const totalRealizedPnlUsdAtClose =
    sortedTrades.reduce((acc, t) => acc + t.netPnlUsdAtExit, 0) +
    snapshots.reduce((acc, s) => acc + s.pnlBtc * s.btcPrice, 0);
  const totalRealizedPnlUsdAtSpot = totalRealizedPnlBtc * currentBtcSpot;

  const currentBtc = Math.max(0, netDepositedBtc + totalRealizedPnlBtc);
  const currentUsd = currentBtc * currentBtcSpot;
  const totalUsdGainVsCost = currentUsd - netDepositedCostUsd;

  const roiBtcPct =
    netDepositedBtc > 0 ? (totalRealizedPnlBtc / netDepositedBtc) * 100 : 0;
  const roiUsdVsCostPct =
    netDepositedCostUsd > 0 ? (totalUsdGainVsCost / netDepositedCostUsd) * 100 : 0;

  const opEvents = [
    ...sortedTrades.map((t) => ({ date: t.closedAt, pnlBtc: t.netPnlBtc })),
    ...dailyUpdates.map((s) => ({ date: s.date, pnlBtc: s.pnlBtc })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const winningList = opEvents.filter((e) => e.pnlBtc >= 0);
  const losingList = opEvents.filter((e) => e.pnlBtc < 0);

  const totalEvents = opEvents.length;
  const winningUpdates = winningList.length;
  const losingUpdates = losingList.length;
  const winRatePct = totalEvents > 0 ? (winningUpdates / totalEvents) * 100 : 0;

  const grossProfitBtc = winningList.reduce((acc, e) => acc + e.pnlBtc, 0);
  const grossLossAbsBtc = Math.abs(losingList.reduce((acc, e) => acc + e.pnlBtc, 0));

  const profitFactor =
    grossLossAbsBtc > 0
      ? grossProfitBtc / grossLossAbsBtc
      : grossProfitBtc > 0
      ? 99.9
      : 0;

  const maxDrawdownBtcPct = equityCurve.reduce(
    (min, pt) => Math.min(min, pt.drawdownBtcPct),
    0
  );
  const maxDrawdownUsdPct = equityCurve.reduce(
    (min, pt) => Math.min(min, pt.drawdownUsdPct),
    0
  );

  const bestUpdateBtc =
    opEvents.length > 0 ? Math.max(...opEvents.map((e) => e.pnlBtc)) : 0;
  const worstUpdateBtc =
    opEvents.length > 0 ? Math.min(...opEvents.map((e) => e.pnlBtc)) : 0;

  const activeMonths = monthly.filter((m) => m.tradeCount > 0);
  const positiveMonths = activeMonths.filter((m) => m.pnlBtc >= 0).length;
  const negativeMonths = activeMonths.filter((m) => m.pnlBtc < 0).length;
  const avgMonthlyPnlBtc =
    activeMonths.length > 0
      ? activeMonths.reduce((acc, m) => acc + m.pnlBtc, 0) / activeMonths.length
      : 0;
  const avgMonthlyRoiPct =
    activeMonths.length > 0
      ? activeMonths.reduce((acc, m) => acc + m.roiBtcPct, 0) / activeMonths.length
      : 0;

  const holderUsdGainVsCost = netDepositedValueAtSpotUsd - netDepositedCostUsd;
  const holderRoiUsdVsCostPct =
    netDepositedCostUsd > 0 ? (holderUsdGainVsCost / netDepositedCostUsd) * 100 : 0;
  const holderMaxDrawdownUsdPct = equityCurve.reduce(
    (min, pt) => Math.min(min, pt.holderDrawdownUsdPct),
    0
  );
  const alphaVsHolderBtc = currentBtc - netDepositedBtc;
  const alphaVsHolderUsd = currentUsd - netDepositedValueAtSpotUsd;
  const alphaVsHolderPct =
    netDepositedBtc > 0 ? (alphaVsHolderBtc / netDepositedBtc) * 100 : 0;

  return {
    currentBtc,
    currentUsd,
    netDepositedBtc,
    totalDepositsBtc,
    totalWithdrawalsBtc,
    netDepositedCostUsd,
    netDepositedValueAtSpotUsd,
    totalRealizedPnlBtc,
    totalRealizedPnlUsdAtClose,
    totalRealizedPnlUsdAtSpot,
    totalUsdGainVsCost,
    roiBtcPct,
    roiUsdVsCostPct,
    positiveMonths,
    negativeMonths,
    totalMonths: activeMonths.length,
    totalDailyUpdates: opEvents.length,
    winningUpdates,
    losingUpdates,
    winRatePct,
    profitFactor,
    maxDrawdownBtcPct,
    maxDrawdownUsdPct,
    bestUpdateBtc,
    worstUpdateBtc,
    avgMonthlyPnlBtc,
    avgMonthlyRoiPct,
    holderUsdGainVsCost,
    holderRoiUsdVsCostPct,
    holderMaxDrawdownUsdPct,
    alphaVsHolderBtc,
    alphaVsHolderUsd,
    alphaVsHolderPct,
  };
}

export function formatBtc(val: number, showSign = false, decimals = 4): string {
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (val < 0) return `-${formatted} BTC`;
  if (showSign && val > 0) return `+${formatted} BTC`;
  return `${formatted} BTC`;
}

export function formatUsd(val: number, showSign = false, decimals = 0): string {
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (val < 0) return `-$${formatted}`;
  if (showSign && val > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatBrl(val: number, showSign = false, decimals = 0): string {
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (val < 0) return `-R$ ${formatted}`;
  if (showSign && val > 0) return `+R$ ${formatted}`;
  return `R$ ${formatted}`;
}

export function formatPct(val: number, showSign = false, decimals = 2): string {
  const abs = Math.abs(val);
  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (val < 0) return `-${formatted}%`;
  if (showSign && val > 0) return `+${formatted}%`;
  return `${formatted}%`;
}

export function computeExposureStatus(
  totalUsd: number,
  protectedUsd: number,
  longUsd: number
) {
  const safeTotal = Math.max(0, totalUsd);
  const safeProtected = Math.max(0, protectedUsd);
  const safeLong = Math.max(0, longUsd);

  const protectedPct = safeTotal > 0 ? (safeProtected / safeTotal) * 100 : 0;
  const longPct = safeTotal > 0 ? (safeLong / safeTotal) * 100 : 0;
  const deltaPct = safeTotal > 0 ? 100 - protectedPct + longPct : 0;
  const netDeltaUsd = safeTotal - safeProtected + safeLong;

  let levelId:
    | 'SHORT_NET'
    | 'NEUTRAL'
    | 'DEFENSIVE'
    | 'MODERATE'
    | 'FULL'
    | 'LEVERAGED' = 'FULL';
  let levelCode = 'Nível 4';
  let levelLabel = 'Exposição Plena';
  let levelDescription =
    'Carteira praticamente 100% exposta à variação do BTC (colateral integral).';

  if (deltaPct < 0) {
    levelId = 'SHORT_NET';
    levelCode = 'Nível 0';
    levelLabel = 'Short Líquido';
    levelDescription =
      'Proteção superior ao patrimônio em BTC; carteira lucra na queda do preço.';
  } else if (deltaPct <= 25) {
    levelId = 'NEUTRAL';
    levelCode = 'Nível 1';
    levelLabel = 'Neutro / Proteção Máxima';
    levelDescription =
      'Mais de 75% do patrimônio protegido em USD contra quedas do BTC.';
  } else if (deltaPct <= 60) {
    levelId = 'DEFENSIVE';
    levelCode = 'Nível 2';
    levelLabel = 'Proteção Defensiva';
    levelDescription =
      'Hedge relevante reduzindo a volatilidade em Dólar enquanto mantém parte em BTC.';
  } else if (deltaPct <= 95) {
    levelId = 'MODERATE';
    levelCode = 'Nível 3';
    levelLabel = 'Proteção Moderada';
    levelDescription =
      'Exposição majoritária em BTC com amortecimento parcial em contrato Short.';
  } else if (deltaPct <= 110) {
    levelId = 'FULL';
    levelCode = 'Nível 4';
    levelLabel = 'Exposição Plena';
    levelDescription =
      'Carteira próxima de 100% exposta à variação do Bitcoin.';
  } else {
    levelId = 'LEVERAGED';
    levelCode = 'Nível 5';
    levelLabel = 'Exposição Alavancada';
    levelDescription =
      'Posição Long líquida acima de 100% do colateral em BTC.';
  }

  return {
    totalUsd: safeTotal,
    protectedUsd: safeProtected,
    longUsd: safeLong,
    protectedPct,
    longPct,
    deltaPct,
    netDeltaUsd,
    levelId,
    levelCode,
    levelLabel,
    levelDescription,
  };
}

