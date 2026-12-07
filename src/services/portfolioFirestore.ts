import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  CapitalFlow,
  DailySnapshot,
  InverseTrade,
  PortfolioProfile,
} from '../types/portfolio';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

export function subscribeUserPortfolio(
  uid: string,
  callbacks: {
    onProfile: (profile: PortfolioProfile | null) => void;
    onTrades: (trades: InverseTrade[]) => void;
    onFlows: (flows: CapitalFlow[]) => void;
    onSnapshots: (snapshots: DailySnapshot[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const profilePath = `users/${uid}/portfolio`;
  const tradesPath = `users/${uid}/trades`;
  const flowsPath = `users/${uid}/flows`;
  const snapshotsPath = `users/${uid}/snapshots`;

  const unsubProfile = onSnapshot(
    query(collection(db, profilePath), where('ownerId', '==', uid), limit(5)),
    (snap) => {
      if (snap.empty) {
        callbacks.onProfile(null);
      } else {
        const docSnap = snap.docs[0];
        const d = docSnap.data();
        callbacks.onProfile({
          id: docSnap.id,
          portfolioName: String(d.portfolioName ?? 'Carteira Inversa BTC'),
          exchange: String(d.exchange ?? 'Deribit'),
          btcSpotPrice: Number(d.btcSpotPrice ?? 98450),
          startedAt: String(d.startedAt ?? new Date().toISOString().slice(0, 10)),
          setupCompleted: Boolean(d.setupCompleted),
          protectedUsd: typeof d.protectedUsd === 'number' ? d.protectedUsd : 0,
          longUsd: typeof d.longUsd === 'number' ? d.longUsd : 0,
          exposureUpdatedAt: d.exposureUpdatedAt ? String(d.exposureUpdatedAt) : undefined,
          usdBrlRate: typeof d.usdBrlRate === 'number' && d.usdBrlRate > 0 ? d.usdBrlRate : undefined,
        });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, profilePath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubTrades = onSnapshot(
    query(collection(db, tradesPath), where('ownerId', '==', uid), limit(250)),
    (snap) => {
      const list: InverseTrade[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          openedAt: String(d.openedAt),
          closedAt: String(d.closedAt),
          contract: d.contract as InverseTrade['contract'],
          exchange: String(d.exchange),
          side: d.side as InverseTrade['side'],
          contractsUsd: Number(d.contractsUsd),
          entryPrice: Number(d.entryPrice),
          exitPrice: Number(d.exitPrice),
          leverage: Number(d.leverage),
          feeBtc: Number(d.feeBtc),
          fundingBtc: Number(d.fundingBtc),
          notes: d.notes ? String(d.notes) : undefined,
        };
      });
      callbacks.onTrades(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, tradesPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubFlows = onSnapshot(
    query(collection(db, flowsPath), where('ownerId', '==', uid), limit(200)),
    (snap) => {
      const list: CapitalFlow[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: String(d.date),
          type: d.type as CapitalFlow['type'],
          amountBtc: Number(d.amountBtc),
          btcPriceAtFlow: Number(d.btcPriceAtFlow),
          description: String(d.description),
        };
      });
      callbacks.onFlows(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, flowsPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  const unsubSnapshots = onSnapshot(
    query(collection(db, snapshotsPath), where('ownerId', '==', uid), limit(365)),
    (snap) => {
      const list: DailySnapshot[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: String(d.date),
          pnlBtc: Number(d.pnlBtc),
          btcPrice: Number(d.btcPrice),
          resultingBalanceBtc: Number(d.resultingBalanceBtc),
          source: d.source as DailySnapshot['source'],
          notes: d.notes ? String(d.notes) : undefined,
        };
      });
      callbacks.onSnapshots(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, snapshotsPath);
      } catch (e) {
        callbacks.onError(e as Error);
      }
    }
  );

  return () => {
    unsubProfile();
    unsubTrades();
    unsubFlows();
    unsubSnapshots();
  };
}

export async function savePortfolioProfile(
  uid: string,
  profile: Omit<PortfolioProfile, 'id'>,
  isExisting: boolean
): Promise<void> {
  const path = `users/${uid}/portfolio`;
  const ref = doc(db, path, 'main');
  const protectedUsd = Math.max(0, Math.min(1000000000, Number(profile.protectedUsd ?? 0)));
  const longUsd = Math.max(0, Math.min(1000000000, Number(profile.longUsd ?? 0)));
  const exposureUpdatedAt = (profile.exposureUpdatedAt ?? '').trim().slice(0, 40);
  const usdBrlRate = Math.max(0.01, Math.min(1000, Number(profile.usdBrlRate ?? 5.85)));

  try {
    if (isExisting) {
      await updateDoc(ref, {
        portfolioName: profile.portfolioName.trim().slice(0, 80) || 'Carteira Inversa BTC',
        exchange: profile.exchange.trim().slice(0, 40) || 'Deribit',
        btcSpotPrice: Math.max(1, Math.min(100000000, profile.btcSpotPrice)),
        startedAt: profile.startedAt.slice(0, 32),
        setupCompleted: profile.setupCompleted,
        protectedUsd,
        longUsd,
        exposureUpdatedAt,
        usdBrlRate,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        portfolioName: profile.portfolioName.trim().slice(0, 80) || 'Carteira Inversa BTC',
        exchange: profile.exchange.trim().slice(0, 40) || 'Deribit',
        btcSpotPrice: Math.max(1, Math.min(100000000, profile.btcSpotPrice)),
        startedAt: profile.startedAt.slice(0, 32),
        setupCompleted: profile.setupCompleted,
        protectedUsd,
        longUsd,
        exposureUpdatedAt,
        usdBrlRate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, `${path}/main`);
  }
}

export async function saveTradeDoc(uid: string, trade: InverseTrade): Promise<void> {
  const safeId = sanitizeId(trade.id);
  const path = `users/${uid}/trades`;
  try {
    await setDoc(doc(db, path, safeId), {
      ownerId: uid,
      openedAt: trade.openedAt.slice(0, 32),
      closedAt: trade.closedAt.slice(0, 32),
      contract: trade.contract,
      exchange: trade.exchange.trim().slice(0, 40) || 'Deribit',
      side: trade.side,
      contractsUsd: Math.max(1, Math.min(1000000000, trade.contractsUsd)),
      entryPrice: Math.max(1, Math.min(100000000, trade.entryPrice)),
      exitPrice: Math.max(1, Math.min(100000000, trade.exitPrice)),
      leverage: Math.max(1, Math.min(125, trade.leverage)),
      feeBtc: Math.max(0, Math.min(10000, trade.feeBtc)),
      fundingBtc: Math.max(-10000, Math.min(10000, trade.fundingBtc)),
      notes: (trade.notes ?? '').trim().slice(0, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${safeId}`);
  }
}

export async function deleteTradeDoc(uid: string, tradeId: string): Promise<void> {
  const safeId = sanitizeId(tradeId);
  const path = `users/${uid}/trades/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/trades`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveFlowDoc(
  uid: string,
  flow: CapitalFlow,
  isEdit = false
): Promise<void> {
  const safeId = sanitizeId(flow.id);
  const path = `users/${uid}/flows`;
  const ref = doc(db, path, safeId);
  try {
    const payload = {
      date: flow.date.slice(0, 32),
      type: flow.type,
      amountBtc: Math.max(0.000001, Math.min(1000000, flow.amountBtc)),
      btcPriceAtFlow: Math.max(1, Math.min(100000000, flow.btcPriceAtFlow)),
      description: flow.description.trim().slice(0, 140) || 'Movimentação BTC',
      updatedAt: serverTimestamp(),
    };
    if (isEdit) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      `${path}/${safeId}`
    );
  }
}

export async function deleteFlowDoc(uid: string, flowId: string): Promise<void> {
  const safeId = sanitizeId(flowId);
  const path = `users/${uid}/flows/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/flows`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSnapshotDoc(
  uid: string,
  snapshot: DailySnapshot,
  isEdit = false
): Promise<void> {
  const safeId = sanitizeId(snapshot.id);
  const path = `users/${uid}/snapshots`;
  const ref = doc(db, path, safeId);
  try {
    const payload = {
      date: snapshot.date.slice(0, 32),
      pnlBtc: Math.max(-1000000, Math.min(1000000, snapshot.pnlBtc)),
      btcPrice: Math.max(1, Math.min(100000000, snapshot.btcPrice)),
      resultingBalanceBtc: Math.max(0, Math.min(1000000, snapshot.resultingBalanceBtc)),
      source: snapshot.source,
      notes: (snapshot.notes ?? '').trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    };
    if (isEdit) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      `${path}/${safeId}`
    );
  }
}

export async function deleteSnapshotDoc(uid: string, snapshotId: string): Promise<void> {
  const safeId = sanitizeId(snapshotId);
  const path = `users/${uid}/snapshots/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/snapshots`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setupRealPortfolioBatch(
  uid: string,
  params: {
    profile: Omit<PortfolioProfile, 'id'>;
    initialFlow: CapitalFlow;
    initialSnapshots: DailySnapshot[];
    clearPrevious: boolean;
  }
): Promise<void> {
  const batch = writeBatch(db);
  try {
    if (params.clearPrevious) {
      const [oldTrades, oldFlows, oldSnaps] = await Promise.all([
        getDocs(query(collection(db, `users/${uid}/trades`), where('ownerId', '==', uid), limit(250))),
        getDocs(query(collection(db, `users/${uid}/flows`), where('ownerId', '==', uid), limit(200))),
        getDocs(query(collection(db, `users/${uid}/snapshots`), where('ownerId', '==', uid), limit(365))),
      ]);
      oldTrades.forEach((d) => batch.delete(d.ref));
      oldFlows.forEach((d) => batch.delete(d.ref));
      oldSnaps.forEach((d) => batch.delete(d.ref));
    }

    const profileRef = doc(db, `users/${uid}/portfolio`, 'main');
    batch.set(profileRef, {
      ownerId: uid,
      portfolioName: params.profile.portfolioName.trim().slice(0, 80) || 'Carteira Inversa BTC',
      exchange: params.profile.exchange.trim().slice(0, 40) || 'Deribit',
      btcSpotPrice: Math.max(1, Math.min(100000000, params.profile.btcSpotPrice)),
      startedAt: params.profile.startedAt.slice(0, 32),
      setupCompleted: true,
      protectedUsd: Math.max(0, Math.min(1000000000, Number(params.profile.protectedUsd ?? 0))),
      longUsd: Math.max(0, Math.min(1000000000, Number(params.profile.longUsd ?? 0))),
      exposureUpdatedAt: (params.profile.exposureUpdatedAt ?? '').trim().slice(0, 40),
      usdBrlRate: Math.max(0.01, Math.min(1000, Number(params.profile.usdBrlRate ?? 5.85))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const flowRef = doc(db, `users/${uid}/flows`, sanitizeId(params.initialFlow.id));
    batch.set(flowRef, {
      ownerId: uid,
      date: params.initialFlow.date.slice(0, 32),
      type: params.initialFlow.type,
      amountBtc: Math.max(0.000001, Math.min(1000000, params.initialFlow.amountBtc)),
      btcPriceAtFlow: Math.max(1, Math.min(100000000, params.initialFlow.btcPriceAtFlow)),
      description: params.initialFlow.description.trim().slice(0, 140) || 'Capital inicial',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    params.initialSnapshots.forEach((snap) => {
      const snapRef = doc(db, `users/${uid}/snapshots`, sanitizeId(snap.id));
      batch.set(snapRef, {
        ownerId: uid,
        date: snap.date.slice(0, 32),
        pnlBtc: Math.max(-1000000, Math.min(1000000, snap.pnlBtc)),
        btcPrice: Math.max(1, Math.min(100000000, snap.btcPrice)),
        resultingBalanceBtc: Math.max(0, Math.min(1000000, snap.resultingBalanceBtc)),
        source: snap.source,
        notes: (snap.notes ?? '').trim().slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/portfolio/main`);
  }
}

export async function clearAllUserPortfolioData(uid: string): Promise<void> {
  const batch = writeBatch(db);
  try {
    const [oldTrades, oldFlows, oldSnaps] = await Promise.all([
      getDocs(query(collection(db, `users/${uid}/trades`), where('ownerId', '==', uid), limit(250))),
      getDocs(query(collection(db, `users/${uid}/flows`), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, `users/${uid}/snapshots`), where('ownerId', '==', uid), limit(365))),
    ]);
    oldTrades.forEach((d) => batch.delete(d.ref));
    oldFlows.forEach((d) => batch.delete(d.ref));
    oldSnaps.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, `users/${uid}/portfolio`, 'main'));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
