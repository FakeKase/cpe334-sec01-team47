# F-02 — Equipment catalog

| | |
|---|---|
| **Linked requirements** | FR-04, FR-05, NFR-01 |
| **Depends on** | F-01 (auth), SR-01 (`Category`, `Item`, `BorrowRequest` tables, seed) |
| **Sprint** | 1 |
| **Contract version** | 0.3 (draft, 2026-11-25). See [version history](#version-history). |

## 1. Behavior and workflow

1. A signed-in user opens `/items`. The client loads `GET /api/categories` and `GET /api/items` in parallel.
2. The user picks a category in the filter. The client reloads `GET /api/items?categoryId=…`. Choosing
   "All categories" clears the filter.
3. The user opens an item, and the client loads `GET /api/items/:id`. A Borrower sees the request form from
   F-03 below the details. The form is disabled with an explanation if the item is not `ACTIVE`.

**Derived values (computed on the server):**
- `availableToday` = item `status = ACTIVE` **and** no `APPROVED`/`CHECKED_OUT` request with
  `startDate ≤ today ≤ effective end` for this item. The effective end is `max(dueDate, today)` for a
  `CHECKED_OUT` request and `dueDate` otherwise (BR-03, [F-08](../sprint-2/F-08-overdue-tracking.md)).
- `committedPeriods` = this item's `CHECKED_OUT` requests (overdue or not) and its `APPROVED` requests with
  `dueDate ≥ today`, ordered by `startDate`. Each period has `overdue: boolean` (`CHECKED_OUT` and
  `dueDate < today`). `dueDate` is always the real due date.

## 2. Rules, validation and failure cases

| Case | Result |
|---|---|
| `RETIRED` items | Not returned by `GET /api/items`. `GET /api/items/:id` of a retired item returns 404 to a Borrower. From F-09 (Sprint 2), a Custodian gets retired items with `GET /api/items?includeRetired=true` and `GET /api/items/:id` (status `RETIRED`, `availableToday: false`); a Borrower's `includeRetired` is ignored. See [F-09 §1](../sprint-2/F-09-inventory-management.md#retired-items-in-the-views). |
| `MAINTENANCE` items | Listed with `status: "MAINTENANCE"` and `availableToday: false` |
| `categoryId` not a UUID | 400 `VALIDATION_ERROR` |
| `categoryId` valid but unknown | 200 with `[]` |
| `:id` not a UUID or no such item | 404 `NOT_FOUND` |
| No token | 401 (NFR-01). `GET /api/categories` is public (DD-09). |

## 3. Permissions

| Operation | Anonymous | Borrower | Custodian |
|---|---|---|---|
| `GET /api/categories` | ✅ | ✅ | ✅ |
| `GET /api/items`, `GET /api/items/:id` | 401 | ✅ | ✅ |
| See `borrower` inside `committedPeriods` | — | ❌ (field omitted) | ✅ |

## 4. API

### `GET /api/categories` (public)

200: `[ { "id": "uuid", "name": "Measurement instruments" }, … ]`, ordered by name.

### `GET /api/items?categoryId=<uuid>` (authenticated)

200, ordered by `name` then `assetTag`:
```json
[
  {
    "id": "uuid", "assetTag": "CPE-0201", "name": "Rigol DS1054Z oscilloscope",
    "status": "ACTIVE", "availableToday": true,
    "category": { "id": "uuid", "name": "Measurement instruments" }
  }
]
```

### `GET /api/items/:id` (authenticated)

200:
```json
{
  "id": "uuid", "assetTag": "CPE-0201", "name": "Rigol DS1054Z oscilloscope",
  "description": "4-channel 50 MHz", "location": "Cabinet B2",
  "status": "ACTIVE", "availableToday": true,
  "category": { "id": "uuid", "name": "Measurement instruments" },
  "committedPeriods": [
    { "startDate": "2026-11-20", "dueDate": "2026-11-22", "status": "APPROVED",
      "borrower": { "displayName": "Borrower Two" } }
  ]
}
```
`borrower` is present only when the caller is a Custodian. Errors: 401, 404.

## 5. Data

Read-only. Uses `Category`, `Item` and `BorrowRequest` from the SR-01 migration. **No schema change.** The
seed supplies 4 categories and 12 items (one `MAINTENANCE`, one `RETIRED`). Categories are always seeded,
because the Lab 5 smoke test requires a non-empty `/api/categories`.

## 6. UI

- `/items`: category `<select>` (label "Category"), then a list showing name, asset tag, category, a status
  badge ("Available today" / "Booked today" / "Under maintenance"), and a link to the detail page.
- Loading: "Loading items…". Empty: "No items in this category." Error: generic retry alert.
- `/items/:id`: details and a "Booked periods" list (empty: "No upcoming bookings.") and, for Borrowers, the
  F-03 form. For `MAINTENANCE` items, the form is disabled with "This item is under maintenance and cannot
  be requested."

## 7. Acceptance criteria

| AC | Given / When / Then |
|---|---|
| **AC-10** | **Given** the seed, **when** a signed-in user calls `GET /api/items`, **then** it returns 11 items (all except the retired one). Each has `assetTag`, `name`, `status`, `availableToday` and `category`. The `MAINTENANCE` item has `availableToday: false`. |
| **AC-11** | **When** `categoryId` is a seeded category, **then** only that category's items are returned. **When** it is an unknown UUID, **then** 200 `[]`. **When** it is not a UUID, **then** 400. |
| **AC-12** | **Given** item X with one future `APPROVED` request, one `PENDING` request and one past `RETURNED` request, `GET /api/items/X` returns only the `APPROVED` period in `committedPeriods`. For a Borrower the period has no `borrower` field. For a Custodian it includes `borrower.displayName`. An unknown id or a retired item → 404. |
| **AC-13** | `GET /api/categories` **without** a token returns 200 with the 4 seeded categories ordered by name. |
| **AC-14** | **UI:** the catalog shows a loading state, then the items. Selecting a category with no items shows "No items in this category." A `MAINTENANCE` item shows "Under maintenance", and its detail page has the request form disabled. |
| **AC-128** | **Given** a fresh seed, or a database where the seeded items have no location or description and the backfill migration has run, **when** a signed-in user calls `GET /api/items/X` for any non-retired seeded item, **then** `location` and `description` are non-empty strings, and the detail page shows the Location and Description rows (FR-05). The backfill sets both fields only on an item where both are empty and never changes an item that already has a value. It is safe to run twice. |

Tests: see [sts.md](sts.md) (TEST-12 to TEST-16, and TEST-149 and TEST-150 for AC-128).

## Version history

| Version | Date | Change | Reason |
|---|---|---|---|
| 0.1 | 2026-11-10 | Initial contract | Sprint 1 planning |
| 0.1.1 | 2026-11-12 | Added the Sprint 2 note on overdue checkouts. No Sprint 1 behavior change. | PR #3 review. |
| 0.2 | 2026-11-23 | Custodians can read retired items (`includeRetired=true`, detail 200). Borrower behavior unchanged; AC-10 and AC-12 still hold. Tested by F-09 AC-51 / TEST-60. | F-09 needs custodians to see and edit retired items (issue #12). |
| 0.3 | 2026-11-25 | An overdue `CHECKED_OUT` loan keeps the item booked: `availableToday` is false and `committedPeriods` includes it. Each period gains `overdue`. Tested by F-08 AC-73 / TEST-89; TEST-14 now expects `overdue: false` on its period. | F-08 (issue #11), as announced in v0.1.1. |
| 0.4 | 2026-11-29 | Added AC-128: every seeded item has a location and a description, backfilled on deployed databases by an additive data migration. No behavior change to AC-10 to AC-14. | Lab 6 UAT finding UAT-D01: the Rigol detail page showed no location or description because the seed left both empty (FR-05). |
