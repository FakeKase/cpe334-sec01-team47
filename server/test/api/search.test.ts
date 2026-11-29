import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { loginAs, startTestApp } from "../helpers/app"
import { borrower1, borrower2, insertRequest, itemId, prisma, resetDb } from "../helpers/db"

// F-11. The test clock's today is 15 Nov 2026 (helpers/db.ts).
const app = startTestApp()
const api = () => request(app.url)
const as = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeAll(resetDb)
beforeEach(resetDb)
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

type Who = "BORROWER" | "BORROWER2" | "CUSTODIAN"
const search = async (query: Record<string, string>, who: Who = "BORROWER") =>
	api()
		.get("/api/items")
		.query(query)
		.set(as(await loginAs(app.url, who)))
const tags = (res: request.Response) => res.body.map((i: { assetTag: string }) => i.assetTag)
const free = (freeFrom: string, freeTo: string, extra: Record<string, string> = {}) =>
	search({ freeFrom, freeTo, ...extra })
const categoryId = async (name: string) => (await prisma.category.findUniqueOrThrow({ where: { name } })).id
const fieldsOf = (res: request.Response) => res.body.error.details.map((d: { field: string }) => d.field)

describe("keyword search (TEST-102, AC-84)", () => {
	it.each([
		["uno", ["CPE-0001", "CPE-0002"]],
		["CPE-02", ["CPE-0203", "CPE-0202", "CPE-0201"]],
		["  ESP  ", ["CPE-0003"]],
		["zzz", []],
		["", "ALL"],
		["   ", "ALL"],
		["%", []],
		["_", []],
		["\\", []],
	])("q = %j matches the name or asset tag, ignoring letter case", async (q, expected) => {
		const res = await search({ q })
		const all = tags(await search({}))

		expect(res.status).toBe(200)
		expect(tags(res)).toEqual(expected === "ALL" ? all : expected)
		if (expected === "ALL") expect(all).toHaveLength(11)
	})

	it("%, _ and \\ in q match those characters literally", async () => {
		const category = await categoryId("Audio-visual")
		await prisma.item.create({ data: { assetTag: "CPE-0401", name: "Mixer 50%_\\ gain", categoryId: category } })

		for (const q of ["50%", "%_", "_\\", "%_\\ GAIN"]) expect(tags(await search({ q }))).toEqual(["CPE-0401"])
		expect(tags(await search({ q: "5%" }))).toEqual([])
	})

	it("keeps the F-02 item shape", async () => {
		const res = await search({ q: "uno" })

		for (const item of res.body)
			expect(Object.keys(item).sort()).toEqual(["assetTag", "availableToday", "category", "id", "name", "status"])
	})
})

describe("filters combine (TEST-103, AC-85)", () => {
	it("q, categoryId and a free period must all match", async () => {
		const measurement = await categoryId("Measurement instruments")

		const byText = await search({ q: "oscilloscope", categoryId: measurement })
		expect(tags(byText)).toEqual(["CPE-0201"])

		expect(tags(await search({ q: "uno", categoryId: measurement }))).toEqual([])

		await insertRequest("CPE-0201", await borrower1(), "2026-11-20", "2026-11-22", "APPROVED")
		const booked = await free("2026-11-21", "2026-11-23", { q: "oscilloscope", categoryId: measurement })
		expect(booked.status).toBe(200)
		expect(tags(booked)).toEqual([])

		const open = await free("2026-11-23", "2026-11-25", { q: "CPE-02", categoryId: measurement })
		expect(tags(open)).toEqual(["CPE-0203", "CPE-0202", "CPE-0201"])
	})
})

describe("free period (TEST-104, AC-86)", () => {
	const setup = async () => {
		const b1 = await borrower1()
		await insertRequest("CPE-0201", b1, "2026-11-20", "2026-11-22", "APPROVED") // X
		await insertRequest("CPE-0202", b1, "2026-11-20", "2026-11-22", "PENDING")
		await insertRequest("CPE-0203", b1, "2026-11-20", "2026-11-22", "REJECTED")
		await insertRequest("CPE-0301", b1, "2026-11-20", "2026-11-22", "CANCELLED")
		await insertRequest("CPE-0302", b1, "2026-11-20", "2026-11-22", "RETURNED")
		await insertRequest("CPE-0101", b1, "2026-11-15", "2026-11-22", "CHECKED_OUT")
	}

	it.each([
		["2026-11-22", "2026-11-24", false],
		["2026-11-23", "2026-11-25", true],
		["2026-11-20", "2026-11-21", false],
	])("%s to %s: X is free = %s, non-blocking statuses never remove an item", async (from, to, xFree) => {
		await setup()

		const res = await free(from, to)

		expect(res.status).toBe(200)
		expect(tags(res).includes("CPE-0201")).toBe(xFree)
		for (const tag of ["CPE-0202", "CPE-0203", "CPE-0301", "CPE-0302"]) expect(tags(res)).toContain(tag)
		expect(tags(res).includes("CPE-0101")).toBe(from > "2026-11-22")
	})

	it("agrees with the request rules: a free item can be requested, a booked one gives PERIOD_UNAVAILABLE", async () => {
		await setup()
		const token = await loginAs(app.url, "BORROWER2")

		for (const [from, to] of [
			["2026-11-22", "2026-11-24"],
			["2026-11-23", "2026-11-25"],
			["2026-11-20", "2026-11-21"],
		]) {
			const listed = tags(await free(from, to)) as string[]
			for (const tag of ["CPE-0201", "CPE-0101"]) {
				const res = await api()
					.post("/api/requests")
					.set(as(token))
					.send({ itemId: await itemId(tag), startDate: from, dueDate: to, purpose: "Lab work" })
				if (listed.includes(tag)) expect(res.status).toBe(201)
				else expect([res.status, res.body.error.code]).toEqual([409, "PERIOD_UNAVAILABLE"])
				// Pending requests do not block, so later periods are unaffected; drop it to stay under BR-05.
				if (res.status === 201) await prisma.borrowRequest.delete({ where: { id: res.body.id } })
			}
		}
	})
})

