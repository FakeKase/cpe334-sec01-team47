import type { RequestStatus } from "@prisma/client"
import { parse } from "csv-parse/sync"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { loginAs, startTestApp } from "../helpers/app"
import { borrower1, insertRequest, prisma, resetDb, userId } from "../helpers/db"

const app = startTestApp()

beforeAll(resetDb)
beforeEach(resetDb)
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

/** F-14 §2, in this order. Written out here so the test does not take the list from the code it checks. */
const HEADER = [
	"requestId",
	"assetTag",
	"itemName",
	"category",
	"borrower",
	"status",
	"startDate",
	"dueDate",
	"purpose",
	"createdAt",
	"decidedBy",
	"decidedAt",
	"rejectionReason",
	"cancelledAt",
	"checkedOutBy",
	"checkedOutAt",
	"returnedTo",
	"returnedAt",
	"returnCondition",
	"returnNote",
	"overdue",
]

type Who = "BORROWER" | "CUSTODIAN"

/** Real fetch, so the bytes (and the BOM) are what a browser gets. `text` keeps the BOM. */
async function report(query: string, who: Who | null = "CUSTODIAN") {
	const headers: Record<string, string> = who ? { Authorization: `Bearer ${await loginAs(app.url, who)}` } : {}
	const res = await fetch(`${app.url}/api/reports/requests.csv${query}`, { headers })
	const bytes = new Uint8Array(await res.arrayBuffer())
	const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)
	return { res, bytes, text }
}

/** A standard CSV reader, strict about quotes and the column count (F-14 DoD 3). */
const rows = (text: string): string[][] => parse(text, { bom: true })
/** The data rows as objects keyed by the header. */
const records = (text: string) => {
	const [header, ...data] = rows(text)
	expect(header).toEqual(HEADER)
	return data.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])) as Record<string, string>)
}
const ids = (text: string) => records(text).map((r) => r.requestId)

const custodian = () => userId("custodian@example.test")
const at = (iso: string) => new Date(iso)

