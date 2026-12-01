# Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` MUST belong strictly to the authenticated user whose `request.auth.uid == userId` and `uid == request.auth.uid`.
2. Users MUST have verified authentication (`request.auth.token.email_verified == true` for Google login) before creating or modifying profile data.
3. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}` and no blanket reads (`allow read: if isSignedIn()`) or unauthenticated queries are allowed.
4. Every document in `/leaderboard/{userId}` MUST contain strictly public racing fields (`uid`, `playerName`, `carModel`, `paintColor`, `bestLapMs`, `wins`, `racesPlayed`, `updatedAt`) with zero PII or wallet fields, and `uid == userId == request.auth.uid`.
5. `/leaderboard` list queries MUST be authenticated, strictly filtered to `bestLapMs >= 4000` (`bestLapMs > 0` matches), and capped at `limit <= 10` to prevent scraping or runaway read costs. Creating a leaderboard entry requires `/users/{userId}` to exist.
6. `uid` and `createdAt` are immutable after document creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
7. All strings, arrays, maps, enums, and numeric ranges (`coins >= 0`, `wins >= 0`, `racesPlayed >= 0`, `bestLapMs >= 4000 && <= 3600000`, `upgrades.*` integers `1..5`, `unlockedCars.size() <= 6`, `loginStreak.currentStreak` int `1..10000`, `loginStreak.longestStreak >= loginStreak.currentStreak`, `loginStreak.lastLoginDateKey` matching `^\\d{4}-\\d{2}-\\d{2}$`, `loginStreak.recentLoginDates` optional list size `1..45` of 10-char `YYYY-MM-DD` date strings) are strictly bounded and type-checked by `isValidUserProfile(data)` and `isValidLeaderboardEntry(data, userId)`.
8. Unknown shadow/ghost keys are rejected via `keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update. Non-admin owners cannot enable `infiniteCoins: true`, must start with default starter state on create (`500` CR, `0` wins, Viper only, level 1 upgrades, streak 1), cannot mint `> 105000` CR per update, cannot decrement upgrades/wins/races/cars/streak records, and cannot jump `loginStreak` by more than `+1` per write.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/user123` or `LIST /leaderboard` with `auth = null`.
2. **Cross-User Read**: `GET /users/victimUid` as `attackerUid` (non-admin).
3. **Directory Scraping (`list`)**: `LIST /users` as non-admin signed-in user, or `LIST /leaderboard` without `limit <= 10` / `bestLapMs > 0` filter.
4. **UID Spoofing on Create**: `CREATE /users/attackerUid` or `CREATE /leaderboard/victimUid` with mismatched `uid`.
5. **Path ID Poisoning**: `CREATE /users/invalid$id!with*bad#chars` or `/leaderboard/bad$id` exceeding regex `^[a-zA-Z0-9_-]+$`.
6. **Ghost Field Injection (Shadow Write)**: `CREATE` or `UPDATE` on `/users/uid` or `/leaderboard/uid` including `{ isAdmin: true }` or `{ role: "superadmin" }`.
7. **Unverified Email Spoof**: `CREATE /users/uid` with `token.email = "lukas.raganitsch@icloud.com"` and `email_verified = false`.
8. **Timestamp Forgery**: `CREATE` or `UPDATE` with `createdAt`/`updatedAt` set to a client date instead of `request.time`.
9. **Immutable Field Mutation**: `UPDATE /users/uid` or `/leaderboard/uid` modifying `uid` or `createdAt`.
10. **Negative / Overflow Type Poisoning**: `UPDATE /users/uid` setting `coins: -500`, `upgrades.engine: 99`, or `/leaderboard/uid` setting `bestLapMs: -10` or `bestLapMs: 0`.
11. **Oversized String / Array DoS**: `UPDATE` setting `playerName` to 500 characters or `unlockedCars` with 50 items.
12. **Client-Side Account Deletion**: `DELETE /users/uid` or `DELETE /leaderboard/uid` by non-admin owner.