describe("an overdue loan holds its item (TEST-105, AC-87)", () => {
	it("X is not free today while the overdue loan is out, and free once it is returned", async () => {
		const loan = await insertRequest("CPE-0201", await borrower1(), "2026-11-05", "2026-11-10", "CHECKED_OUT")

		expect(tags(await free("2026-11-15", "2026-11-16"))).not.toContain("CPE-0201")
		// The effective end is today, so tomorrow is not blocked yet: F-08 accepts a request for 16-17 Nov too.
		expect(tags(await free("2026-11-16", "2026-11-17"))).toContain("CPE-0201")

		const returned = await api()
			.post(`/api/requests/${loan.id}/return`)
			.set(as(await loginAs(app.url, "CUSTODIAN")))
			.send({ condition: "GOOD" })
		expect(returned.status).toBe(200)

		expect(tags(await free("2026-11-15", "2026-11-16"))).toContain("CPE-0201")
	})
})

describe("maintenance and retired items are never free (TEST-106, AC-88)", () => {
	it("for a Custodian, with and without includeRetired", async () => {
		const plain = await search({ freeFrom: "2026-11-16", freeTo: "2026-11-17" }, "CUSTODIAN")
		const withRetired = await search(
			{ freeFrom: "2026-11-16", freeTo: "2026-11-17", includeRetired: "true" },
			"CUSTODIAN"
		)

		for (const res of [plain, withRetired]) {
			expect(res.status).toBe(200)
			expect(tags(res)).not.toContain("CPE-0901")
			expect(tags(res)).not.toContain("CPE-0999")
			expect(tags(res)).toHaveLength(10)
		}
	})
})

describe("validation (TEST-107, AC-89)", () => {
	it.each([
		[{ freeFrom: "2026-11-16" }, "freeTo", "Choose both dates."],
		[{ freeTo: "2026-11-16" }, "freeFrom", "Choose both dates."],
		[{ freeFrom: "abc", freeTo: "abc" }, "freeFrom", undefined],
		[{ freeFrom: "2026-11-14", freeTo: "2026-11-16" }, "freeFrom", "Start date cannot be in the past."],
		[{ freeFrom: "2026-11-20", freeTo: "2026-11-19" }, "freeTo", "Due date must be on or after the start date."],
		[{ freeFrom: "2026-11-15", freeTo: "2026-11-29" }, "freeTo", "A loan can be at most 14 days."],
		[{ q: "x".repeat(101) }, "q", "Search can be at most 100 characters."],
	])("%j -> 400 VALIDATION_ERROR on %s", async (query, field, message) => {
		const res = await search(query)

		expect(res.status).toBe(400)
		expect(res.body.error.code).toBe("VALIDATION_ERROR")
		expect(fieldsOf(res)).toEqual([field])
		if (message) expect(res.body.error.details[0].message).toBe(message)
	})

	it("a 14-day period and a 100-character q are accepted", async () => {
		expect((await free("2026-11-15", "2026-11-28")).status).toBe(200)
		const long = await search({ q: "x".repeat(100) })
		expect([long.status, long.body]).toEqual([200, []])
	})
})

describe("permissions (TEST-108, AC-90)", () => {
	it("401 without a token; a Borrower and a Custodian get equal bodies for the same filters", async () => {
		await insertRequest("CPE-0201", await borrower2(), "2026-11-20", "2026-11-22", "APPROVED")
		const query = { q: "CPE-0", freeFrom: "2026-11-21", freeTo: "2026-11-23" }

		expect((await api().get("/api/items").query(query)).status).toBe(401)

		const borrower = await search(query, "BORROWER")
		const custodian = await search(query, "CUSTODIAN")
		expect(borrower.status).toBe(200)
		expect(custodian.body).toEqual(borrower.body)
		expect(tags(borrower)).not.toContain("CPE-0201")
	})
})
