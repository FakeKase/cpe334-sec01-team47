# Part B (2/2) — Requirements Traceability

**Document version:** 0.2 (draft, 2026-11-12)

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
| FR-09 Approve | F-05 | 1 | AC-28 / TEST-32, TEST-40, TEST-41 |
| FR-10 Reject with reason | F-05 | 1 | AC-31 / TEST-35, TEST-41 |
| FR-11 Cancel | F-06 | 2 | AC-36 to AC-42 / TEST-42 to TEST-50 (API per allowed and forbidden state, concurrency, component, E2E) |
| FR-12 Checkout | F-07 | 2 | AC-55 to AC-59, AC-64, AC-65 / TEST-65 to TEST-70, TEST-75, TEST-76, TEST-78, TEST-79 (API, window boundaries, concurrency, component, E2E) |
| FR-13 Return | F-07 | 2 | AC-58 to AC-65 / TEST-69 to TEST-74, TEST-77 to TEST-79 (API GOOD and DAMAGED, DB check of the item status, validation, component, E2E) |
| FR-14 Overdue | F-08 | 2 | AC-66 to AC-68, AC-73 to AC-75 / TEST-80 (unit, fixed clock), TEST-81 to TEST-83, TEST-89 (API, incl. the F-02 regression), TEST-90 to TEST-92 (component) |
| FR-15 Create/edit items | F-09 | 2 | AC-43–AC-46, AC-52, AC-54 / TEST-51, TEST-53–TEST-55, TEST-61, TEST-63, TEST-64 |
| FR-16 Item status | F-09 | 2 | AC-47, AC-48, AC-51, AC-53 / TEST-56, TEST-57, TEST-60, TEST-62, TEST-64 |
| FR-17 Categories | F-10 | 3 | AC-77 to AC-83 / TEST-94 to TEST-101 (API create, rename, case-insensitive duplicate, concurrency, validation, roles; component; E2E). Run on this branch: all pass (see the F-10 PR). |
| FR-18 Search / availability | F-11 | 3 | AC-84 to AC-91 / TEST-102 to TEST-110 (API keyword, combined filters, overlap and overdue boundaries, validation, access; component; E2E). Run on 5d2834b: all pass (see the F-11 PR). |
| FR-19 Item history | F-12 | 3 | Planned: AC-92 to AC-97 / TEST-111 to TEST-116 (API content, order, empty and retired, role; component; E2E). Contract written, not implemented. |
| FR-20 Dashboard | F-13 | 3 | Planned: AC-98 to AC-105 / TEST-117 to TEST-125 (API counts against a fixture, day boundaries, consistency with the lists, role; component; E2E). Contract written, not implemented. |
| FR-21 CSV report | F-14 | 3 | Planned: AC-106 to AC-113 / TEST-126 to TEST-134 (unit CSV writer, API rows, range rule, quoting, formula guard, validation, role; component; E2E). Contract written, not implemented. |

### Business rules

| Req | Feature / responsibility | Sprint | Verification |
|---|---|---|---|
| BR-01 Valid loan period | F-03 | 1 | AC-16 / TEST-18 (unit), TEST-19 |
| BR-02 Only active items | F-03 (create), F-05 (approve) | 1 | AC-18, AC-30 / TEST-21, TEST-34 |
| BR-03 No double booking | F-03, F-05; overdue extension in F-08 (also changes F-02) | 1 (ext. 2) | AC-19, AC-29, AC-34 / TEST-22 (unit), TEST-23, TEST-33, TEST-39; AC-70 to AC-72 / TEST-86 to TEST-88 (overdue extension, incl. checkout) |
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
| NFR-10 Traceable releases | SR-02 | 2 | Lab 5 C-06; smoke test reads `/api/health` commit |
| NFR-11 Performance | SR-03 (with F-11) | 3 | Planned: AC-114 / TEST-135 (`bun run perf`, 500 items and 5,000 requests, 50 sequential calls, p95 < 500 ms). Contract written, not implemented. |
| NFR-12 Responsive UI | SR-03 | 3 | Planned: AC-115 / TEST-136 (Playwright 360 × 640 on every screen, no horizontal scroll) + manual check. Contract written, not implemented. |
| NFR-13 Accessibility basics | SR-03 | 3 | Planned: AC-116, AC-117 / TEST-137, TEST-138 (axe-core in both themes, keyboard-only journeys). Contract written, not implemented. |
| NFR-14 Login throttling | SR-02 | 2 | API test of 6th attempt → 429 |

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
- **Known verification gap:** NFR-07 to NFR-10 rely on Lab 5 evidence (CI runs, screenshots), not only on
  unit or API tests.

## B3. Approved changes

Record any change to requirements, feature allocation or sprint after the baseline here, including the
date and reason. The original text stays in version history.

| Change ID | Date | Change | Reason | Approved by |
|---|---|---|---|---|
| CH-01 | 2026-11-12 | NFR-14 login throttling moved from SR-03 (Sprint 3) to SR-02 (Sprint 2). | The service is public from Sprint 2 with seeded accounts (PR #3 review). | Team (PR #3) |
| CH-02 | 2026-11-12 | Sprint 1 target moved from 8 Nov to 15 Nov, overlapping Lab 5. | Deliverable 1 date had passed before the specification was written (PR #3 review). | Team (PR #3) |
