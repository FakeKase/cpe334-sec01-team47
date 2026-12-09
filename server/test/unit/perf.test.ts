import { describe, expect, it } from "vitest"

import { assertPerfDatabase, buildPerfData, summarize, verdict } from "../../scripts/perfLib"

const TODAY = "2026-12-04"

describe("perf database guard (TEST-135, AC-114)", () => {
	it("accepts a database whose name ends in _perf", () => {
		expect(() => assertPerfDatabase("postgresql://u:p@localhost:5432/inventory_perf?schema=public")).not.toThrow()
	})

	it.each([
		"postgresql://u:p@localhost:5432/yuempuenma",
		"postgresql://u:p@localhost:5432/inventory_test?schema=public",
		"postgresql://u:p@localhost:5432/inventory_perf_old",
		"postgresql://u:p_perf@localhost:5432/yuempuenma?application_name=x_perf",
		"",
	])("refuses %j without printing it", (url) => {
		expect(() => assertPerfDatabase(url)).toThrow("Refusing to seed a database whose name does not end in _perf.")
	})
})

describe("perf data (TEST-135, SR-03 §2.1)", () => {
	const data = buildPerfData(TODAY)

	it("has 500 items, 5,000 requests, 100 Borrowers", () => {
		expect(data.items).toHaveLength(500)
		expect(data.requests).toHaveLength(5000)
		expect(data.borrowers).toBe(100)
		expect(new Set(data.items.map((i) => i.assetTag)).size).toBe(500)
	})

	it("has a few items in maintenance and retired, and names that match q=uno", () => {
		for (const status of ["MAINTENANCE", "RETIRED"] as const) {
			const n = data.items.filter((i) => i.status === status).length
			expect(n).toBeGreaterThan(0)
			expect(n).toBeLessThan(50)
		}
		expect(data.items.some((i) => i.name.includes("Uno"))).toBe(true)
	})

	it("has all six statuses, a year of dates and some overdue loans", () => {
		expect(new Set(data.requests.map((r) => r.status))).toEqual(
			new Set(["PENDING", "APPROVED", "REJECTED", "CANCELLED", "CHECKED_OUT", "RETURNED"])
		)
		const dates = data.requests.flatMap((r) => [r.startDate, r.dueDate]).sort()
		const days = (Date.parse(dates.at(-1)!) - Date.parse(dates[0])) / 86_400_000
		expect(days).toBeGreaterThan(330)
		expect(data.requests.some((r) => r.status === "CHECKED_OUT" && r.dueDate < TODAY)).toBe(true)
		expect(data.requests.every((r) => r.dueDate >= r.startDate)).toBe(true)
	})

	it("never books an item twice: APPROVED and CHECKED_OUT periods of one item do not overlap", () => {
		const held = data.requests
			.filter((r) => r.status === "APPROVED" || r.status === "CHECKED_OUT")
			.sort((a, b) => a.item - b.item || a.startDate.localeCompare(b.startDate))
		const clashes = held.filter((r, i) => i > 0 && held[i - 1].item === r.item && r.startDate <= held[i - 1].dueDate)
		expect(clashes).toEqual([])
	})

	it("is the same on every run (fixed random seed)", () => {
		expect(buildPerfData(TODAY)).toEqual(data)
	})
})

describe("timings and verdict (TEST-135, AC-114)", () => {
	const times = Array.from({ length: 50 }, (_, i) => 50 - i) // 1..50, unsorted

	it("reports the median, the nearest-rank 95th percentile and the slowest", () => {
		expect(summarize(times)).toEqual({ median: 25.5, p95: 48, max: 50 })
	})

	it("fails only when a required endpoint has a p95 of 500 ms or more", () => {
		const row = (p95: number, required: boolean) => ({ name: "x", required, median: 1, p95, max: p95 })
		expect(verdict([row(499.9, true), row(900, false)])).toBe(0)
		expect(verdict([row(500, true)])).toBe(1)
	})
})
