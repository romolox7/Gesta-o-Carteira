import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowDownUp,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Cloud,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { DailyUpdateModal } from './components/DailyUpdateModal';
import { EquityCurveChart } from './components/EquityCurveChart';
import { FlowModal } from './components/FlowModal';
import { HolderComparisonPanel } from './components/HolderComparisonPanel';
import { MonthlyPnlBarChart } from './components/MonthlyPnlBarChart';
import { MonthlyTable } from './components/MonthlyTable';
import { PortfolioLevelsPanel } from './components/PortfolioLevelsPanel';
import { TradeLedger } from './components/TradeLedger';
import { WalletSetupModal } from './components/WalletSetupModal';
import {
  DEFAULT_BTC_SPOT,
  DEFAULT_USD_BRL,
  INITIAL_CAPITAL_FLOWS,
  INITIAL_SNAPSHOTS,
} from './data/initialData';
import { auth, googleProvider } from './firebase';
import {
  clearAllUserPortfolioData,
  deleteFlowDoc,
  deleteSnapshotDoc,
  saveFlowDoc,
  savePortfolioProfile,
  saveSnapshotDoc,
  setupRealPortfolioBatch,
  subscribeUserPortfolio,
} from './services/portfolioFirestore';
import type {
  CapitalFlow,
  DailySnapshot,
  InverseTrade,
  PortfolioProfile,
} from './types/portfolio';
import {
  buildEquityCurve,
  buildMonthlyPerformance,
  computeInverseTrade,
  computePortfolioMetrics,
  formatBrl,
  formatBtc,
  formatPct,
  formatUsd,
} from './utils/calculations';

type NavSection = 'OVERVIEW' | 'MONTHLY' | 'LEDGER';

const STORAGE_FLOWS_KEY = 'bitmargin_flows_v2';
const STORAGE_SNAPSHOTS_KEY = 'bitmargin_snapshots_v2';
const STORAGE_SPOT_KEY = 'bitmargin_btc_spot_v1';
const STORAGE_USD_BRL_KEY = 'bitmargin_usd_brl_v1';
const STORAGE_EXPOSURE_KEY = 'bitmargin_exposure_v1';
const STORAGE_THEME_KEY = 'bitmargin_theme_v1';

interface ExposureLocalState {
  protectedUsd: number;
  longUsd: number;
  exposureUpdatedAt?: string;
}

