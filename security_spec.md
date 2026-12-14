# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every Firestore path outside explicit `/users/{userId}` and public non-PII catalog paths (`/catalogShows`, `/catalogShows/{showId}/episodes`, `/catalogTombstones`, `/catalogMeta`) or staff-only `/catalogEpisodeNotes` and `/catalogStaff` is denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Owner Isolation & PII Protection**: Only authenticated Google accounts with `request.auth.token.email_verified == true` and `request.auth.uid == userId` may read or write `/users/{userId}` or its subcollections. Blanket reads and `allow list` on `/users` are strictly prohibited to protect PII (`email`). Public catalog collections contain zero PII and exclude internal `adminNotes` (which are isolated in staff-only `/catalogEpisodeNotes`).
3. **Catalog Staff RBAC**: Writes to `/catalogShows`, `/catalogShows/{showId}/episodes`, `/catalogTombstones`, `/catalogEpisodeNotes`, and `/catalogMeta` are restricted strictly to verified staff (`request.auth.token.email_verified == true` and either primary owner email `wacs25732@gmail.com` or an existing `/catalogStaff/{request.auth.uid}` document). Only the primary owner may grant or revoke `/catalogStaff/{userId}`.
4. **Master Gate Relational Sync**: Every subcollection (`episodeStates`, `bookmarks`, `watchDays`, `watchNotes`, and `/catalogShows/{showId}/episodes`) verifies parent document existence (`exists(...)`) on writes, and user subcollections enforce `resource.data.ownerId == request.auth.uid` on `allow list`.
5. **Validation Blueprints & Temporal Integrity**: Every `create` and `update` invokes `isValid*`, enforces strict `keys().hasAll(...)` / `keys().hasOnly(...)` on create, action-based `affectedKeys().hasOnly(...)` on update, immutable ID/parent/createdAt fields, and server timestamps (`request.time`) for `createdAt` / `updatedAt`.
6. **Strict Bounds & Path Variable Hardening**: All IDs match `^[a-zA-Z0-9_\\-]+$` and `.size() <= 128`. Strings enforce `.size()` bounds (`label <= 140`, `title <= 120` / `<= 300`, `content 1..2000`, `description <= 4000`, `coverImage <= 250000`, `watchLinks/downloadLinks.size() <= 20`), enums are allowlisted, and numeric fields enforce strict bounds (`progressPct 0..100`, `seconds 0..86400`, `timestampSeconds -1..86400`, `minutes 0..1440`, `seasonNumber 0..500`, `episodeNumber 0..100000`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Profile or Catalog Create**: Adding `"isAdmin": true` or `"role": "admin"` to `/users/{uid}` or `/catalogShows/{showId}/episodes/{episodeId}`.
2. **Identity Spoofing on Profile or Catalog Create**: Setting `"uid": "victim-uid"` or `"updatedBy": "other-uid"` when `request.auth.uid == "attacker-uid"`.
3. **Unverified Email Bypass**: Attempting write to `/users/{uid}` or catalog paths when `request.auth.token.email_verified == false`.
4. **Blanket User List / Cross-User PII & Staff Notes Read**: Calling `getDocs(collection(db, "users"))`, `getDoc(doc(db, "users", "otherUser"))`, or reading `/catalogEpisodeNotes/{episodeId}` as a non-staff user.
5. **ID Poisoning**: Creating `/users/{uid}/episodeStates/bad.id$with*spaces` or `/catalogShows/{showId}/episodes/bad.id$slash`.
6. **Orphaned Subcollection Write**: Creating `/users/{uid}/bookmarks/bm-1` without `/users/{uid}` or `/catalogShows/missing-show/episodes/ep-1` without `/catalogShows/missing-show`.
7. **Client-Forged Timestamp**: Setting `createdAt` or `updatedAt` to a client `Timestamp` instead of `request.time`.
8. **Immutable Field Mutation**: Updating `ownerId`, `episodeId`, `showId`, `noteId`, or `createdAt` on an existing document.
9. **Unauthorized Catalog Mutation / Staff Escalation**: Non-staff authenticated user attempting to create, edit, or delete `/catalogShows/{showId}/episodes/{episodeId}`, `/catalogTombstones/{episodeId}`, or `/catalogStaff/{uid}`.
10. **Disallowed Enum Value**: Setting `preferredPlayer: "moktada"`, `source: "moktada"`, or catalog episode `status: "archived"`.
11. **Value Poisoning / Exhaustion**: Submitting `progressPct: 999`, oversized `label` (>140 chars), oversized `content` (>2000 chars), or oversized `title` (>300 chars).
12. **Cross-Tenant List Query**: Querying `users/victimUid/bookmarks` or `users/victimUid/watchNotes` while authenticated as `attackerUid`.
