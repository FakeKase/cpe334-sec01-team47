# Sprint 3 — Contracts

**Sprint goal:** finish the remaining baseline features (search, history, dashboard, report, categories) and prove
the product is fast, usable on a phone and usable without a mouse. See [plan.md §D4](../plan.md).

## Contents

| Contract | Feature | Requirements | AC | Tests | Status |
|---|---|---|---|---|---|
| [F-10](F-10-category-management.md) | Category management | FR-17 | AC-77 to AC-83 | TEST-94 to TEST-101 | Implemented and tested (server, component and E2E tests passed on `669ac37`). Merged (#64), released in `v0.3.0`. |
| [F-11](F-11-catalog-search.md) | Catalog search and date availability | FR-18, NFR-11 | AC-84 to AC-91 | TEST-102 to TEST-110 | Implemented and tested. Merged (#69, `d154698`), released in `v0.3.0`. Contract v0.3. |
| [F-12](F-12-item-history.md) | Item loan history | FR-19 | AC-92 to AC-97 | TEST-111 to TEST-116 | Implemented and tested (server, component and E2E tests passed locally on `6ce6e30`). Contract v0.2. Merged into `staging` (#76). |
| [F-13](F-13-custodian-dashboard.md) | Custodian dashboard | FR-20 | AC-98 to AC-105, AC-130 | TEST-117 to TEST-125, TEST-152 | Implemented and tested (server, component and E2E tests passed locally on `f6ef287`; TEST-152 in PR #78). Contract v0.3. Merged (#77); tab-state fix merged (#78). |
| [F-14](F-14-loan-report.md) | Loan report export | FR-21 | AC-106 to AC-113 | TEST-126 to TEST-134 | Implemented and tested (server, component and E2E tests passed locally on `2c64779`). Contract v0.2. Merged into `staging` (#79). DoD 5 (the NFR-11 run) is done with SR-03. |
| [SR-03](SR-03-product-hardening.md) | Product hardening | NFR-11, NFR-12, NFR-13, NFR-14, NFR-10 (NFR-05 guard optional) | AC-114 to AC-120, AC-131 to AC-133 | TEST-135 to TEST-141, TEST-153 to TEST-155 | Implemented and merged into `staging` (#80, #81, #82, #87), except the optional AC-118 (not done). [Results](SR-03-evidence.md) on `db9bc2d`; to be repeated on the release commit. Contract v0.4. |
| [sts.md](sts.md) | Software Test Specification | | all | TEST-94 to TEST-155 | |

Status words mean: *contract written* is a reviewed document, *implemented* is code that runs, *tested* is tests that
ran and passed on a named commit. A feature is *accepted* only after its Definition of Done holds. Nothing in this
table is marked done without a test run.

## Order and dependencies

F-10 comes first (nothing depends on it). F-11 and F-12 need only finished features. F-13 and F-14 read the same data
and can be built in either order. SR-03 runs last, because it measures and scans the finished screens.

## Rules for every Sprint 3 contract

- The workflow is: contract and tests first (a `docs:` and a `test:` commit, with the failing output kept), then the
  code, then a PR into `staging` reviewed by the other student. See the
  [Sprint 1 workflow](../sprint-1/README.md#e2-workflow-for-each-feature).
- The Definition of Done is in each contract (§8) and adds to the
  [product Definition of Done](../sprint-1/README.md#e3-definition-of-done).
- A change to a contract after review is a new version with a row in its version history, and the STS and the
  traceability matrix change in the same PR.
- AC and TEST numbers continue from Sprint 2 (AC-76 and TEST-93 were the last). They are never reused.

## Remaining work to 13 December

Plan of 2026-11-29. Feature work is finished by 3 December, before the main examination days. Verification follows
by 6 December. 12 and 13 December are kept for the final release, UAT re-tests and the video only. Owners: Noppawit
Tanmanee (67070501082, GitHub `FakeKase`) and Jakkaphat Chalermphanaphan (67070501056, GitHub `gxjakkap`). Status words as in §Contents.

| Feature or defect | Current status (v0.3.0) | Remaining action | Depends on | Owner and target |
|---|---|---|---|---|
| UAT-D01 (AC-128) | Fixed, tested on `6f9d284`, released in `v0.3.0` (#70, #73) | Independent UAT re-test on the deployed `v0.3.0` | `v0.3.0` deployed | UAT team, arranged by Noppawit; 1 Dec |
| F-10 (AC-77 to AC-83) | Implemented, server and component tests passed; released in `v0.3.0` | TEST-101 passed on `669ac37` (2026-11-29); repeat on the `v0.3.0` merge commit | `v0.3.0` | Noppawit; 30 Nov |
| CR-01 (AC-121 to AC-127, AC-129) | Contract in review (#66); failing tests at `c8528d0` | Approve #66, implement, PR, verify the changed and a preserved behavior | #66 approved; rebase on #70 (both edit the Sprint 1 STS history) | Noppawit; 30 Nov |
| F-12 (AC-92 to AC-97) | Merged (#76) | Repeat on the release commit | Final release | Jakkaphat; with the release |
| G-01 NFR-14 (AC-119) | Merged (#81); TEST-140 passed on `db9bc2d` | Repeat on the release commit | Final release | Noppawit; with the release |
| G-02 NFR-10 (AC-120) | Merged (#82); TEST-141 passed on `db9bc2d` | Image build and smoke check at the release | Final release | Noppawit; with the release |
| F-13 (AC-98 to AC-105, AC-130) | Merged (#77, #78) | Repeat on the release commit | Final release | Jakkaphat; with the release |
| F-14 (AC-106 to AC-113) | Merged (#79); TEST-133 is still timing-dependent | Fix or disclose TEST-133; repeat on the release commit | Final release | Jakkaphat; with the release |
| SR-03 (AC-114 to AC-117, AC-131 to AC-133) | Merged (#80, #87), passed on `db9bc2d`; AC-118 not done | Repeat the checks on the release commit; rerun `bun run perf` on the Xeon that failed in review | Final release | Both; with the release |
| E2E evidence | Specs exist; not run in CI | Recorded Playwright run on each release commit | Each release | Both; with each release |
| Final release | — | Release PR, tag `v1.0.0`, deploy, smoke test, final UAT re-tests, demo video | Everything above | Both; 12–13 Dec |

## Version history

| Version | Date | Change | Reason |
|---|---|---|---|
| 0.1 | 2026-11-28 | Contracts for F-11 to F-14 and SR-03 added next to F-10 | Deliverable 2 |
| 0.2 | 2026-11-29 | F-10 status updated; remaining-work plan to 13 Dec added | Deliverable 2 |
| 0.3 | 2026-12-06 | F-12, F-13, F-14 and SR-03 recorded as merged, with the SR-03 results | SR-03 |
