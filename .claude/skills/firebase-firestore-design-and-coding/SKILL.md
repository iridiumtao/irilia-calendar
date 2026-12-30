---
name: firebase-firestore-design-and-coding
description: "Use when designing or writing anything that touches Firebase Firestore in this project: data model and schema, queries and indexes, Security Rules, create/update/delete code, listeners, offline sync status, conflicts, soft delete, sign-out or account switching, and tests. Also use when edits vanish, a write is rejected, or an offline list looks empty."
metadata:
  origin: auto-extracted
---

# Firebase Firestore: Design and Coding Reference

**Extracted:** 2026-12-29
**Context:** Offline-first shared calendar on `@react-native-firebase/firestore` 27.2 (native iOS and Android SDKs).

Product decisions on conflicts and rejected writes live in `docs/adr/0003-conflict-and-rejected-write-policy.md`. This file covers how Firestore behaves; follow the ADR for what the app should do.

**Evidence labels**
- **[docs]** official Firebase or RNFirebase documentation (see References)
- **[source]** read in firebase-ios-sdk `main`; on Android only error classification and the rejection path were checked
- **[inferred]** follows from the above, not observed

Nothing here has been confirmed on a device yet. Check docs/roadmap.md Phase 0 for spike results, and correct this file when they differ.

## Problem

Firestore's offline support looks complete, but it detects no conflicts, can drop a rejected write without telling the app, and cannot by itself tell "no data" from "not downloaded". These affect the schema, so they must be handled at design time.

## 1. Writing Data

**The last write to arrive wins, not the last edit made.** [docs]

| Write | Needs existing document | Effect |
|---|---|---|
| `updateDoc()` | yes | Replaces only the named fields; rejected if the document is gone |
| `setDoc()` | no | Replaces the whole document; recreates a deleted one |
| `setDoc(..., { merge: true })` | no | Merges; can recreate a deleted document with only some fields |
| `deleteDoc()` | no | Succeeds even if someone else just edited |

- Edit with `updateDoc()` and send changed fields only.
- Fields that only make sense together (start, end, time zone, all-day) go in one map that is replaced whole. Do not update inside it with dot notation.
- Use `arrayUnion` / `arrayRemove` for sets edited by several people. Replacing the array loses the other person's change.
- Transactions fail offline. Batched writes work offline, but are atomic: one rejected item rejects the whole batch. [docs]
- `serverTimestamp()` reads as `null` until the server confirms it. Pass `{ serverTimestamps: 'estimate' }` to `snapshot.data()`, or set `serverTimestampBehavior` once. [docs]

```ts
// Do not await in UI code: offline, this stays pending until reconnection.
updateDoc(ref, { title, updatedBy: uid, updatedAt: serverTimestamp() }).catch((error) => {
  // Reached only if the app has stayed alive since the write.
  showNotSaved(input, error.code);
});
```

## 2. Rejected Writes

- **Permanent: removed from the queue, local view reverts** [source]: `PERMISSION_DENIED`, `NOT_FOUND`, `INVALID_ARGUMENT`, `ALREADY_EXISTS`, `FAILED_PRECONDITION`, `OUT_OF_RANGE`, `UNIMPLEMENTED`, `DATA_LOSS`
- **Retried automatically** [source]: `UNAVAILABLE`, `DEADLINE_EXCEEDED`, `INTERNAL`, `RESOURCE_EXHAUSTED`, `UNAUTHENTICATED`, `CANCELLED`, `UNKNOWN`, and `ABORTED` for writes

1. **After an app restart a rejection is silent.** Writes restored from disk have no callbacks. [source]
2. **`waitForPendingWrites()` is not proof of saving.** The docs say it waits for acknowledgement, but the source also completes it when the write was rejected. It rejects if the user changes while waiting. [docs, source]
3. **A rejected create makes later queued updates of that document fail too.** [inferred]

Prevent rejections: soft delete, form limits equal to the Rules limits, Rules that accept older app versions.

## 3. Schema

- Put data that grows in subcollections, not in arrays or maps. A document is limited to 1 MiB. [docs] Exception in this project: list items are a capped map keyed by item ID, so each item can be edited on its own path (ADR-0003, ADR-0004).
- Deleting a document does **not** delete its subcollections. [docs]
- Use automatic document IDs. Avoid sequential IDs. Use deterministic IDs only when two offline devices must reach the same document. [docs]
- Always write every field that is filtered or sorted on, including `deletedAt: null`. `orderBy` and inequality filters leave out documents without the field. [docs]
- Soft delete with `deletedAt` and `deletedBy`; every list query must exclude deleted items.
- To purge the trash, a TTL policy can delete by a timestamp field; `null` or absent means never. Deletion usually takes up to 24 hours, expired documents still appear in queries until then, and subcollections remain. [docs] An offline edit arriving after the purge is rejected with `NOT_FOUND`. [inferred]

## 4. Queries and Listeners

- **Rules are not filters.** If a query *could* return a forbidden document, all of it fails. Put the same constraint in the query as in the Rules. [docs]
- Standard edition limits: range or inequality filters on at most 10 fields, 30 disjunctions for `or` / `in` / `array-contains-any`, one `array-contains` per disjunction. [docs]
- **A listener that errors is finished** and receives nothing more. Always pass an error callback, and subscribe again if access returns. [docs]
- Prefer long-lived listeners to repeated reads. With persistence on, a listener disconnected for over 30 minutes is billed as a new query. [docs]