const DEFAULT_EXPOSURE_STATE: ExposureLocalState = {
  protectedUsd: 5080,
  longUsd: 2500,
  exposureUpdatedAt: '06/12/2026 - 09:52 (Horário de Brasília)',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Cloud State
  const [cloudProfile, setCloudProfile] = useState<PortfolioProfile | null>(null);
  const [cloudTrades, setCloudTrades] = useState<InverseTrade[]>([]);
  const [cloudFlows, setCloudFlows] = useState<CapitalFlow[]>([]);
  const [cloudSnapshots, setCloudSnapshots] = useState<DailySnapshot[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);

  // Local Guest State
  const [localFlows, setLocalFlows] = useState<CapitalFlow[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FLOWS_KEY);
      return raw ? (JSON.parse(raw) as CapitalFlow[]) : INITIAL_CAPITAL_FLOWS;
    } catch {
      return INITIAL_CAPITAL_FLOWS;
    }
  });
  const [localSnapshots, setLocalSnapshots] = useState<DailySnapshot[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SNAPSHOTS_KEY);
      return raw ? (JSON.parse(raw) as DailySnapshot[]) : INITIAL_SNAPSHOTS;
    } catch {
      return INITIAL_SNAPSHOTS;
    }
  });
  const [localSpotPrice, setLocalSpotPrice] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SPOT_KEY);
      const parsed = raw ? Number(raw) : DEFAULT_BTC_SPOT;
      return parsed > 0 ? parsed : DEFAULT_BTC_SPOT;
    } catch {
      return DEFAULT_BTC_SPOT;
    }
  });
  const [localUsdBrl, setLocalUsdBrl] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_USD_BRL_KEY);
      const parsed = raw ? Number(raw) : DEFAULT_USD_BRL;
      return parsed > 0 ? parsed : DEFAULT_USD_BRL;
    } catch {
      return DEFAULT_USD_BRL;
    }
  });
  const [localExposure, setLocalExposure] = useState<ExposureLocalState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_EXPOSURE_KEY);
      return raw ? (JSON.parse(raw) as ExposureLocalState) : DEFAULT_EXPOSURE_STATE;
    } catch {
      return DEFAULT_EXPOSURE_STATE;
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [activeNav, setActiveNav] = useState<NavSection>('OVERVIEW');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [flowModalOpen, setFlowModalOpen] = useState(false);
  const [editingSnapshot, setEditingSnapshot] = useState<DailySnapshot | null>(null);
  const [editingFlow, setEditingFlow] = useState<CapitalFlow | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [fetchingSpot, setFetchingSpot] = useState(false);
  const [spotNotice, setSpotNotice] = useState<string | null>(null);

  const isCloudMode = Boolean(user);
  const trades = isCloudMode ? cloudTrades : [];
  const flows = isCloudMode ? cloudFlows : localFlows;
  const snapshots = isCloudMode ? cloudSnapshots : localSnapshots;
  const btcSpotPrice = isCloudMode
    ? cloudProfile?.btcSpotPrice ?? localSpotPrice
    : localSpotPrice;
  const usdBrlRate = isCloudMode
    ? cloudProfile?.usdBrlRate ?? localUsdBrl
    : localUsdBrl;
  const protectedUsd = isCloudMode
    ? cloudProfile?.protectedUsd ?? 0
    : localExposure.protectedUsd;
  const longUsd = isCloudMode
    ? cloudProfile?.longUsd ?? 0
    : localExposure.longUsd;
  const exposureUpdatedAt = isCloudMode
    ? cloudProfile?.exposureUpdatedAt
    : localExposure.exposureUpdatedAt;

  const [spotInput, setSpotInput] = useState<string>(String(btcSpotPrice));
  const [brlInput, setBrlInput] = useState<string>(usdBrlRate.toFixed(2));

  useEffect(() => {
    setSpotInput(String(btcSpotPrice));
  }, [btcSpotPrice]);

  useEffect(() => {
    setBrlInput(usdBrlRate.toFixed(2));
  }, [usdBrlRate]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudProfile(null);
        setCloudTrades([]);
        setCloudFlows([]);
        setCloudSnapshots([]);
        setCloudLoaded(false);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    setCloudLoaded(false);
    setSyncError(null);
    let profileSeen = false;
    let flowsSeen = false;

    const markLoaded = () => {
      if (profileSeen && flowsSeen) {
        setCloudLoaded(true);
      }
    };

    const unsub = subscribeUserPortfolio(user.uid, {
      onProfile: (prof) => {
        setCloudProfile(prof);
        profileSeen = true;
        markLoaded();
      },
      onTrades: (list) => setCloudTrades(list),
      onFlows: (list) => {
        setCloudFlows(list);
        flowsSeen = true;
        markLoaded();
      },
      onSnapshots: (list) => setCloudSnapshots(list),
      onError: (err) => {
        setSyncError(err.message);
        setCloudLoaded(true);
      },
    });

    return unsub;
  }, [authReady, user]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FLOWS_KEY, JSON.stringify(localFlows));
  }, [localFlows]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SNAPSHOTS_KEY, JSON.stringify(localSnapshots));
  }, [localSnapshots]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SPOT_KEY, String(localSpotPrice));
  }, [localSpotPrice]);

  useEffect(() => {
    localStorage.setItem(STORAGE_USD_BRL_KEY, String(localUsdBrl));
  }, [localUsdBrl]);

  useEffect(() => {
    localStorage.setItem(STORAGE_EXPOSURE_KEY, JSON.stringify(localExposure));
  }, [localExposure]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  const computedTrades = useMemo(() => trades.map(computeInverseTrade), [trades]);

  const equityCurve = useMemo(
    () => buildEquityCurve(computedTrades, flows, snapshots, btcSpotPrice),
    [computedTrades, flows, snapshots, btcSpotPrice]
  );

  const monthlyPerformance = useMemo(
    () => buildMonthlyPerformance(computedTrades, flows, snapshots, btcSpotPrice),
    [computedTrades, flows, snapshots, btcSpotPrice]
  );

  const metrics = useMemo(
    () =>
      computePortfolioMetrics(
        computedTrades,
        flows,
        snapshots,
        equityCurve,
        monthlyPerformance,
        btcSpotPrice
      ),
    [computedTrades, flows, snapshots, equityCurve, monthlyPerformance, btcSpotPrice]
  );

  const handleSignIn = async () => {
    setAuthLoading(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Não foi possível concluir o login.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const updateMarketRates = async (rates: {
    btcSpotPrice?: number;
    usdBrlRate?: number;
  }) => {
    const nextBtc =
      rates.btcSpotPrice && rates.btcSpotPrice > 0
        ? rates.btcSpotPrice
        : btcSpotPrice;
    const nextBrl =
      rates.usdBrlRate && rates.usdBrlRate > 0 ? rates.usdBrlRate : usdBrlRate;

    if (rates.btcSpotPrice && rates.btcSpotPrice > 0) {
      setLocalSpotPrice(nextBtc);
    }
    if (rates.usdBrlRate && rates.usdBrlRate > 0) {
      setLocalUsdBrl(nextBrl);
    }

    if (user) {
      await savePortfolioProfile(
        user.uid,
        {
          portfolioName: cloudProfile?.portfolioName ?? 'Minha Carteira BTC',
          exchange: cloudProfile?.exchange ?? 'Carteira Principal',
          btcSpotPrice: nextBtc,
          startedAt: cloudProfile?.startedAt ?? new Date().toISOString().slice(0, 10),
          setupCompleted: cloudProfile?.setupCompleted ?? true,
          protectedUsd: cloudProfile?.protectedUsd ?? 0,
          longUsd: cloudProfile?.longUsd ?? 0,
          exposureUpdatedAt: cloudProfile?.exposureUpdatedAt ?? '',
          usdBrlRate: nextBrl,
        },
        Boolean(cloudProfile)
      );
    }
  };

  const updateSpotPrice = async (newPrice: number) => {
    if (newPrice <= 0) return;
    await updateMarketRates({ btcSpotPrice: newPrice });
  };

  const handleSaveExposure = async (params: {
    protectedUsd: number;
    longUsd: number;
    exposureUpdatedAt: string;
    overrideTotalUsd?: number;
  }) => {
    if (user) {
      await savePortfolioProfile(
        user.uid,
        {
          portfolioName: cloudProfile?.portfolioName ?? 'Minha Carteira BTC',
          exchange: cloudProfile?.exchange ?? 'Carteira Principal',
          btcSpotPrice: cloudProfile?.btcSpotPrice ?? localSpotPrice,
          startedAt: cloudProfile?.startedAt ?? new Date().toISOString().slice(0, 10),
          setupCompleted: cloudProfile?.setupCompleted ?? true,
          protectedUsd: params.protectedUsd,
          longUsd: params.longUsd,
          exposureUpdatedAt: params.exposureUpdatedAt,
          usdBrlRate: cloudProfile?.usdBrlRate ?? localUsdBrl,
        },
        Boolean(cloudProfile)
      );
    } else {
      setLocalExposure({
        protectedUsd: params.protectedUsd,
        longUsd: params.longUsd,
        exposureUpdatedAt: params.exposureUpdatedAt,
      });
    }

    if (
      params.overrideTotalUsd &&
      params.overrideTotalUsd > 0 &&
      Math.abs(params.overrideTotalUsd - metrics.currentUsd) > 0.5
    ) {
      const targetBalanceBtc = params.overrideTotalUsd / Math.max(btcSpotPrice, 1);
      const nowIso = new Date().toISOString().slice(0, 16);

      if (flows.length === 0) {
        const initFlow: CapitalFlow = {
          id: `flow-cross-${Date.now()}`,
          date: nowIso,
          type: 'DEPOSIT',
          amountBtc: targetBalanceBtc,
          btcPriceAtFlow: btcSpotPrice,
          description: 'Capital inicial (sincronizado via status Cross)',
        };
        if (user) {
          await saveFlowDoc(user.uid, initFlow, false);
        } else {
          setLocalFlows([initFlow]);
        }
      } else {
        const pnlDeltaBtc = targetBalanceBtc - metrics.currentBtc;
        if (Math.abs(pnlDeltaBtc) > 0.0000001) {
          const snap: DailySnapshot = {
            id: `snap-cross-${Date.now()}`,
            date: nowIso,
            pnlBtc: pnlDeltaBtc,
            btcPrice: btcSpotPrice,
            resultingBalanceBtc: targetBalanceBtc,
            source: 'DAILY_UPDATE',
            notes: 'Saldo sincronizado via status Cross (BTCUSD)',
          };
          if (user) {
            await saveSnapshotDoc(user.uid, snap, false);
          } else {
            setLocalSnapshots((prev) => [...prev, snap]);
          }
        }
      }
    }
  };

  const handleSaveFlow = async (flow: CapitalFlow) => {
    const isEdit = Boolean(editingFlow);
    if (user) {
      await saveFlowDoc(user.uid, flow, isEdit);
    } else {
      setLocalFlows((prev) =>
        isEdit ? prev.map((f) => (f.id === flow.id ? flow : f)) : [...prev, flow]
      );
    }
    setEditingFlow(null);
  };

  const handleDeleteFlow = async (id: string) => {
    if (user) {
      await deleteFlowDoc(user.uid, id);
    } else {
      setLocalFlows((prev) => prev.filter((f) => f.id !== id));
    }
  };

  const handleSaveDailyUpdate = async (
    snapshot: DailySnapshot,
    newSpotPrice: number
  ) => {
    const isEdit = Boolean(editingSnapshot);
    if (user) {
      await saveSnapshotDoc(user.uid, snapshot, isEdit);
      if (Math.abs(newSpotPrice - btcSpotPrice) > 0.5 || !cloudProfile) {
        await updateSpotPrice(newSpotPrice);
      }
    } else {
      setLocalSnapshots((prev) =>
        isEdit
          ? prev.map((s) => (s.id === snapshot.id ? snapshot : s))
          : [...prev, snapshot]
      );
      setLocalSpotPrice(newSpotPrice);
    }
    setEditingSnapshot(null);
  };

  const handleDeleteSnapshot = async (id: string) => {
    if (user) {
      await deleteSnapshotDoc(user.uid, id);
    } else {
      setLocalSnapshots((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const handleSubmitWalletSetup = async (params: {
    profile: Omit<PortfolioProfile, 'id'>;
    initialFlow: CapitalFlow;
    initialSnapshots: DailySnapshot[];
    clearPrevious: boolean;
  }) => {
    if (user) {
      await setupRealPortfolioBatch(user.uid, {
        ...params,
        profile: {
          ...params.profile,
          protectedUsd: cloudProfile?.protectedUsd ?? 0,
          longUsd: cloudProfile?.longUsd ?? 0,
          exposureUpdatedAt: cloudProfile?.exposureUpdatedAt ?? '',
          usdBrlRate: cloudProfile?.usdBrlRate ?? localUsdBrl,
        },
      });
    } else {
      if (params.clearPrevious) {
        setLocalFlows([params.initialFlow]);
        setLocalSnapshots(params.initialSnapshots);
      } else {
        setLocalFlows((prev) => [...prev, params.initialFlow]);
        setLocalSnapshots((prev) => [...prev, ...params.initialSnapshots]);
      }
      setLocalSpotPrice(params.profile.btcSpotPrice);
    }
    setSelectedMonthKey(null);
  };

  const handleResetDemo = () => {
    if (user) return;
    setLocalFlows(INITIAL_CAPITAL_FLOWS);
    setLocalSnapshots(INITIAL_SNAPSHOTS);
    setLocalSpotPrice(DEFAULT_BTC_SPOT);
    setLocalUsdBrl(DEFAULT_USD_BRL);
    setLocalExposure(DEFAULT_EXPOSURE_STATE);
    setSelectedMonthKey(null);
  };

  const handleClearPortfolio = async () => {
    if (user) {
      await clearAllUserPortfolioData(user.uid);
    } else {
      setLocalFlows([]);
      setLocalSnapshots([]);
      setLocalExposure({ protectedUsd: 0, longUsd: 0, exposureUpdatedAt: undefined });
    }
    setSelectedMonthKey(null);
  };

  const handleApplySpotInput = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(spotInput);
    const brlVal = Number(brlInput.replace(',', '.'));
    await updateMarketRates({
      btcSpotPrice: val > 0 ? val : undefined,
      usdBrlRate: brlVal > 0 ? brlVal : undefined,
    });
    setSpotNotice(null);
  };

  const handleFetchLiveSpot = async () => {
    setFetchingSpot(true);
    setSpotNotice(null);
    try {
      const [btcRes, fxRes] = await Promise.allSettled([
        fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot'),
        fetch('https://economia.awesomeapi.com.br/last/USD-BRL'),
      ]);

      let nextBtc: number | undefined;
      let nextBrl: number | undefined;

      if (btcRes.status === 'fulfilled' && btcRes.value.ok) {
        const json = (await btcRes.value.json()) as { data?: { amount?: string } };
        const price = Number(json?.data?.amount);
        if (Number.isFinite(price) && price > 0) {
          nextBtc = Math.round(price);
        }
      }

      if (fxRes.status === 'fulfilled' && fxRes.value.ok) {
        const json = (await fxRes.value.json()) as { USDBRL?: { bid?: string } };
        const bid = Number(json?.USDBRL?.bid);
        if (Number.isFinite(bid) && bid > 0) {
          nextBrl = Number(bid.toFixed(2));
        }
      }

      if (!nextBrl) {
        try {
          const fallbackFx = await fetch('https://open.er-api.com/v6/latest/USD');
          if (fallbackFx.ok) {
            const json = (await fallbackFx.json()) as { rates?: { BRL?: number } };
            const rate = Number(json?.rates?.BRL);
            if (Number.isFinite(rate) && rate > 0) {
              nextBrl = Number(rate.toFixed(2));
            }
          }
        } catch {
          // ignore fallback error
        }
      }

      if (!nextBtc && !nextBrl) {
        throw new Error('Falha na consulta');
      }

      await updateMarketRates({
        btcSpotPrice: nextBtc,
        usdBrlRate: nextBrl,
      });
      setSpotNotice('Cotações BTC/USD e USD/BRL atualizadas');
    } catch {
      setSpotNotice('Não foi possível consultar agora; ajuste manualmente.');
    } finally {
      setFetchingSpot(false);
    }
  };

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    {
      id: 'OVERVIEW',
      label: 'Visão Geral',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'MONTHLY',
      label: 'Lucro Mensal',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'LEDGER',
      label: 'Aportes & Diário',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeNavTitle =
    navItems.find((n) => n.id === activeNav)?.label ?? 'Visão Geral';

  const isEmptyCloudWallet =
    isCloudMode &&
    cloudLoaded &&
    trades.length === 0 &&
    flows.length === 0 &&
    snapshots.length === 0;

  const strategyPositive = metrics.totalRealizedPnlBtc >= 0;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[240px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1520] flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              BitMargin
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Fechar menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Navegação principal">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className={isActive ? 'text-amber-500' : ''}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Wallet Snapshot */}
          <div className="mx-3 mt-4 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] space-y-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {cloudProfile?.portfolioName ?? 'Saldo Atual da Carteira'}
              </div>
              <div className="mt-1 text-base font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                {formatBtc(metrics.currentBtc, false, 4)}
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {formatUsd(metrics.currentUsd, false, 0)} ·{' '}
                {formatBrl(metrics.currentUsd * usdBrlRate, false, 0)}
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono tabular-nums flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Aportado</span>
              <span className="text-slate-700 dark:text-slate-200">
                {formatBtc(metrics.netDepositedBtc, false, 4)}
              </span>
            </div>
          </div>

          <div className="mx-3 mt-3">
            <button
              type="button"
              onClick={() => {
                setSetupModalOpen(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span className="truncate">Configurar Carteira Atual</span>
            </button>
          </div>
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          {user ? (
            <div className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] mb-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || user.email}
                </span>
                <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Salvo na nuvem · {user.email}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                <LogOut className="w-3 h-3" />
                Sair da conta
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 text-xs font-semibold transition-colors mb-1.5 disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>{authLoading ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <span>{isDark ? 'Tema Claro' : 'Tema Escuro'}</span>
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {!user && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Restaurar Exemplo</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleClearPortfolio}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Zerar Carteira</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Abrir navegação"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {cloudProfile?.portfolioName ?? 'Evolução Patrimonial BTC'}
              </span>
              <span className="text-slate-400" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {activeNavTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingFlow(null);
                setFlowModalOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              Novo Aporte / Saque
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSnapshot(null);
                setDailyModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              Atualizar Dia
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {syncError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
              <span>Erro de sincronização na nuvem: {syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="font-medium underline shrink-0"
              >
                Dispensar
              </button>
            </div>
          )}

          {!user && authReady && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Salve sua carteira na nuvem para acompanhar todos os dias
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Entre com Google para cadastrar seus aportes e atualizar seu saldo em BTC e Dólar diariamente com histórico salvo.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSetupModalOpen(true)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Configurar Localmente
                </button>
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {authLoading ? 'Conectando...' : 'Entrar com Google'}
                </button>
              </div>
            </div>
          )}

          {isEmptyCloudWallet && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-5 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conta conectada — inclua os dados da sua carteira atual
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Informe quanto você já aportou, seu saldo atual em BTC e acompanhe se a estratégia está gerando lucro real em BTC e Dólar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetupModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                Incluir Minha Carteira Atual
              </button>
            </div>
          )}

          {/* Reference BTC Spot & USD/BRL Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Comparativo entre Patrimônio Atual, Aportes e Estratégia em BTC, Dólar e Real</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleApplySpotInput} className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="btc-spot-input"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  BTC/USD:
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 text-xs font-mono text-slate-400">$</span>
                  <input
                    id="btc-spot-input"
                    type="number"
                    min="100"
                    step="50"
                    value={spotInput}
                    onChange={(e) => setSpotInput(e.target.value)}
                    onBlur={handleApplySpotInput}
                    className="w-24 pl-6 pr-2 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                <label
                  htmlFor="usd-brl-input"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap ml-1"
                >
                  USD/BRL:
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-2.5 text-[11px] font-mono text-slate-400">R$</span>
                  <input
                    id="usd-brl-input"
                    type="number"
                    min="0.1"
                    step="0.01"
                    value={brlInput}
                    onChange={(e) => setBrlInput(e.target.value)}
                    onBlur={handleApplySpotInput}
                    className="w-20 pl-7 pr-2 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                <button
                  type="submit"
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Aplicar
                </button>
              </form>

              <button
                type="button"
                onClick={handleFetchLiveSpot}
                disabled={fetchingSpot}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${fetchingSpot ? 'animate-spin' : ''}`}
                />
                Atualizar Cotações
              </button>

              {spotNotice && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {spotNotice}
                </span>
              )}
            </div>
          </div>

          {/* Focused 4-Column Strategy Validation KPI Strip */}
          <section
            aria-label="Resumo patrimonial e desempenho da estratégia"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            {/* Card 1: Patrimônio Atual (BTC, USD & BRL) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Patrimônio Atual da Carteira
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
                {formatBtc(metrics.currentBtc, false, 4)}
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatUsd(metrics.currentUsd, false, 0)} ·{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  {formatBrl(metrics.currentUsd * usdBrlRate, false, 0)}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>Variação total</span>
                <span
                  className={
                    metrics.totalUsdGainVsCost >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  {formatUsd(metrics.totalUsdGainVsCost, true, 0)} ·{' '}
                  {formatBrl(metrics.totalUsdGainVsCost * usdBrlRate, true, 0)}
                </span>
              </div>
            </div>

            {/* Card 2: Valor dos Aportes na Carteira */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total em Aportes (Líquido)
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatBtc(metrics.netDepositedBtc, false, 4)}
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                {formatUsd(metrics.netDepositedCostUsd, false, 0)} ·{' '}
                {formatBrl(metrics.netDepositedCostUsd * usdBrlRate, false, 0)}{' '}
                <span className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400">
                  (custo)
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>Aportes · Saques</span>
                <span>
                  +{metrics.totalDepositsBtc.toFixed(2)} / −{metrics.totalWithdrawalsBtc.toFixed(2)} ₿
                </span>
              </div>
            </div>

            {/* Card 3: Resultado Real da Estratégia (acima dos aportes) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Resultado da Estratégia
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    strategyPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {strategyPositive ? 'Acima dos aportes' : 'Abaixo dos aportes'}
                </span>
              </div>
              <div
                className={`mt-2 text-2xl font-mono font-bold tracking-tight tabular-nums ${
                  strategyPositive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatBtc(metrics.totalRealizedPnlBtc, true, 4)}
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatUsd(metrics.totalRealizedPnlUsdAtSpot, true, 0)} ·{' '}
                {formatBrl(metrics.totalRealizedPnlUsdAtSpot * usdBrlRate, true, 0)}
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">Retorno s/ BTC · USD</span>
                <span
                  className={
                    strategyPositive
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  {formatPct(metrics.roiBtcPct, true, 1)} ·{' '}
                  {formatPct(metrics.roiUsdVsCostPct, true, 1)}
                </span>
              </div>
            </div>

            {/* Card 4: Consistência e Risco */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Consistência & Drawdown
              </div>
              <div className="mt-2 text-2xl font-mono font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {metrics.positiveMonths}/{metrics.totalMonths}{' '}
                <span className="text-sm font-sans font-medium text-slate-500 dark:text-slate-400">
                  meses positivos
                </span>
              </div>
              <div className="mt-1 text-sm font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                {formatPct(metrics.maxDrawdownBtcPct, false, 2)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
                  drawdown máx (BTC)
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>Média mensal</span>
                <span
                  className={
                    metrics.avgMonthlyPnlBtc >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  {formatBtc(metrics.avgMonthlyPnlBtc, true, 4)} ({formatPct(metrics.avgMonthlyRoiPct, true, 1)})
                </span>
              </div>
            </div>
          </section>

          {activeNav === 'OVERVIEW' && (
            <>
              <PortfolioLevelsPanel
                totalPortfolioUsd={metrics.currentUsd}
                btcSpotPrice={btcSpotPrice}
                usdBrlRate={usdBrlRate}
                protectedUsd={protectedUsd}
                longUsd={longUsd}
                exposureUpdatedAt={exposureUpdatedAt}
                onSaveExposure={handleSaveExposure}
              />

              <HolderComparisonPanel
                metrics={metrics}
                usdBrlRate={usdBrlRate}
              />

              <EquityCurveChart points={equityCurve} usdBrlRate={usdBrlRate} />

              <MonthlyPnlBarChart
                data={monthlyPerformance}
                btcSpotPrice={btcSpotPrice}
                usdBrlRate={usdBrlRate}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={setSelectedMonthKey}
              />

              <TradeLedger
                flows={flows}
                snapshots={snapshots}
                btcSpotPrice={btcSpotPrice}
                usdBrlRate={usdBrlRate}
                selectedMonthKey={selectedMonthKey}
                onClearMonthFilter={() => setSelectedMonthKey(null)}
                onEditFlow={(f) => {
                  setEditingFlow(f);
                  setFlowModalOpen(true);
                }}
                onDeleteFlow={handleDeleteFlow}
                onEditSnapshot={(s) => {
                  setEditingSnapshot(s);
                  setDailyModalOpen(true);
                }}
                onDeleteSnapshot={handleDeleteSnapshot}
                onOpenNewFlow={() => {
                  setEditingFlow(null);
                  setFlowModalOpen(true);
                }}
                onOpenDailyUpdate={() => {
                  setEditingSnapshot(null);
                  setDailyModalOpen(true);
                }}
              />
            </>
          )}

          {activeNav === 'MONTHLY' && (
            <>
              <MonthlyPnlBarChart
                data={monthlyPerformance}
                btcSpotPrice={btcSpotPrice}
                usdBrlRate={usdBrlRate}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={setSelectedMonthKey}
              />

              <MonthlyTable
                data={monthlyPerformance}
                usdBrlRate={usdBrlRate}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={setSelectedMonthKey}
              />
            </>
          )}

          {activeNav === 'LEDGER' && (
            <TradeLedger
              flows={flows}
              snapshots={snapshots}
              btcSpotPrice={btcSpotPrice}
              usdBrlRate={usdBrlRate}
              selectedMonthKey={selectedMonthKey}
              onClearMonthFilter={() => setSelectedMonthKey(null)}
              onEditFlow={(f) => {
                setEditingFlow(f);
                setFlowModalOpen(true);
              }}
              onDeleteFlow={handleDeleteFlow}
              onEditSnapshot={(s) => {
                setEditingSnapshot(s);
                setDailyModalOpen(true);
              }}
              onDeleteSnapshot={handleDeleteSnapshot}
              onOpenNewFlow={() => {
                setEditingFlow(null);
                setFlowModalOpen(true);
              }}
              onOpenDailyUpdate={() => {
                setEditingSnapshot(null);
                setDailyModalOpen(true);
              }}
            />
          )}
        </main>
      </div>

      <WalletSetupModal
        isOpen={setupModalOpen}
        currentBtcSpot={btcSpotPrice}
        usdBrlRate={usdBrlRate}
        existingProfile={cloudProfile}
        onClose={() => setSetupModalOpen(false)}
        onSubmitSetup={handleSubmitWalletSetup}
      />

      <DailyUpdateModal
        isOpen={dailyModalOpen}
        currentBalanceBtc={metrics.currentBtc}
        btcSpotPrice={btcSpotPrice}
        usdBrlRate={usdBrlRate}
        editingSnapshot={editingSnapshot}
        onClose={() => {
          setDailyModalOpen(false);
          setEditingSnapshot(null);
        }}
        onSaveDailyUpdate={handleSaveDailyUpdate}
      />

      <FlowModal
        isOpen={flowModalOpen}
        btcSpotPrice={btcSpotPrice}
        usdBrlRate={usdBrlRate}
        editingFlow={editingFlow}
        onClose={() => {
          setFlowModalOpen(false);
          setEditingFlow(null);
        }}
        onSaveFlow={handleSaveFlow}
      />
    </div>
  );
}
