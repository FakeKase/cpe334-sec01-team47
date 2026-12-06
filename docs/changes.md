# Change and defect register

**Document version:** 0.4 (2026-12-06: G-01 and G-02 merged into `staging`)

One register for every finding from deployment (Lab 5), UAT (Lab 6), change requests (Lab 7) and maintenance since
the accepted Sprint 1 release. Requirement changes that alter the baseline are also recorded in
[traceability.md §B3](traceability.md#b3-approved-changes). A row is never deleted. When its status changes, the row
is updated and the date is given.

**Accepted Sprint 1 release:** `v0.1.0` (`e8e1a90`, release PR #33, 2026-11-15). Re-released with deployment fixes
as `v0.1.1` (`95b88cf`, release PR #52), which was the version under UAT.
**Accepted Sprint 2 release:** `v0.2.0` (`cb2622d`, release PR #63, merged 2026-11-28; the tag was added on
2026-11-29 to the same commit, which was already deployed by run `46140456364`).

## 1. Register

| ID | Source | Finding | Affects | Decision | Status | Fix / change and release | Re-test outcome |
|---|---|---|---|---|---|---|---|
| D-01 | Release review of PR #33 (Lab 5) | The image copied `client/dist`, but the server served only `/api`. `GET /` was 404 and the smoke test failed. | SR-02, NFR-09 | Accepted defect | Resolved | PR #34 (`795c82e`), in `v0.1.1` | Deploy run `45011041483` on `95b88cf`: smoke test of `/` passed |
| D-02 | Release review of PR #38 (Lab 5) | The CI syntax check skipped `release.sh`, and a plain `deploy.sh` turned demo seeding off. | SR-02, NFR-09 | Accepted defect | Resolved | PR #39 (`914dfb2`), in `v0.1.1` | CI loop now fails on a syntax error in the second file (checked in PR #39). Deploy run `45011041483` passed |
| D-03 | Failed deploy, run `44845169873` (Lab 5) | The migrate job kept the portal's placeholder `python` command; the Bun image has no Python, so migrations never ran. | SR-02, NFR-07 | Accepted defect | Resolved | PR #48 (`62fa7a6`), in `v0.1.1` (PR #52) | Deploy runs `45011041483` (`95b88cf`) and `46140456364` (`cb2622d`) passed, migrations included |
| D-04 | Maintenance (team) | In dark mode the date-picker icon on `/items/:id` was black on a dark field. | F-03, NFR-13 | Accepted defect (minor) | Resolved | PR #54 (`7644325`), in `v0.2.0` | Manual check in Chromium, light and dark (PR #54) |
| UAT-D01 | Lab 6 UAT of `v0.1.1` | Seeded items had no location or description, so the item detail page showed neither (FR-05). | F-02, FR-05 | Accepted defect. Contract revised: AC-128 (F-02), TEST-149, TEST-150 | Fixed; awaiting UAT re-test | PR #70: failing tests `53d8371`, fix `6f9d284`, data-only backfill migration for the deployed data. Released in `v0.3.0` (#73) | Server suite passes locally (286 passed, 1 todo). Independent UAT re-test after deployment: **pending** |
| UAT-D02 | Lab 6 UAT of `v0.1.1` (UAT-74, Tester 1) | The tester's script counted 0 "View" links on the catalog and reported navigation as unclear. | F-02, usability | Withdrawn by the UAT team at 20:52:26 ICT on 2026-11-25: the script counted before the page loaded; the re-check found all 11 controls and UAT-74 passed | Closed, not a defect | None needed | UAT-74 re-check PASS (2026-11-25) |
| CR-01 | Lab 7 change request (issue #67) | Approving a request should reject the overlapping `PENDING` requests in the same transaction. | F-05, FR-09, BR-03, BR-06, NFR-05 | Approved by the team 2026-11-28. Contract revision F-05 v0.3 (AC-121 to AC-127 and AC-129, AC-29 and AC-34 revised) | Contract in review (PR #66). Failing tests written (`c8528d0`). Not implemented | Planned: implementation PR after #66 is approved | Not yet run |
| G-01 | Deliverable 2 audit (2026-11-29) | NFR-14 login throttling was allocated to SR-02 (Sprint 2, CH-01) but was not implemented. | SR-02, NFR-14 | Open Sprint 2 gap. Moved to SR-03 by CH-03 (AC-119) | Fixed on `staging`; not yet released | PR #81 (`e090c9a`) | TEST-140 passed locally on `db9bc2d` |
| G-02 | Deliverable 2 audit (2026-11-29) | NFR-10: the image is tagged with the full commit SHA and the deploy run names it, but `GET /api/health` does not report the commit, so a user cannot read the running version. Lab 6 UAT confirmed this: both testers recorded the build as "declared `v0.1.1` / `95b88cf`, not independently verified". | SR-02, NFR-10 | Partly met. The runtime commit is moved to SR-03 by CH-03 (AC-120) | Fixed on `staging`; not yet released | PR #82 (`84c2b7a`) | TEST-141 passed locally on `db9bc2d`; not yet seen on a deployed service. Image tag = SHA is shown by each deploy run (e.g. `46140456364`) |

## 2. Baseline revisions

| ID | Date | Revision | Reason | Approved |
|---|---|---|---|---|
| CH-01 | 2026-11-12 | NFR-14 moved from SR-03 to SR-02 | The service is public from Sprint 2 with seeded accounts | Team (PR #3) |
| CH-02 | 2026-11-12 | Sprint 1 target moved from 8 Nov to 15 Nov | The Deliverable 1 date had passed | Team (PR #3) |
| CH-03 | 2026-11-29 | NFR-14 and the runtime commit of NFR-10 moved from SR-02 back to SR-03 (AC-119, AC-120). Sprint 2 is reported with these two as open gaps G-01 and G-02, not as complete. | Not implemented in Sprint 2. Recorded so the gap is visible rather than hidden | Team, in the PR that adds this register |
| AC-128 | 2026-11-29 | F-02 gains AC-128: every seeded item has a location and a description | UAT-D01 | Team (PR #70) |
| CR-01 | 2026-11-28 | F-05 v0.3: approve rejects overlapping pending requests | Lab 7 | Team; contract review in PR #66 |

## 3. Lab 6 UAT of `v0.1.1`

Two independent testers ran guide v0.2 against https://sa8227601-4d7hbszvwq-as.a.run.app from 25 to 28 Nov 2026
(Playwright 1.65.0, Chromium 158, macOS). Declared build: `v0.1.1` / `95b88cf`.

| Tester | Cases | PASS | FAIL | BLOCKED | Defects |
|---|---|---|---|---|---|
| Tester 1 | UAT-01 to UAT-16, UAT-60 to UAT-62, UAT-70, UAT-72, UAT-74 (22) | 21 | 1 (UAT-14) | 0 | UAT-D01; UAT-D02 withdrawn |
| Tester 2 | UAT-20 to UAT-28, UAT-30 to UAT-32, UAT-35, UAT-40 to UAT-45, UAT-71, UAT-73, UAT-99 (22) | 22 | 0 | 0 | None new; UAT-D01 still open |
| **Total** | **44** | **43** | **1** | **0** | **1 open (UAT-D01)** |

Tester 2 also passed the Section 5 two-borrower journey (approved booking shown to the other borrower without
identity; overlapping request refused). Early BLOCKED entries in the raw logs (UAT-25 to UAT-27, UAT-40 to UAT-45,
UAT-70) were re-run and passed; the totals above are the testers' final counts. Recorded caveats: UAT-35 used a
three-request fixture instead of the guide's, and a later restart check (27 to 28 Nov) matched every displayed record.

**UAT decision (recorded 2026-11-29 18:17:07 ICT by the UAT team):** Sprint 1 `v0.1.1` / `95b88cf` is **accepted
with minor defect**. UAT-D01 stays open until UAT-14 is re-tested on the deployed fix, with the testers' names, date
and time recorded. UAT-D02 is closed as not a defect. The UAT team's message names the fix release `v0.2.1`, the name
planned earlier; the fix now ships in `v0.3.0` (PR #73), which also carries Sprint 3 work.

## 4. Still to fill in

- The re-test of UAT-D01 by the UAT team once PR #70 is deployed.
