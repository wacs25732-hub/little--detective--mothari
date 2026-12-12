# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every Firestore path outside the explicit `/users/{userId}` owner subtree is denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Owner Isolation & PII Protection**: Only authenticated Google accounts with `request.auth.token.email_verified == true` and `request.auth.uid == userId` may read or write `/users/{userId}` or its subcollections. Blanket reads and `allow list` on `/users` are strictly prohibited to protect PII (`email`).
3. **Master Gate Relational Sync**: Every subcollection (`episodeStates`, `bookmarks`, `watchDays`) verifies the parent `/users/{userId}` document exists (`exists(...)`) on single-document reads and writes, and enforces `resource.data.ownerId == request.auth.uid` on `allow list`.
4. **Validation Blueprints & Temporal Integrity**: Every `create` and `update` invokes `isValid*`, enforces strict `keys().hasAll(...)` / `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, immutable ownership/createdAt fields, and server timestamps (`request.time`) for `createdAt` / `updatedAt`.
5. **Strict Bounds & Path Variable Hardening**: All IDs match `^[a-zA-Z0-9_\\-]+$` and `.size() <= 128`. Strings enforce `.size()` bounds (`label <= 140`, `displayName <= 120`, `email <= 254`, `alertEmail <= 254`, `photoURL <= 500`), enums are allowlisted (`language in ['ar', 'en']`, `preferredPlayer in ['drive', 'mega']`, `source in ['drive', 'mega', 'manual']`, `alertFrequency in ['instant', 'daily', 'weekly']`), and numeric fields enforce strict bounds (`progressPct 0..100`, `seconds 0..86400`, `minutes 0..1440`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: Adding `"isAdmin": true` or `"role": "admin"` to `/users/{uid}`.
2. **Identity Spoofing on Profile Create**: Setting `"uid": "victim-uid"` when `request.auth.uid == "attacker-uid"`.
3. **Unverified Email Bypass**: Attempting write to `/users/{uid}` when `request.auth.token.email_verified == false`.
4. **Blanket User List / Cross-User PII Read**: Calling `getDocs(collection(db, "users"))` or `getDoc(doc(db, "users", "otherUser"))`.
5. **ID Poisoning**: Creating `/users/{uid}/episodeStates/bad.id$with*spaces` or a >128 char document ID.
6. **Orphaned Subcollection Write**: Creating `/users/{uid}/bookmarks/bm-1` when `/users/{uid}` does not exist.
7. **Client-Forged Timestamp**: Setting `createdAt` or `updatedAt` to a client `Timestamp` instead of `request.time`.
8. **Immutable Field Mutation**: Updating `ownerId`, `episodeId`, or `createdAt` on an existing `episodeStates` document.
9. **Disallowed Player Engine Value**: Setting `preferredPlayer: "moktada"` instead of `"drive"` or `"mega"`.
10. **Disallowed Progress Source Value**: Setting `source: "moktada"` instead of `"drive" | "mega" | "manual"`.
11. **Value Poisoning / Exhaustion**: Submitting `progressPct: 999` or `label` string with 500 characters on `bookmarks`.
12. **Cross-Tenant List Query**: Querying `users/victimUid/bookmarks` while authenticated as `attackerUid`.
