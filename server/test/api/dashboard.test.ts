import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { loginAs, startTestApp } from "../helpers/app"
import { borrower1, borrower2, insertRequest, prisma, resetDb } from "../helpers/db"

const app = startTestApp()
const api = () => request(app.url)
const as = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeAll(resetDb)
beforeEach(resetDb)
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

const dashboard = async (who: "BORROWER" | "CUSTODIAN" = "CUSTODIAN", query = "") =>
	api()
		.get(`/api/dashboard${query}`)
		.set(as(await loginAs(app.url, who)))

const zero = {
	date: "2026-11-15",
	pendingRequests: 0,
	checkoutsDueToday: 0,
	loansDueToday: 0,
	overdueLoans: 0,
	itemsInMaintenance: 1, // the seeded CPE-0901
}

describe("GET /api/dashboard counts (TEST-117, AC-98)", () => {
	it("counts pending, checkouts due today, loans due today, overdue loans and items in maintenance", async () => {
		const [b1, b2] = [await borrower1(), await borrower2()]
		await insertRequest("CPE-0001", b1, "2026-11-20", "2026-11-22", "PENDING")
		await insertRequest("CPE-0002", b1, "2026-11-20", "2026-11-22", "PENDING")
		await insertRequest("CPE-0003", b2, "2026-11-21", "2026-11-23", "PENDING")
		await insertRequest("CPE-0101", b2, "2026-11-15", "2026-11-17", "APPROVED")
		await insertRequest("CPE-0201", b1, "2026-11-13", "2026-11-15", "CHECKED_OUT")
		await insertRequest("CPE-0202", b2, "2026-11-14", "2026-11-15", "CHECKED_OUT")
		await insertRequest("CPE-0203", b1, "2026-11-10", "2026-11-14", "CHECKED_OUT")

		const res = await dashboard()
		expect(res.status).toBe(200)
		expect(res.body).toEqual({
			date: "2026-11-15",
			pendingRequests: 3,
			checkoutsDueToday: 1,
			loansDueToday: 2,
			overdueLoans: 1,
			itemsInMaintenance: 1,
		})
	})
})

describe("day boundaries (TEST-118, AC-99)", () => {
	it("counts only today's start as a checkout due today, and a loan due yesterday as overdue, not due today", async () => {
		const b1 = await borrower1()
		await insertRequest("CPE-0001", b1, "2026-11-16", "2026-11-18", "APPROVED")
		await insertRequest("CPE-0002", b1, "2026-11-14", "2026-11-16", "APPROVED")
		await insertRequest("CPE-0201", b1, "2026-11-13", "2026-11-15", "CHECKED_OUT")
		await insertRequest("CPE-0202", b1, "2026-11-12", "2026-11-14", "CHECKED_OUT")
		// The seed has CPE-0999 RETIRED and the rest ACTIVE: neither is in maintenance.

		const res = await dashboard()
		expect(res.body).toMatchObject({ checkoutsDueToday: 0, loansDueToday: 1, overdueLoans: 1, itemsInMaintenance: 1 })
	})
})

describe("fresh seed (TEST-119, AC-100)", () => {
	it("is all zero except the seeded maintenance item, and ignores query parameters", async () => {
		expect((await dashboard()).body).toEqual(zero)
		const withQuery = await dashboard("CUSTODIAN", "?date=2026-11-01&status=PENDING")
		expect(withQuery.status).toBe(200)
		expect(withQuery.body).toEqual(zero)
	})
})

describe("the counts equal the lists they link to (TEST-120, AC-101)", () => {
	it("matches GET /api/requests and GET /api/items on a mixed fixture", async () => {
		const [b1, b2] = [await borrower1(), await borrower2()]
		await insertRequest("CPE-0001", b1, "2026-11-20", "2026-11-22", "PENDING")
		await insertRequest("CPE-0002", b2, "2026-11-16", "2026-11-17", "PENDING")
		await insertRequest("CPE-0003", b1, "2026-11-15", "2026-11-16", "APPROVED")
		await insertRequest("CPE-0101", b2, "2026-11-01", "2026-11-03", "REJECTED", { rejectionReason: "Exam week" })
		await insertRequest("CPE-0102", b1, "2026-11-14", "2026-11-15", "CHECKED_OUT")
		await insertRequest("CPE-0201", b2, "2026-11-08", "2026-11-12", "CHECKED_OUT")
		await insertRequest("CPE-0202", b1, "2026-11-09", "2026-11-13", "CHECKED_OUT")
		await insertRequest("CPE-0203", b2, "2026-11-01", "2026-11-05", "RETURNED")
		await prisma.item.update({ where: { assetTag: "CPE-0301" }, data: { status: "MAINTENANCE" } })

		const t = await loginAs(app.url, "CUSTODIAN")
		const get = async (path: string) => (await api().get(path).set(as(t))).body
		const counts = await get("/api/dashboard")
		const checkedOut: { dueDate: string }[] = await get("/api/requests?status=CHECKED_OUT")
		const items: { status: string }[] = await get("/api/items?includeRetired=true")

		expect(counts.pendingRequests).toBe((await get("/api/requests?status=PENDING")).length)
		expect(counts.overdueLoans).toBe((await get("/api/requests?overdue=true")).length)
		expect(counts.loansDueToday).toBe(checkedOut.filter((r) => r.dueDate === "2026-11-15").length)
		expect(counts.itemsInMaintenance).toBe(items.filter((i) => i.status === "MAINTENANCE").length)
		expect(counts).toMatchObject({ pendingRequests: 2, overdueLoans: 2, loansDueToday: 1, itemsInMaintenance: 2 })
	})
})

describe("roles (TEST-121, AC-102)", () => {
	it("gives a Borrower 403 and no token 401, and neither body carries a count", async () => {
		await insertRequest("CPE-0001", await borrower1(), "2026-11-20", "2026-11-22", "PENDING")

		const asBorrower = await dashboard("BORROWER")
		expect(asBorrower.status).toBe(403)
		expect(asBorrower.body.error.code).toBe("FORBIDDEN")
		expect(asBorrower.body).not.toHaveProperty("pendingRequests")

		const anon = await api().get("/api/dashboard")
		expect(anon.status).toBe(401)
		expect(anon.body.error.code).toBe("UNAUTHENTICATED")
		expect(anon.body).not.toHaveProperty("pendingRequests")
	})
})
