# Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` MUST belong strictly to the authenticated user whose `request.auth.uid == userId` and `uid == request.auth.uid`.
2. Admin actions require verified authentication (`request.auth.token.email_verified == true` and `email == 'lukas.raganitsch@icloud.com'`).
3. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}` or `/leaderboard/{userId}` and no blanket reads (`allow read: if isSignedIn()`) or unauthenticated queries are allowed.
4. Every document in `/leaderboard/{userId}` MUST contain strictly public racing fields (`uid`, `playerName`, `carModel`, `paintColor`, `bestLapMs`, `bestLapsByMap`, `wins`, `cupsWon`, `racesPlayed`, `updatedAt`) with zero PII or wallet fields, and `uid == userId == request.auth.uid`.
5. `/leaderboard` list queries MUST be authenticated, strictly filtered to `bestLapMs >= 4000`, and capped at `limit <= 25` to prevent scraping or runaway read costs. Creating a leaderboard entry requires `/users/{userId}` to exist.
6. `uid` and `createdAt` are immutable after document creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
7. All strings, arrays, maps, enums, and numeric ranges (`coins >= 0`, `wins >= 0`, `cupsWon >= 0`, `knockoutWins >= 0`, `racesPlayed >= 0`, `bestLapMs >= 4000 && <= 3600000`, `upgrades.*` integers `1..5`, `tuning.*` integers `-5..5`, `unlockedCars.size() <= 10`, `sleighSerial` null or int `1..359`, `loginStreak.currentStreak` int `1..10000`) are strictly bounded and type-checked.
8. Unknown shadow/ghost keys are rejected via `keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update.
9. The limited-edition **Crimson Noel Sleigh** (`/events/christmas_sleigh` and `/events/christmas_sleigh/claims/{userId}`) is strictly capped at `totalCopies == 359`. Claiming `'sleigh'` in `/users/{userId}` or incrementing `claimedCount` by 1 requires an atomic batch transaction verified by `existsAfter(...)` and `getAfter(...)` so `claimedCount` can never exceed `359`, a user can claim at most 1 copy, and `sleighSerial` cannot be forged.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/user123` or `LIST /leaderboard` or `GET /events/christmas_sleigh` with `auth = null`.
2. **Cross-User Read**: `GET /users/victimUid` or `GET /events/christmas_sleigh/claims/victimUid` as `attackerUid` (non-admin).
3. **Directory Scraping (`list`)**: `LIST /users` or `LIST /events` or `LIST /events/christmas_sleigh/claims` as non-admin user, or `LIST /leaderboard` without `limit <= 25` / `bestLapMs >= 4000` filter.
4. **UID Spoofing on Create**: `CREATE /users/attackerUid` or `CREATE /events/christmas_sleigh/claims/victimUid` with mismatched `uid`.
5. **Path ID Poisoning**: `CREATE /users/invalid$id!with*bad#chars` exceeding regex `^[a-zA-Z0-9_-]+$`.
6. **Ghost Field Injection (Shadow Write)**: `CREATE` or `UPDATE` including `{ isAdmin: true }` or `{ role: "superadmin" }`.
7. **Unverified Email Spoof**: `GET /users/victimUid` with `token.email = "lukas.raganitsch@icloud.com"` and `email_verified = false`.
8. **Timestamp Forgery**: `CREATE` or `UPDATE` with `createdAt`/`updatedAt`/`claimedAt` set to a client date instead of `request.time`.
9. **359-Cap Bypass**: Updating `/events/christmas_sleigh` directly without creating `/events/christmas_sleigh/claims/{uid}` in the same transaction, incrementing `claimedCount` by more than 1, or pushing `claimedCount > 359`.
10. **Forged Sleigh Ownership**: Updating `/users/{uid}` to add `'sleigh'` to `unlockedCars` or setting `sleighSerial` without a matching atomic claim document.
11. **Negative / Overflow Type Poisoning**: `UPDATE /users/uid` setting `coins: -500`, `tuning.gearRatio: 99`, or `upgrades.engine: 99`.
12. **Client-Side Claim/Account Deletion**: `DELETE /users/uid` or `DELETE /events/christmas_sleigh/claims/uid` by non-admin owner.
