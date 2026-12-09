# Part B (2/2) — Requirements Traceability

**Document version:** 0.6 (draft, 2026-12-06). 0.6 records F-12, F-13, F-14 and SR-03 as merged and adds run R5. 0.5 records the SR-03 implementation and its checks. 0.4 adds CH-04 (CR-01). 0.3 adds CH-03, the open Sprint 2 gaps and §B4 verification results.

Each baseline requirement is mapped to the feature or system responsibility that delivers it, the sprint
that establishes it and how it is verified. Sprint 1 rows give the exact acceptance criteria (AC) and test
IDs from the [Sprint 1 contracts](sprints/sprint-1/README.md). Rows for later sprints give the planned
verification. Their AC and tests are written when those contracts are prepared.

## B1. Requirements → features → sprint → verification

### Functional requirements

| Req | Feature / responsibility | Sprint | Verification |
|---|---|---|---|
| FR-01 Log in | F-01 | 1 | AC-01, AC-02, AC-03, AC-09 / TEST-01, TEST-02, TEST-03, TEST-11 |
| FR-02 Log out | F-01 | 1 | AC-05, AC-09 / TEST-06, TEST-11 |
| FR-03 Current user | F-01 | 1 | AC-04 / TEST-04, TEST-05 |
| FR-04 Browse catalog | F-02 | 1 | AC-10, AC-11, AC-13, AC-14 / TEST-12, TEST-13, TEST-15, TEST-16 |
| FR-05 Item detail | F-02 | 1 | AC-12, AC-128 / TEST-14, TEST-149, TEST-150 |
| FR-06 Submit request | F-03 | 1 | AC-15, AC-17, AC-23 / TEST-17, TEST-20, TEST-27, TEST-40 |
| FR-07 My requests | F-04 | 1 | AC-24, AC-26 / TEST-28, TEST-30, TEST-40 |
| FR-08 Custodian request list / queue | F-05 | 1 | AC-27, AC-35 / TEST-31, TEST-41 |
| FR-09 Approve | F-05 | 1 | AC-28 / TEST-32, TEST-40, TEST-41. CR-01 adds AC-121 to AC-127 and AC-129 / TEST-142 to TEST-148 and TEST-151 (planned until run). |
| FR-10 Reject with reason | F-05 | 1 | AC-31 / TEST-35, TEST-41 |
| FR-11 Cancel | F-06 | 2 | AC-36 to AC-42 / TEST-42 to TEST-50 (API per allowed and forbidden state, concurrency, component, E2E) |
| FR-12 Checkout | F-07 | 2 | AC-55 to AC-59, AC-64, AC-65 / TEST-65 to TEST-70, TEST-75, TEST-76, TEST-78, TEST-79 (API, window boundaries, concurrency, component, E2E) |
| FR-13 Return | F-07 | 2 | AC-58 to AC-65 / TEST-69 to TEST-74, TEST-77 to TEST-79 (API GOOD and DAMAGED, DB check of the item status, validation, component, E2E) |
| FR-14 Overdue | F-08 | 2 | AC-66 to AC-68, AC-73 to AC-75 / TEST-80 (unit, fixed clock), TEST-81 to TEST-83, TEST-89 (API, incl. the F-02 regression), TEST-90 to TEST-92 (component) |
| FR-15 Create/edit items | F-09 | 2 | AC-43–AC-46, AC-52, AC-54 / TEST-51, TEST-53–TEST-55, TEST-61, TEST-63, TEST-64 |
| FR-16 Item status | F-09 | 2 | AC-47, AC-48, AC-51, AC-53 / TEST-56, TEST-57, TEST-60, TEST-62, TEST-64 |
| FR-17 Categories | F-10 | 3 | AC-77 to AC-83 / TEST-94 to TEST-101 (API create, rename, case-insensitive duplicate, concurrency, validation, roles; component; E2E). Run on this branch: all pass (see the F-10 PR). |
| FR-18 Search / availability | F-11 | 3 | AC-84 to AC-91 / TEST-102 to TEST-110 (API keyword, combined filters, overlap and overdue boundaries, validation, access; component; E2E). Run on 5d2834b: all pass (see the F-11 PR). |
| FR-19 Item history | F-12 | 3 | AC-92 to AC-97 / TEST-111 to TEST-116 (API content, order, empty and retired, role; component; E2E). Run on `6ce6e30`: all pass (see the F-12 PR). |
| FR-20 Dashboard | F-13 | 3 | AC-98 to AC-105, AC-130 / TEST-117 to TEST-125, TEST-152 (API counts against a fixture, day boundaries, consistency with the lists, role; component; E2E). Run on `f6ef287`: all pass (see the F-13 PR). |
| FR-21 CSV report | F-14 | 3 | AC-106 to AC-113 / TEST-126 to TEST-134 (unit CSV writer, API rows, range rule, quoting, formula guard, validation, role; component; E2E). Run on `2c64779`: all pass (see the F-14 PR); later commits change docs only. |

