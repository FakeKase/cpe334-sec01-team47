# SR-03 — Check results

Contract: [SR-03](SR-03-product-hardening.md). Tests: [sts.md](sts.md), TEST-135 to TEST-141.

**These are pre-merge results.** They were run locally on 2026-12-03 at `bbc5f99`, a local merge of the three SR-03
branches into `staging` (`38d1c77`): the checks and UI fixes (`8327439`), login throttling (`6019775`) and the release
commit (`beb3cbe`). DoD 2 asks for the release commit, so the checks must be **repeated on the release commit** and the
results added here.

## Summary

| Check | Command | Result |
|---|---|---|
| Performance (TEST-135) | `bun run perf` in `server/` | Pass: both required endpoints under 500 ms (p95), exit 0 |
| 360 px, axe, keyboard (TEST-136 to TEST-138) and the earlier E2E specs | `bun run test:e2e` | 65 passed, 0 failed, 0 skipped. See note 1 |
| Server tests, including TEST-140 and TEST-141 | `bun run test` in `server/` | 29 files, 387 passed, 0 failed, 1 todo. See note 2 |
| Client tests | `bun run test` in `client/` | 132 passed, 0 failed. See note 3 |
| Deploy scripts | `deploy/tests/` | `test_smoke.py` 5 passed; `test_deploy_stub.sh` 13 PASS lines, 0 FAIL; `test_release_stub.sh` 5 PASS lines, 0 FAIL |
| Types and lint | `bun run typecheck`, `bunx oxlint` | Pass |

Environment: Windows 11, Bun 1.4.4, PostgreSQL 17 (a temporary local cluster; the project's database is PostgreSQL 16),
Playwright Chromium, E2E against a freshly seeded `inventory_e2e` with `SEED_DEMO_REQUESTS=false`.

1. An earlier full run at the same commit gave 64 passed, 1 failed: the Playwright worker process crashed on Windows
   (exit code 3221226505) during TEST-137 on `/items` (Custodian, dark). No assertion failed. The next full run passed
   65 of 65.
2. On a checkout with CRLF line endings, TEST-150 fails, because migration `20261129000100_backfill_item_details` is
   then read with CRLF. With that file in LF, as stored in git, all tests pass. This predates SR-03.
3. TEST-133 (`client/src/pages/Reports.test.tsx`) is timing-dependent and failed in some earlier runs. This predates
   SR-03.

## Performance (AC-114)

Commit: `bbc5f99`. Date: 2026-12-03T16:11:36Z. Machine: AMD Ryzen 7 8845HS, 16 threads, 15 GiB, Windows
10.0.26300 x64, Bun 1.4.4. 5 warm-up calls, then 50 sequential calls per endpoint.

| Endpoint | Required | Median ms | p95 ms | Max ms | Characters | Under 500 ms |
|---|---|---|---|---|---|---|
| GET /api/items | yes | 12.3 | 17.8 | 27.0 | 110710 | yes |
| GET /api/requests | yes | 386.2 | 433.8 | 444.3 | 3935173 | yes |
| GET /api/items?q=uno&freeFrom&freeTo | reported | 10.1 | 13.7 | 23.8 | 22237 | yes |
| GET /api/items/:id/history | reported | 6.9 | 11.1 | 14.0 | 43127 | yes |
| GET /api/dashboard | reported | 3.7 | 5.9 | 6.2 | 126 | yes |
| GET /api/reports/requests.csv (366 days) | reported | 435.6 | 478.6 | 486.6 | 1372839 | yes |

`GET /api/requests` and the 366-day report have little margin. The list returns all 5,000 requests (about 3.9 million
characters) with no paging, and these times are on a fast laptop with the database on the same machine. They say
nothing about Cloud Run.

## Responsive, accessibility and keyboard (AC-115 to AC-117)

- 17 screens of contract §2.2 at 360 × 640: no horizontal scroll, and every control at least 44 px high.
- axe-core (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`), 34 scans (17 screens, light and dark): no serious or critical
  violation. **No minor or moderate violation was reported**, so there is none to list.
- Three keyboard-only journeys: all complete.
- `/overdue` limit: a loan cannot be made overdue through the API, so the test serves the list with a real open loan
  moved into the past. The screen is real; that one response is rewritten.
- No separate manual check on a physical phone or with a screen reader was done.

Failures the checks found, all fixed:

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
