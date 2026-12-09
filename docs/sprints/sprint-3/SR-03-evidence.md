# SR-03 — Check results

Contract: [SR-03](SR-03-product-hardening.md). Tests: [sts.md](sts.md), TEST-135 to TEST-141.

**These are not yet release results.** They were run locally on 2026-12-06 on the merged `staging` code (`db9bc2d`,
after #80, #81, #82 and #87; the runs were made on `d4d577d`, which adds only documents). DoD 2 asks for the release
commit, so the checks must be **repeated on the release commit** and the results added here.

## Summary

| Check | Command | Result |
|---|---|---|
| Performance (TEST-135) | `bun run perf` in `server/` | Pass: both required endpoints under 500 ms (p95), exit 0 |
| 360 px, axe, keyboard (TEST-136 to TEST-138) and the earlier E2E specs | `bun run test:e2e` | 65 passed, 0 failed, 0 skipped. The hardening specs alone, run again: 54 passed |
| Server tests, including TEST-140, TEST-141, TEST-153 and TEST-154 | `bun run test` in `server/` | 30 files, 395 passed, 0 failed, 1 todo, with LF line endings. See note 1 |
| Client tests, including TEST-155 | `bun run test` in `client/` | 14 files, 138 tests. On `db9bc2d`, three runs: 137 passed and 1 failed twice, then 138 passed (TEST-133, see note 2). After #90 (`dc552c2`), five runs: 138 passed, 0 failed every time |
| Deploy scripts | `deploy/tests/` | `test_smoke.py` 5 passed; `test_deploy_stub.sh` 13 PASS lines, 0 FAIL; `test_release_stub.sh` 5 PASS lines, 0 FAIL |
| Types, lint and build | `bun run typecheck`, `bunx oxlint`, `bun run build` | Pass |

Environment: Windows 11, Bun 1.4.4, Node 24.15.0, PostgreSQL 17 (a temporary local cluster; the project's database is
PostgreSQL 16), Playwright Chromium, E2E against a freshly seeded `inventory_e2e` with `SEED_DEMO_REQUESTS=false`.

1. On a checkout with CRLF line endings, TEST-150 fails (394 passed, 1 failed), because migration
   `20261129000100_backfill_item_details` is then read with CRLF. With that file in LF, as stored in git, all tests
   pass. This predates SR-03.
2. The failure both times was TEST-133 (`client/src/pages/Reports.test.tsx`), which was timing-dependent and predates
   SR-03. TEST-100 (`ManageCategories.test.tsx`) had the same cause. Both are **fixed in #90** (`dc552c2`): the mock
   server now holds its reply until the test has checked that the button is disabled. Evidence for the fix: 30 full
   client runs on the #90 branch (138 passed each time), and 5 more full runs on `staging` after the merge on
   2026-12-09 (138 passed each time). Only the two test files changed; no product code.

## Performance (AC-114)

Commit: `d4d577d` (code of `db9bc2d`). Date: 2026-12-06T01:28:09Z. Machine: AMD Ryzen 7 8845HS, 16 threads, 15 GiB,
Windows 10.0.26300 x64, Bun 1.4.4. 5 warm-up calls, then 50 sequential calls per endpoint.

| Endpoint | Required | Median ms | p95 ms | Max ms | Characters | Under 500 ms |
|---|---|---|---|---|---|---|
| GET /api/items | yes | 12.6 | 15.1 | 17.0 | 110710 | yes |
| GET /api/requests | yes | 9.8 | 12.4 | 13.1 | 64429 | yes |
| GET /api/items?q=uno&freeFrom&freeTo | reported | 7.4 | 9.7 | 11.8 | 22237 | yes |
| GET /api/items/:id/history | reported | 5.9 | 8.5 | 9.0 | 43127 | yes |
| GET /api/dashboard | reported | 3.8 | 5.3 | 8.0 | 126 | yes |
| GET /api/reports/requests.csv (366 days) | reported | 318.0 | 341.7 | 344.0 | 1372839 | yes |

These times are on a fast laptop with the database on the same machine. They say nothing about Cloud Run.

### The failure found in review, and its fix

In the review of #80, the same run on `8327439` passed on two machines and failed on a third:

| Machine | `GET /api/requests` p95 ms | Report (366 days) p95 ms | Verdict |
|---|---|---|---|
| Apple M4, 10 threads, 16 GiB, macOS, Bun 1.3.9 | 126.1 | 137.4 | pass |
| i7-11700K, 16 threads, 16 GiB, Windows 11, Bun 1.4.4 | 227.5 | 232.1 | pass |
| Xeon E5-2698 v3, 4 threads, 6 GiB, Linux, Bun 1.4.4 | 760.9 | 794.9 | **fail** |

The unfiltered `GET /api/requests` returned all 5,000 requests (about 3.9 MB). #87 pages it (default 100,
[F-04 v0.3](../sprint-1/F-04-my-requests.md), AC-131 to AC-133). **No run on the Xeon after #87 is recorded**, so the fix
is not confirmed on the machine that failed. The report endpoint is not required; it was also over 500 ms there and #87
does not change it.

## Responsive, accessibility and keyboard (AC-115 to AC-117)

- 17 screens of contract §2.2 at 360 × 640: no horizontal scroll, and every control at least 44 px high.
- axe-core (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`), 34 scans (17 screens, light and dark): no serious or critical
  violation. **No minor or moderate violation was reported**, so there is none to list.
- Three keyboard-only journeys: all complete.
- `/overdue` limit: a loan cannot be made overdue through the API, so the test serves the list with a real open loan
  moved into the past. The screen is real; that one response is rewritten.
- No minor or moderate violation was reported in the 2026-12-06 run either.
- No separate manual check on a physical phone or with a screen reader was done.

Failures the checks found during implementation, all fixed:

| Test | Screen | Finding | Fix |
|---|---|---|---|
| TEST-136 | `/items/:id` | A long item name or location scrolled sideways (626 px in a 360 px window) | `c1fee24` |
| TEST-136 | `/items/:id`, item form | The back links were 23 px high | `8a24125` |
| TEST-137 | Retired badge | Contrast 4.34:1 (light) and 4.03:1 (dark) | `adbba92` |
| TEST-137 | `/dashboard` | The accessible name of a card did not contain its visible label in order | `18b6331`, `8327439` |

## Login throttling and release commit (AC-119, AC-120)

- TEST-140: `server/test/api/throttle.test.ts`, 9 tests, with an injected clock.
- TEST-141: `server/test/api/health.test.ts` and `deploy/tests/`.
- **Not yet run:** a real image build with `GIT_COMMIT`, and the post-deploy smoke test against a deployed service.
  Docker was not running on the machine used. Both are checked at the next release.

## Not done

| Item | Reason |
|---|---|
| AC-118 / TEST-139, exclusion constraint (optional) | Skipped to keep the time to 6 December for the required checks. NFR-05 stays covered by the row lock (TEST-34, TEST-39). No migration was written, so the go / no-go query of §2.3 was not run. |
