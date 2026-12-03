/** The pure parts of the NFR-11 measurement (SR-03 §2.1), so they can be tested without a database. */
import type { RequestStatus } from "@prisma/client"

import { addDays } from "../src/clock"

const ITEM_COUNT = 500
const REQUEST_COUNT = 5000
const BORROWER_COUNT = 100
/** The first item gets this many requests, so "the item with the most loans" has a long history. */
const BUSIEST_REQUESTS = 100
/** Requests start from this many days before today to 65 days after it: one year. */
const FIRST_DAY = -300
const YEAR = 365
const REQUIRED_P95_MS = 500

export function assertPerfDatabase(url: string) {
	const name = URL.canParse(url) ? new URL(url).pathname.slice(1) : ""
	// The URL holds a password, so the message does not repeat it (NFR-06).
	if (!name.endsWith("_perf")) throw new Error("Refusing to seed a database whose name does not end in _perf.")
}

/** mulberry32: a small seeded generator, so every run measures the same data. */
function random(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

const NAMES = [
	"Arduino Uno R3",
	"ESP32 DevKit",
	"Raspberry Pi 5 kit",
	"Fluke 117 multimeter",
	"Epson portable projector",
]

export type PerfItem = {
	assetTag: string
	name: string
	category: number
	status: "ACTIVE" | "MAINTENANCE" | "RETIRED"
}
export type PerfRequest = { item: number; borrower: number; startDate: string; dueDate: string; status: RequestStatus }

export function buildPerfData(today: string, categories = 4) {
	const next = random(334)
	const below = (n: number) => Math.floor(next() * n)

	const items: PerfItem[] = Array.from({ length: ITEM_COUNT }, (_, i) => ({
		assetTag: `PERF-${String(i + 1).padStart(4, "0")}`,
		name: `${NAMES[i % NAMES.length]} ${i + 1}`,
		category: i % categories,
		status: i % 50 === 17 ? "MAINTENANCE" : i % 50 === 33 ? "RETIRED" : "ACTIVE",
	}))

	const counts = items.map(() => 0)
	counts[0] = BUSIEST_REQUESTS
	for (let n = BUSIEST_REQUESTS; n < REQUEST_COUNT; n++) counts[1 + (n % (ITEM_COUNT - 1))]++

	const requests = counts.flatMap((count, item) => {
		// The year is cut into one slot per request and each period stays in its slot, so no two overlap.
		const slot = Math.floor(YEAR / count)
		return Array.from({ length: count }, (_, k): PerfRequest => {
			const startDate = addDays(today, FIRST_DAY + k * slot + below(2))
			const dueDate = addDays(startDate, below(Math.min(slot - 1, 14)))
			// The last slot that is over may still be out: that loan is overdue.
			const lastPast = dueDate < today && addDays(today, FIRST_DAY + (k + 1) * slot) >= today
			const roll = next()
			let status: RequestStatus
			if (dueDate < today)
				status =
					lastPast && roll < 0.2 ? "CHECKED_OUT" : roll < 0.75 ? "RETURNED" : roll < 0.87 ? "REJECTED" : "CANCELLED"
			else if (startDate <= today) status = roll < 0.7 ? "CHECKED_OUT" : "APPROVED"
			else status = roll < 0.4 ? "PENDING" : roll < 0.8 ? "APPROVED" : roll < 0.9 ? "REJECTED" : "CANCELLED"
			return { item, borrower: below(BORROWER_COUNT), startDate, dueDate, status }
		})
	})

	return { items, requests, borrowers: BORROWER_COUNT }
}

export type Timing = { median: number; p95: number; max: number }
export type Row = Timing & { name: string; required: boolean }

/** Median, nearest-rank 95th percentile and slowest, in the unit of `times`. */
export function summarize(times: number[]): Timing {
	const sorted = [...times].sort((a, b) => a - b)
	const half = sorted.length / 2
	const median = (sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2
	return { median, p95: sorted[Math.ceil(sorted.length * 0.95) - 1], max: sorted.at(-1)! }
}

/** The exit code of AC-114: 1 when a required endpoint has a p95 of 500 ms or more. */
export const verdict = (rows: Row[]) => (rows.some((r) => r.required && r.p95 >= REQUIRED_P95_MS) ? 1 : 0)