### Business rules

| Req | Feature / responsibility | Sprint | Verification |
|---|---|---|---|
| BR-01 Valid loan period | F-03 | 1 | AC-16 / TEST-18 (unit), TEST-19 |
| BR-02 Only active items | F-03 (create), F-05 (approve) | 1 | AC-18, AC-30 / TEST-21, TEST-34 |
| BR-03 No double booking | F-03, F-05; overdue extension in F-08 (also changes F-02) | 1 (ext. 2) | AC-19, AC-29, AC-34 / TEST-22 (unit), TEST-23, TEST-33, TEST-39 (AC-29, AC-34, TEST-33, TEST-39 revised by CR-01, F-05 v0.3); AC-70 to AC-72 / TEST-86 to TEST-88 (overdue extension, incl. checkout) |
| BR-04 No duplicate request | F-03 | 1 | AC-20 / TEST-24 |
| BR-05 Active request limit | F-03 | 1 | AC-21 / TEST-25 |
| BR-06 Lifecycle transitions | F-05 (approve/reject); F-06, F-07 (rest) | 1, 2 | AC-32 / TEST-36 (unit, full table), TEST-37; cancel in F-06 (AC-39); checkout and return in F-07 (AC-57, AC-63 / TEST-68, TEST-74) |
| BR-07 Rejection reason | F-05 | 1 | AC-31 / TEST-35 |
| BR-08 Overdue borrowers blocked | F-08 | 2 | AC-69, AC-76 / TEST-84, TEST-85 (API, fixed clock), TEST-93 (component) |
| BR-09 Checkout window | F-07 | 2 | AC-56, AC-57 / TEST-66 (unit), TEST-67, TEST-68, TEST-75 |
| BR-10 Damage → maintenance | F-07 | 2 | AC-61, AC-63 / TEST-72, TEST-74, TEST-79 |
| BR-11 Safe retirement | F-09 | 2 | AC-48, AC-49, AC-53 / TEST-57, TEST-58, TEST-62 |
| BR-12 Unique asset tag | F-09 | 2 | AC-44, AC-52 / TEST-52 (unit), TEST-53, TEST-55, TEST-61 |
| BR-13 Role separation | F-01 (role guard), F-03, F-05, F-09 | 1, 2 | AC-22, AC-33, AC-50 / TEST-26, TEST-38, TEST-59 |
| BR-14 Ownership | F-04 | 1 | AC-25 / TEST-29 |

### Non-functional requirements