describe("GET /api/reports/requests.csv: the file (TEST-127, AC-106)", () => {
	it("returns the BOM, the 21 headers and one row per request equal to the stored values", async () => {
		const [b1, c] = [await borrower1(), await custodian()]
		const decided = { decidedById: c, decidedAt: at("2026-11-02T03:00:00Z") }
		const out = { ...decided, checkedOutById: c, checkedOutAt: at("2026-11-05T02:30:00Z") }
		const created = (day: string) => ({ createdAt: at(`2026-11-${day}T01:00:00Z`) })
		const fixture: [string, string, string, RequestStatus, object][] = [
			["CPE-0001", "2026-11-20", "2026-11-21", "PENDING", { ...created("10"), purpose: "Pending one" }],
			["CPE-0002", "2026-11-18", "2026-11-19", "APPROVED", { ...created("01"), ...decided, purpose: "Approved" }],
			[
				"CPE-0003",
				"2026-11-18",
				"2026-11-19",
				"REJECTED",
				{ ...created("02"), ...decided, rejectionReason: "Needed for an exam", purpose: "Rejected" },
			],
			[
				"CPE-0101",
				"2026-11-16",
				"2026-11-17",
				"CANCELLED",
				{ ...created("03"), cancelledAt: at("2026-11-04T09:15:00Z"), purpose: "Cancelled" },
			],
			["CPE-0201", "2026-11-10", "2026-11-12", "CHECKED_OUT", { ...created("01"), ...out, purpose: "Still out" }],
			[
				"CPE-0202",
				"2026-11-05",
				"2026-11-07",
				"RETURNED",
				{
					...created("01"),
					...out,
					returnedToId: c,
					returnedAt: at("2026-11-07T08:45:00Z"),
					returnCondition: "DAMAGED",
					returnNote: "Probe tip bent",
					purpose: "Returned",
				},
			],
		]
		for (const [tag, start, due, status, extra] of fixture) await insertRequest(tag, b1, start, due, status, extra)

		const { res, bytes, text } = await report("?from=2026-11-01&to=2026-11-30")
		expect(res.status).toBe(200)
		expect(res.headers.get("content-type")).toMatch(/^text\/csv/)
		expect(res.headers.get("content-disposition")).toBe('attachment; filename="loans_2026-11-01_2026-11-30.csv"')
		// The file holds names, purposes and notes; no browser or proxy may keep it (review of #79).
		expect(res.headers.get("cache-control")).toBe("no-store")
		expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf])

		const stored = await prisma.borrowRequest.findMany({
			include: {
				item: { include: { category: true } },
				borrower: true,
				decidedBy: true,
				checkedOutBy: true,
				returnedTo: true,
			},
		})
		const iso = (d: Date | null) => d?.toISOString() ?? ""
		const day = (d: Date) => d.toISOString().slice(0, 10)
		const expected = stored.map((r) => ({
			requestId: r.id,
			assetTag: r.item.assetTag,
			itemName: r.item.name,
			category: r.item.category.name,
			borrower: r.borrower.displayName,
			status: r.status,
			startDate: day(r.startDate),
			dueDate: day(r.dueDate),
			purpose: r.purpose,
			createdAt: iso(r.createdAt),
			decidedBy: r.decidedBy?.displayName ?? "",
			decidedAt: iso(r.decidedAt),
			rejectionReason: r.rejectionReason ?? "",
			cancelledAt: iso(r.cancelledAt),
			checkedOutBy: r.checkedOutBy?.displayName ?? "",
			checkedOutAt: iso(r.checkedOutAt),
			returnedTo: r.returnedTo?.displayName ?? "",
			returnedAt: iso(r.returnedAt),
			returnCondition: r.returnCondition ?? "",
			returnNote: r.returnNote ?? "",
			overdue: String(r.status === "CHECKED_OUT" && day(r.dueDate) < "2026-11-15"),
		}))
		const got = records(text)
		expect(got).toHaveLength(6)
		expect([...got].sort((a, b) => a.requestId.localeCompare(b.requestId))).toEqual(
			expected.sort((a, b) => a.requestId.localeCompare(b.requestId))
		)

		// startDate order, and a few values written out by hand.
		expect(got.map((r) => r.status)).toEqual([
			"RETURNED",
			"CHECKED_OUT",
			"CANCELLED",
			"APPROVED",
			"REJECTED",
			"PENDING",
		])
		const returned = got[0]
		expect(returned).toMatchObject({
			assetTag: "CPE-0202",
			itemName: "Fluke 117 multimeter",
			category: "Measurement instruments",
			borrower: "Borrower One",
			returnedTo: "Custodian",
			returnedAt: "2026-11-07T08:45:00.000Z",
			returnCondition: "DAMAGED",
			returnNote: "Probe tip bent",
			overdue: "false",
		})
		expect(got[1].overdue).toBe("true")
		expect(got[4].rejectionReason).toBe("Needed for an exam")
		expect(text).not.toContain("@example.test") // no e-mail address
	})

	it("orders rows by startDate, then createdAt, then requestId", async () => {
		const b1 = await borrower1()
		const same = at("2026-11-03T01:00:00Z")
		const later = await insertRequest("CPE-0001", b1, "2026-11-20", "2026-11-21", "PENDING", {
			createdAt: at("2026-11-04T01:00:00Z"),
		})
		const idB = await insertRequest("CPE-0002", b1, "2026-11-20", "2026-11-21", "PENDING", {
			id: "00000000-0000-4000-8000-00000000000b",
			createdAt: same,
		})
		const idA = await insertRequest("CPE-0003", b1, "2026-11-20", "2026-11-21", "PENDING", {
			id: "00000000-0000-4000-8000-00000000000a",
			createdAt: same,
		})
		const first = await insertRequest("CPE-0101", b1, "2026-11-19", "2026-11-21", "PENDING", {
			createdAt: at("2026-11-09T01:00:00Z"),
		})

		const { text } = await report("?from=2026-11-01&to=2026-11-30")
		expect(ids(text)).toEqual([first.id, idA.id, idB.id, later.id])
	})

	it("a range with no request returns the header row only", async () => {
		await insertRequest("CPE-0001", await borrower1(), "2026-11-20", "2026-11-21", "PENDING")

		const { res, bytes, text } = await report("?from=2027-01-01&to=2027-01-31")
		expect(res.status).toBe(200)
		expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf])
		expect(rows(text)).toEqual([HEADER])
		expect(text.endsWith("\r\n")).toBe(true)
	})
})

describe("the range rule (TEST-128, AC-107)", () => {
	it("includes every request whose period touches the range, and an overdue loan runs to today", async () => {
		const b1 = await borrower1()
		const req = async (tag: string, start: string, due: string, status: RequestStatus = "PENDING") =>
			(await insertRequest(tag, b1, `2026-11-${start}`, `2026-11-${due}`, status)).id
		const r18to20 = await req("CPE-0001", "18", "20")
		const r22to24 = await req("CPE-0002", "22", "24")
		const r21 = await req("CPE-0003", "21", "21")
		await req("CPE-0101", "17", "19")
		await req("CPE-0102", "23", "25")
		const r10to30 = await req("CPE-0201", "10", "30", "APPROVED")
		const stillOut = await req("CPE-0202", "10", "12", "CHECKED_OUT")
		await req("CPE-0203", "10", "12", "RETURNED")

		const wide = ids((await report("?from=2026-11-20&to=2026-11-22")).text)
		expect(wide.sort()).toEqual([r18to20, r22to24, r21, r10to30].sort())

		// Today is 15 Nov: the CHECKED_OUT loan due 12 Nov holds the item until it is returned (BR-03).
		const thisWeek = ids((await report("?from=2026-11-14&to=2026-11-16")).text)
		expect(thisWeek.sort()).toEqual([r10to30, stillOut].sort())
	})
})

