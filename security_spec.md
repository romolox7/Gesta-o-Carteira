# Security Specification — BitMargin Firestore Rules

## 1. Data Invariants
1. All user portfolio data lives exclusively under `/users/{userId}/...` where `{userId}` matches `request.auth.uid` and `request.auth.token.email_verified == true`.
2. Every document in `portfolio`, `trades`, `flows`, and `snapshots` must contain `ownerId == request.auth.uid` on creation, and `ownerId` and `createdAt` are immutable across updates.
3. All document IDs (`userId`, `profileId`, `tradeId`, `flowId`, `snapshotId`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` chars.
4. All string fields enforce explicit `.size()` bounds matching `firebase-blueprint.json`; numeric fields enforce domain bounds (`btcSpotPrice > 0`, `contractsUsd > 0`, `entryPrice > 0`, `exitPrice > 0`, `leverage >= 1 && leverage <= 125`, `feeBtc >= 0`, `amountBtc > 0`).
5. `createdAt` and `updatedAt` must strictly equal `request.time` on creation, and `updatedAt == request.time` on update.
6. No blanket reads or unauthenticated writes; `allow list` validates `resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (All Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/uid1/trades/tr1`.
2. Authenticated read/list by `uid2` on `/users/uid1/trades`.
3. Unverified email (`email_verified: false`) writing `/users/uid1/portfolio/main`.
4. Identity spoofing: `uid2` creating `/users/uid2/trades/tr1` with `ownerId: "uid1"`.
5. Shadow field injection: adding `isAdmin: true` to a trade document on create.
6. Oversized ID poisoning: document ID with 300 characters or invalid characters (`../etc`).
7. Oversized string DoW: `notes` field with 500 characters (exceeds `maxLength: 240`).
8. Invalid enum injection: `side: "SHORT_X"` or `contract: "INVALID"`.
9. Negative/zero price injection: `entryPrice: 0` or `btcSpotPrice: -100`.
10. Client-forged timestamp: `createdAt` set to a past ISO string instead of `serverTimestamp()`.
11. Immutable field mutation on update: modifying `ownerId` or `createdAt` during a portfolio update.
12. Cross-user snapshot creation: `uid2` creating `/users/uid1/snapshots/snap1`.
