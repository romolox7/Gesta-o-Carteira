export type TradeSide = 'LONG' | 'SHORT';

export type ContractType =
  | 'BTCUSD Perpétuo'
  | 'BTCUSD Trimestral'
  | 'BTCUSD Semestral';

export interface PortfolioProfile {
  id: string;
  portfolioName: string;
  exchange: string;
  btcSpotPrice: number;
  startedAt: string;
  setupCompleted: boolean;
  protectedUsd?: number;
  longUsd?: number;
  exposureUpdatedAt?: string;
  usdBrlRate?: number;
}

export type ExposureLevelId =
  | 'SHORT_NET'
  | 'NEUTRAL'
  | 'DEFENSIVE'
  | 'MODERATE'
  | 'FULL'
  | 'LEVERAGED';

export interface ExposureStatus {
  totalUsd: number;
  protectedUsd: number;
  longUsd: number;
  protectedPct: number;
  longPct: number;
  deltaPct: number;
  netDeltaUsd: number;
  levelId: ExposureLevelId;
  levelCode: string;
  levelLabel: string;
  levelDescription: string;
}

export interface InverseTrade {
  id: string;
  openedAt: string;
  closedAt: string;
  contract: ContractType;
  exchange: string;
  side: TradeSide;
  contractsUsd: number;
  entryPrice: number;
  exitPrice: number;
  leverage: number;
  feeBtc: number;
  fundingBtc: number;
  notes?: string;
}

export interface CapitalFlow {
  id: string;
  date: string;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  amountBtc: number;
  btcPriceAtFlow: number;
  description: string;
}

export interface DailySnapshot {
  id: string;
  date: string;
  pnlBtc: number;
  btcPrice: number;
  resultingBalanceBtc: number;
  source: 'DAILY_UPDATE' | 'INITIAL_HISTORY';
  notes?: string;
}

export interface ComputedTrade extends InverseTrade {
  grossPnlBtc: number;
  netPnlBtc: number;
  netPnlUsdAtExit: number;
  marginBtc: number;
  roePct: number;
  durationHours: number;
  isWin: boolean;
}

export interface EquityPoint {
  id: string;
  date: string;
  label: string;
  eventType: 'INITIAL' | 'DEPOSIT' | 'WITHDRAWAL' | 'TRADE' | 'SNAPSHOT';
  eventTitle: string;
  btcPrice: number;
  equityBtc: number;
  equityUsd: number;
  netDepositedBtc: number;
  netDepositedUsdCost: number;
  netDepositedUsdAtPointSpot: number;
  cumulativeTradingPnlBtc: number;
  deltaBtc: number;
  drawdownBtcPct: number;
  drawdownUsdPct: number;
  holderDrawdownUsdPct: number;
}

export interface MonthlyPerformance {
  monthKey: string;
  monthLabel: string;
  year: number;
  monthIndex: number;
  pnlBtc: number;
  pnlUsdAtClose: number;
  pnlUsdAtSpot: number;
  depositsNetBtc: number;
  depositsNetUsd: number;
  endingBalanceBtc: number;
  endingBalanceUsdAtSpot: number;
  grossProfitBtc: number;
  grossLossBtc: number;
  tradeCount: number;
  wins: number;
  losses: number;
  winRatePct: number;
  startingCapitalBtc: number;
  roiBtcPct: number;
}

export interface PortfolioMetrics {
  currentBtc: number;
  currentUsd: number;
  netDepositedBtc: number;
  totalDepositsBtc: number;
  totalWithdrawalsBtc: number;
  netDepositedCostUsd: number;
  netDepositedValueAtSpotUsd: number;
  totalRealizedPnlBtc: number;
  totalRealizedPnlUsdAtClose: number;
  totalRealizedPnlUsdAtSpot: number;
  totalUsdGainVsCost: number;
  roiBtcPct: number;
  roiUsdVsCostPct: number;
  positiveMonths: number;
  negativeMonths: number;
  totalMonths: number;
  totalDailyUpdates: number;
  winningUpdates: number;
  losingUpdates: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownBtcPct: number;
  maxDrawdownUsdPct: number;
  bestUpdateBtc: number;
  worstUpdateBtc: number;
  avgMonthlyPnlBtc: number;
  avgMonthlyRoiPct: number;
  holderUsdGainVsCost: number;
  holderRoiUsdVsCostPct: number;
  holderMaxDrawdownUsdPct: number;
  alphaVsHolderBtc: number;
  alphaVsHolderUsd: number;
  alphaVsHolderPct: number;
}