describe("quoting (TEST-129, AC-108)", () => {
	it("a standard CSV reader gets the stored text back, with 21 columns on every row", async () => {
		const b1 = await borrower1()
		const tricky = 'Lab, "scope" test\nsecond line'
		const thai = "ยืมไปทำโครงงาน, ห้อง 1"
		await insertRequest("CPE-0001", b1, "2026-11-20", "2026-11-21", "PENDING", { purpose: tricky })
		await insertRequest("CPE-0002", b1, "2026-11-20", "2026-11-21", "PENDING", { purpose: thai })

		const { text } = await report("?from=2026-11-20&to=2026-11-21")
		expect(rows(text).every((r) => r.length === 21)).toBe(true)
		expect(
			records(text)
				.map((r) => r.purpose)
				.sort()
		).toEqual([tricky, thai].sort())
	})
})

describe("the formula guard (TEST-130, AC-109)", () => {
	it("writes a purpose that starts with = + - @ with a leading single quote, and leaves a normal one alone", async () => {
		const b1 = await borrower1()
		const purposes = ["=1+1", "+cmd", "-2", "@SUM(A1)", "Lab work"]
		for (const [i, purpose] of purposes.entries())
			await insertRequest("CPE-0001", b1, "2026-11-20", "2026-11-21", "PENDING", {
				purpose,
				createdAt: at(`2026-11-0${i + 1}T01:00:00Z`),
			})

		const { text } = await report("?from=2026-11-20&to=2026-11-21")
		expect(records(text).map((r) => r.purpose)).toEqual(["'=1+1", "'+cmd", "'-2", "'@SUM(A1)", "Lab work"])
	})
})

describe("validation (TEST-131, AC-110)", () => {
	it.each([
		["from missing", "?to=2026-11-20", "from", "From is required."],
		["to missing", "?from=2026-11-20", "to", "To is required."],
		["from malformed", "?from=abc&to=2026-11-20", "from", "Enter a valid date."],
		["from repeated", "?from=2026-11-01&from=2026-11-02&to=2026-11-20", "from", "Enter a valid date."],
		["to repeated", "?from=2026-11-01&to=2026-11-20&to=2026-11-21", "to", "Enter a valid date."],
		["to before from", "?from=2026-11-20&to=2026-11-19", "to", "To must be on or after From."],
		["a 367-day range", "?from=2026-11-15&to=2027-11-16", "to", "The range can be at most 366 days."],
	])("%s → 400 naming the field, with a JSON body", async (_, query, field, message) => {
		const { res, text } = await report(query)
		expect(res.status).toBe(400)
		expect(res.headers.get("content-type")).toMatch(/^application\/json/)
		const body = JSON.parse(text)
		expect(body.error.code).toBe("VALIDATION_ERROR")
		expect(body.error.details).toEqual([{ field, message }])
	})

	it("accepts a range of exactly 366 days", async () => {
		const { res } = await report("?from=2026-11-15&to=2027-11-15")
		expect(res.status).toBe(200)
	})
})

describe("access (TEST-132, AC-111)", () => {
	it("a Borrower gets 403 with no row, and no token gets 401, both as JSON", async () => {
		await insertRequest("CPE-0001", await borrower1(), "2026-11-20", "2026-11-21", "PENDING", {
			purpose: "Secret purpose",
		})

		const borrower = await report("?from=2026-11-01&to=2026-11-30", "BORROWER")
		expect(borrower.res.status).toBe(403)
		expect(borrower.res.headers.get("content-type")).toMatch(/^application\/json/)
		expect(JSON.parse(borrower.text).error.code).toBe("FORBIDDEN")
		expect(borrower.text).not.toContain("CPE-0001")
		expect(borrower.text).not.toContain("Secret purpose")

		const anonymous = await report("?from=2026-11-01&to=2026-11-30", null)
		expect(anonymous.res.status).toBe(401)
		expect(anonymous.res.headers.get("content-type")).toMatch(/^application\/json/)
		expect(JSON.parse(anonymous.text).error.code).toBe("UNAUTHENTICATED")
	})
})
