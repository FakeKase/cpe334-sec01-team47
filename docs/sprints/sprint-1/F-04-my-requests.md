# F-04 — My requests

| | |
|---|---|
| **Linked requirements** | FR-07, BR-14, NFR-02 |
| **Depends on** | F-01, F-03 (request resource and data) |
| **Sprint** | 1 |
| **Contract version** | 0.3 (draft, 2026-12-04). See [version history](#version-history). |

## 1. Behavior and workflow

1. A Borrower opens **My requests** (`/my-requests`). The client calls `GET /api/requests`.
2. The server recognises the Borrower role and returns **only** requests with `borrowerId = req.user.id`,
   newest first. An optional `?status=` filter applies within that scope.
3. The Borrower opens one request. The client calls `GET /api/requests/:id` and the server applies the same
   ownership scope.

`GET /api/requests` and `GET /api/requests/:id` are shared with F-05. The service applies the scope by role:
Borrower → own only, Custodian → all.

## 2. Rules, validation and failure cases

| Case | Result |
|---|---|
| Borrower lists requests | Only own requests. Other borrowers' requests never appear, even with `?status=` or extra query params such as `?borrowerId=`, which are ignored. |
| Borrower reads another borrower's request by id | 404 `NOT_FOUND` (DD-08). The body contains no request data. |
| `:id` not a UUID or unknown | 404 `NOT_FOUND` |
| `status` not one of the six values | 400 `VALIDATION_ERROR` |
| No token | 401 |
| `GET /api/requests` with no `status` and no `overdue=true` (the unfiltered list) | At most `limit` requests, newest first. `limit` defaults to 100. When more exist, the response has the header `X-Next-Cursor`. SR-03, NFR-11. |
| `limit` not an integer from 1 to 500, or `before` not a cursor the server issued | 400 `VALIDATION_ERROR` (`limit` or `before`) |
| `limit` or `before` together with `status` or `overdue=true` | 400 `VALIDATION_ERROR` (`limit` or `before`). Those lists are working sets and are not paged. |

## 3. Permissions

Borrower: own requests only. Custodian: all requests (detailed in F-05). Anonymous: 401.

## 4. API

### `GET /api/requests?status=<STATUS>&overdue=<true|false>&limit=<n>&before=<cursor>` (authenticated, role-scoped)

200: array of request resources (shape in [F-03 §4](F-03-submit-request.md#4-api)), ordered by `createdAt` descending
(ties by `id` ascending).

- With `status` or `overdue=true` the whole matching set is returned, as before.
- Without them the list is paged: `limit` (1 to 500, default 100) sets the page size. If more requests follow, the
  response header `X-Next-Cursor` holds an opaque cursor. Sending it back as `before` returns the next page. The header
  is absent on the last page. The body stays a plain array.

### `GET /api/requests/:id` (authenticated, role-scoped)

200: one request resource. Errors: 401, 404.

## 5. Data

Read-only over `BorrowRequest` joined with `Item` and `User` (borrower, decidedBy). Uses the
`(borrowerId, status)` index. **No schema change.**

## 6. UI

`/my-requests` (Borrower only): a list or table with item name and asset tag, period ("20 Nov – 22 Nov 2026"),
a status badge, and a submitted date. For `REJECTED` requests, the line "Reason: …" is shown. Loading: "Loading
your requests…". Empty: "You have no requests yet." with a link to the catalog. A confirmation banner appears
after F-03 redirects here. When the response has `X-Next-Cursor`, a **Load more** button below the list fetches the
next page and appends it. The button is absent on the last page; if the fetch fails, the loaded rows stay and the
button shows the error with a retry. The Custodian's **All** tab (F-05) behaves the same way.

## 7. Acceptance criteria

| AC | Given / When / Then |
|---|---|
| **AC-24** | **Given** Borrower 1 has 2 requests (one `REJECTED` with a reason) and Borrower 2 has 1, **when** Borrower 1 calls `GET /api/requests`, **then** exactly their 2 requests are returned, newest first, and the rejected one includes `rejectionReason`. `?status=PENDING` returns only Borrower 1's pending one. Adding `?borrowerId=<Borrower 2>` changes nothing. |
| **AC-25** | **When** Borrower 1 calls `GET /api/requests/<Borrower 2's request id>`, **then** 404 `NOT_FOUND` with no request fields in the body. The same call by Borrower 2 returns 200. |
| **AC-26** | **UI:** a Borrower with no requests sees "You have no requests yet." A Borrower with a rejected request sees the **Rejected** badge and the reason text. |

| **AC-131** | **Given** 150 requests, **when** the Custodian calls `GET /api/requests`, **then** 200 with the newest 100 and an `X-Next-Cursor` header. Calling again with `before=<that cursor>` returns the other 50 and no header. Across both calls every request appears once, in the order newest first with ties by `id`. `?limit=40` returns 40 and a cursor, and 150 requests take four calls. A Borrower's own list is paged the same way and never shows another Borrower's request. |
| **AC-132** | **Given** 110 `PENDING` requests and 110 overdue loans, **when** the Custodian calls `?status=PENDING` or `?overdue=true`, **then** all 110 matches are returned and there is no `X-Next-Cursor`. `limit=0`, `limit=501`, `limit=abc`, `before=garbage`, `status=PENDING&limit=10` and `overdue=true&before=<cursor>` each return 400 `VALIDATION_ERROR` naming `limit` or `before`. |
| **AC-133** | **UI:** **Given** a first page with a cursor, **then** **Load more** shows and a click appends the next page without changing the rows above it. **Given** no cursor, **then** no button. A failed fetch keeps the loaded rows and shows the error with a retry. |

Tests: see [sts.md](sts.md) (TEST-28 to TEST-30, TEST-40) and [Sprint 3 sts.md](../sprint-3/sts.md#sr-03-product-hardening) (TEST-153 to TEST-155).

## Version history

| Version | Date | Change | Reason |
|---|---|---|---|
| 0.1 | 2026-11-10 | Initial contract | Sprint 1 planning |
| 0.2 | 2026-11-25 | `GET /api/requests` accepts `overdue=true` (own overdue loans, oldest due date first) and every request carries `overdue`. Scope and the default order are unchanged. | F-08 (issue #11). Tested by AC-67 and AC-68 (TEST-81 to TEST-83). |
| 0.3 | 2026-12-04 | The unfiltered `GET /api/requests` is paged: default 100, `limit` up to 500, `before` and the `X-Next-Cursor` header. Calls with `status` or `overdue=true` are unchanged. **Load more** on My requests and the Custodian's All tab. | SR-03 (AC-114): the unfiltered list returns every request (about 3.9 MB for 5,000) and misses the 500 ms target on slower hardware. Tested by AC-131 to AC-133 (TEST-153 to TEST-155). |