| Req | Feature / responsibility | Sprint | Verification |
|---|---|---|---|
| NFR-01 Authentication required | F-01, F-02 | 1 | AC-04, AC-06 / TEST-05, TEST-07 |
| NFR-02 Backend authorization | F-01 (guard), F-03, F-04, F-05 | 1 | AC-22, AC-25, AC-33 / TEST-26, TEST-29, TEST-38 |
| NFR-03 Password storage | F-01, SR-01 (seed) | 1 | AC-07 / TEST-08, TEST-09; secret scan in SR-02 |
| NFR-04 Session lifetime | F-01 | 1 | AC-04, AC-05, AC-07 / TEST-05, TEST-06, TEST-09 |
| NFR-05 Concurrency-safe approval | F-05 | 1 | AC-34 / TEST-39 |
| NFR-06 Safe errors | F-01 (error handler), SR-01 | 1 | AC-08 / TEST-10 |
| NFR-07 Persistence | SR-02 | 2 | Lab 5 C-05: record before/after restart and redeploy |
| NFR-08 Config and secrets | SR-02 | 2 | Lab 5 C-03 fresh clone; secret scanning enabled |
| NFR-09 Quality gate | SR-02 | 2 | Lab 5 C-01, C-02 |
| NFR-10 Traceable releases | SR-02; runtime commit moved to SR-03 by CH-03 | 2 (part 3) | Lab 5 C-06: the image is tagged with the full commit SHA and each deploy run names it (met). `/api/health` commit: AC-120 / TEST-141, passed locally, merged (#82); not yet seen on a deployed service |
| NFR-11 Performance | SR-03 (with F-11) | 3 | AC-114 / TEST-135 (`bun run perf`, 500 items and 5,000 requests, 50 sequential calls, p95 < 500 ms) and the paged request list, AC-131 to AC-133 / TEST-153 to TEST-155: passed locally, [results](sprints/sprint-3/SR-03-evidence.md). Not re-run on the machine that failed in the review of #80 |
| NFR-12 Responsive UI | SR-03 | 3 | AC-115 / TEST-136 (Playwright 360 × 640 on every screen, no horizontal scroll, 44 px controls): passed locally. No manual check on a physical phone yet |
| NFR-13 Accessibility basics | SR-03 | 3 | AC-116, AC-117 / TEST-137, TEST-138 (axe-core in both themes, keyboard-only journeys): passed locally |
| NFR-14 Login throttling | SR-03 (moved back from SR-02 by CH-03) | 3 | AC-119 / TEST-140, API tests of the 6th attempt → 429: passed locally, merged (#81) |

## B2. Coverage check

- **Uncovered requirements:** none. Every FR, BR and NFR in [srs.md](srs.md) v0.1 maps to a feature or
  system responsibility and a sprint.
- **Features with no requirement:** none.
- **Split requirements:** BR-03 and BR-06 are established in Sprint 1 and extended in Sprint 2. Each
  extension must add tests to that sprint's STS.
- **Sprint 2 impact on Sprint 1 contracts:** when F-08 adds overdue loans, an overdue `CHECKED_OUT` request
  has `dueDate < today` but still occupies the item. F-02 must then change too: `committedPeriods` must
  include overdue `CHECKED_OUT` requests (not only `dueDate ≥ today`), and `availableToday` must be false
  while such a loan is open. F-02, F-03 and F-05 get a new contract version in Sprint 2.
- **Open Sprint 2 gaps (2026-11-29):** NFR-14 and the runtime commit of NFR-10 were allocated to SR-02 and are not
  implemented. They are recorded as G-01 and G-02 in [changes.md](changes.md) and moved to SR-03 by CH-03. Sprint 2
  is reported complete for F-06 to F-09 and the SR-02 pipeline, and incomplete for these two items.
- **Known verification gap:** NFR-07 to NFR-10 rely on Lab 5 evidence (CI runs, screenshots), not only on
  unit or API tests.
- **SR-03 (2026-12-06):** G-01 and G-02 are merged into `staging`. They are not yet released, and the commit of G-02
  has not been seen on a deployed service. The optional database guard for NFR-05 (AC-118) was not done; the row lock
  covers NFR-05.

## B3. Approved changes

Record any change to requirements, feature allocation or sprint after the baseline here, including the
date and reason. The original text stays in version history.

| Change ID | Date | Change | Reason | Approved by |
|---|---|---|---|---|
| CH-01 | 2026-11-12 | NFR-14 login throttling moved from SR-03 (Sprint 3) to SR-02 (Sprint 2). | The service is public from Sprint 2 with seeded accounts (PR #3 review). | Team (PR #3) |
| CH-02 | 2026-11-12 | Sprint 1 target moved from 8 Nov to 15 Nov, overlapping Lab 5. | Deliverable 1 date had passed before the specification was written (PR #3 review). | Team (PR #3) |
| CH-03 | 2026-11-29 | NFR-14 (login throttling) and the runtime commit in `/api/health` (NFR-10) moved from SR-02 back to SR-03, as AC-119 and AC-120. This reverses CH-01 for NFR-14. | Neither was implemented in Sprint 2. Recording the move keeps the gap visible instead of marking Sprint 2 complete. | Team (Deliverable 2 docs PR) |
| CH-04 | 2026-11-28 | Approving a request (FR-09, BR-03, F-05) rejects the overlapping pending requests automatically. F-05 contract v0.3, AC-29 and AC-34 revised, AC-121 to AC-127 and TEST-142 to TEST-148 added. See [CR-01](changes/CR-01-auto-reject-overlapping-requests.md). | Lab 7 change request: pending requests that can no longer be approved should not stay pending. | Team (CR-01); teammate review of the contract pending |

Findings from deployment, UAT and change requests, and their re-tests, are in [changes.md](changes.md).

## B4. Verification results by feature

Status words: *implemented* means the code is merged into `staging`; *passed* means its tests ran and passed on the
named commit. E2E specs are not run by CI; an E2E test counts as passed only with a recorded run (R3 below).

Runs used:

- **R1** `v0.2.0` (`cb2622d`): CI in deploy run `46140456364`. Server 21 files, 264 passed, 1 todo, 0 failed. Client
  9 files, 91 passed, 0 failed.
- **R2** `staging` (`669ac37`), local run on 2026-11-29: server 22 files, 283 passed, 1 todo, 0 failed. Client 10
  files, 100 passed, 0 failed.
- **R3** E2E on the `staging` code (`669ac37`), local run on 2026-11-29 against a freshly seeded `inventory_e2e`
  (`SEED_DEMO_REQUESTS=false`), built client served by the API: `bun run test:e2e`, 6 passed, 0 failed, 0 skipped.
- **R4** `staging` after F-11 (`d154698`), local runs on 2026-11-29: server 23 files, 310 passed, 1 todo, 0 failed.
  Client 10 files, 105 passed, 0 failed. E2E (as R3, reseeded): 7 passed, 0 failed, 0 skipped.
- **R5** `staging` (`db9bc2d`), local runs on 2026-12-06: server 30 files, 395 passed, 1 todo, 0 failed with LF line
  endings (with CRLF, TEST-150 fails). Client 14 files, 138 tests: TEST-133 failed in two of three runs, the third
  passed all 138. E2E (freshly seeded `inventory_e2e`): 65 passed, 0 failed, 0 skipped. Details:
  [SR-03 results](sprints/sprint-3/SR-03-evidence.md).
- **R6** `staging` after #90 (`dc552c2`), client only, runs on 2026-12-09: 14 files, 138 passed, 0 failed in each of 5
  full runs (30 more on the #90 branch). This fixes the TEST-100 and TEST-133 timing failures seen in R5. Server, E2E
  and perf are not repeated here; they are repeated on the release commit.

The one *todo* is `server/test/api/auth.test.ts:153` (a placeholder for F-02 to F-05 endpoints, already covered by
their own API tests). It is not counted as coverage.

| Feature | AC | Tests | Test files | Implemented | Unit / API / component | E2E | Release |
|---|---|---|---|---|---|---|---|
| F-01 to F-05 | AC-01 to AC-35 | TEST-01 to TEST-41 | see [Sprint 1 STS](sprints/sprint-1/sts.md) | Yes | Passed (R1, R2, R4) | TEST-41 `e2e/review-requests.spec.ts`: passed (R3, R4) | `v0.1.0`, `v0.2.0` |
| F-06 Cancel | AC-36 to AC-42 | TEST-42 to TEST-50 | `server/test/api/cancel.test.ts`, `client/src/pages/MyRequests.test.tsx`, `Requests.test.tsx`, `e2e/cancel-request.spec.ts` | Yes | Passed (R1, R2, R4) | TEST-50 passed (R3, R4) | `v0.2.0` |
| F-07 Checkout and return | AC-55 to AC-65 | TEST-65 to TEST-79 | `server/test/unit/checkoutWindow.test.ts`, `server/test/api/checkout.test.ts`, `return.test.ts`, `MyRequests.test.tsx`, `Requests.test.tsx`, `e2e/checkout-return.spec.ts` | Yes | Passed (R1, R2, R4) | TEST-79 passed (R3, R4) | `v0.2.0` |
| F-08 Overdue | AC-66 to AC-76 | TEST-80 to TEST-93 | `server/test/unit/overdue.test.ts`, `server/test/api/overdue.test.ts`, `Catalog.test.tsx`, `MyRequests.test.tsx`, `Overdue.test.tsx`, `RequestForm.test.tsx`, `Requests.test.tsx` | Yes | Passed (R1, R2, R4) | None planned (F-08 §7) | `v0.2.0` |
| F-09 Inventory | AC-43 to AC-54 | TEST-51 to TEST-64 | `server/test/unit/assetTag.test.ts`, `server/test/api/items.test.ts`, `ItemForm.test.tsx`, `ManageItems.test.tsx`, `e2e/inventory.spec.ts` | Yes | Passed (R1, R2, R4) | TEST-64 passed (R3, R4) | `v0.2.0` |
| SR-02 Deployment | NFR-07 to NFR-10, NFR-14 | Lab 5 C-01 to C-06 | `.github/workflows/ci-docker.yml`, `deploy.yml` | Partly: NFR-14 and the runtime commit not implemented (CH-03) | CI and deploy green on `cb2622d` | Post-deploy smoke test passed (run `46140456364`) | `v0.2.0` |
| F-10 Categories | AC-77 to AC-83 | TEST-94 to TEST-101 | `server/test/api/categories.test.ts`, `client/src/pages/ManageCategories.test.tsx`, `e2e/categories.spec.ts` | Yes (PR #64) | Passed (R2, R4) | TEST-101 passed (R3, R4) | `v0.3.0` (release PR #73) |
| F-11 Search | AC-84 to AC-91 | TEST-102 to TEST-110 | `server/test/api/search.test.ts`, `client/src/pages/Catalog.test.tsx`, `e2e/search.spec.ts` | Yes (PR #69, `d154698`) | Passed (R4) | TEST-110 passed (R4) | `v0.3.0` (release PR #73) |
| F-12 History | AC-92 to AC-97 | TEST-111 to TEST-116 | `server/test/api/history.test.ts`, `client/src/pages/ItemDetail.test.tsx`, `e2e/history.spec.ts` | Yes (#76) | Passed (R5) | TEST-116 passed (R5) | — |
| F-13 Dashboard | AC-98 to AC-105, AC-130 | TEST-117 to TEST-125, TEST-152 | `server/test/api/dashboard.test.ts`, `client/src/pages/Dashboard.test.tsx`, `client/src/pages/Requests.test.tsx`, `e2e/dashboard.spec.ts` | Yes (#77, #78) | Passed (R5) | TEST-125 passed (R5) | — |
| F-14 Report | AC-106 to AC-113 | TEST-126 to TEST-134 | `server/test/unit/csv.test.ts`, `server/test/api/report.test.ts`, `client/src/pages/Reports.test.tsx`, `e2e/report.spec.ts` | Yes (#79) | Passed (R5); TEST-133 failed in two of three R5 runs (timing), fixed in #90 and passed in R6 | TEST-134 passed (R5) | — |
| SR-03 | AC-114 to AC-120 (AC-118 not done), AC-131 to AC-133 | TEST-135 to TEST-141, TEST-153 to TEST-155 | `server/test/unit/perf.test.ts`, `server/test/api/throttle.test.ts`, `health.test.ts`, `requestsPaging.test.ts`, `client/src/pages/LoadMore.test.tsx`, `e2e/hardening.spec.ts`, `deploy/tests/` | Yes (#80, #81, #82, #87) | Passed (R5, [results](sprints/sprint-3/SR-03-evidence.md)) | TEST-136 to TEST-138 passed (R5) | — |
| UAT-D01 (F-02) | AC-128 | TEST-149, TEST-150 | `server/test/api/catalog.test.ts`, `seed.test.ts` (PR #70) | Yes (PR #70) | Passed locally on `6f9d284` | — | `v0.3.0` (release PR #73); UAT re-test pending |
| CR-01 (F-05) | AC-121 to AC-127, AC-129 | TEST-142 to TEST-148, TEST-151 | failing tests at `c8528d0` | No (contract in review, PR #66) | Red only | — | — |