```ts
// includeMetadataChanges is required to see the pending state clear.
const unsubscribe = onSnapshot(
  eventsQuery,
  { includeMetadataChanges: true },
  (snapshot) => {
    const unsyncedIds = snapshot.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id);
    render(snapshot.docs, unsyncedIds, snapshot.metadata.fromCache);
  },
  (error) => handleListenerEnded(error.code),
);
```

## 5. Cache

- `fromCache: true` means the result may be stale or **incomplete**. An empty cached result is not proof that nothing exists; never show it as "no events" without checking. [docs]
- The default cache threshold is 100 MB, after which documents not used recently are removed. Change it with `cacheSizeBytes` (minimum 1 MB, or `CACHE_SIZE_UNLIMITED`). [docs]
- Offline queries scan every cached document in the collection. Local index creation is off by default and must be enabled on each app start. [docs]
- Settings must be applied before any other Firestore call, so use `initializeFirestore` in `src/firebase.ts`, not a later `getFirestore`. If settings cannot be applied, RNFirebase only logs a warning. [docs, installed source]

```ts
const db = initializeFirestore(app, { serverTimestampBehavior: 'estimate' });
const indexManager = getPersistentCacheIndexManager(db); // null when persistence is off
if (indexManager) enablePersistentCacheIndexAutoCreation(indexManager).catch(reportError);
```

Enable local indexes only when offline queries are measurably slow.

## 6. Sign-out and Account Switching

- The write queue is stored per user, but cached documents are shared by the Firestore instance. [source] Cache reads do not evaluate Rules, so the next user may see the previous user's data. [inferred]
- `clearPersistence()` deletes cached documents **and unsent writes**. Remove listeners and call `terminate()` first. [docs]
- `terminate()` alone keeps pending writes; they resume when the instance next starts. [docs]
- Clearing is not secure erasure. Firebase advises against persistence where exposing cached data between users is a serious concern. [docs]

Never clear while the user has unsynced edits without telling them.

## 7. Security Rules

- Restrict edits with `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`. New fields are then refused until the Rules allow them, so **deploy Rules before the app version that writes a new field**. [docs]
- Force authorship: `request.resource.data.updatedBy == request.auth.uid` and `updatedAt == request.time`.
- `get()` / `exists()` calls: 10 per single-document or query request, 20 per batch or transaction with 10 per write. Exceeding it returns permission denied. They are billed as reads. [docs]
- Changed Rules can take 1 minute to affect new queries and up to 10 minutes to reach active listeners. [docs]
- Test with `@firebase/rules-unit-testing` against the emulator, using a `demo-` project ID so nothing can reach the real project.

## Review Checklist

- [ ] Two people edit this offline: is the result acceptable whichever arrives last?
- [ ] The document was deleted or the user removed before the write arrives: what do they see?
- [ ] No `setDoc()` without merge on an existing shared document
- [ ] No UI waiting on a write promise
- [ ] Every filtered or sorted field is always written
- [ ] Query constraints match the Rules
- [ ] The listener has an error callback
- [ ] An empty offline result is not shown as "nothing here"
- [ ] The previous app version still passes the new Rules

## References

Append `.md.txt` to a firebase.google.com docs URL for plain text. With Context7, use `/websites/firebase_google` and `/invertase/react-native-firebase`.

| Topic | Source |
|---|---|
| Offline data, cache size, local indexes | https://firebase.google.com/docs/firestore/manage-data/enable-offline |
| Set, update, arrays, server timestamps | https://firebase.google.com/docs/firestore/manage-data/add-data |
| Transactions and batches | https://firebase.google.com/docs/firestore/manage-data/transactions |
| Deleting data | https://firebase.google.com/docs/firestore/manage-data/delete-data |
| TTL | https://firebase.google.com/docs/firestore/ttl |
| Choosing a structure | https://firebase.google.com/docs/firestore/manage-data/structure-data |
| Best practices, IDs, hotspots | https://firebase.google.com/docs/firestore/best-practices |
| Limits | https://firebase.google.com/docs/firestore/quotas |
| Listeners and metadata | https://firebase.google.com/docs/firestore/query-data/listen |
| Query limits | https://firebase.google.com/docs/firestore/query-data/queries |
| Range filters on several fields | https://firebase.google.com/docs/firestore/query-data/multiple-range-fields |
| Ordering and missing fields | https://firebase.google.com/docs/firestore/query-data/order-limit-data |
| Rules: conditions and call limits | https://firebase.google.com/docs/firestore/security/rules-conditions |
| Rules: field control | https://firebase.google.com/docs/firestore/security/rules-fields |
| Rules: queries | https://firebase.google.com/docs/firestore/security/rules-query |
| Rules: emulator tests | https://firebase.google.com/docs/firestore/security/test-rules-emulator |
| Role-based sharing example | https://firebase.google.com/docs/firestore/solutions/role-based-access |
| Pricing of listeners and Rules reads | https://firebase.google.com/docs/firestore/pricing |
| RNFirebase Firestore usage | https://github.com/invertase/react-native-firebase/blob/main/docs/firestore/usage/index.mdx |
| Write queue and rejection source | https://github.com/firebase/firebase-ios-sdk/blob/main/Firestore/core/src/core/sync_engine.cc |

## When to Use

Read this before adding or changing a collection, query, write, listener, Security Rule, or sign-out flow, and when reviewing such code.
