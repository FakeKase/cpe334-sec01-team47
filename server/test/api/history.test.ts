import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { loginAs, startTestApp } from "../helpers/app"
import { borrower1, borrower2, insertRequest, itemId, prisma, resetDb, userId } from "../helpers/db"

const app = startTestApp()
const api = () => request(app.url)
const as = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeAll(resetDb)
beforeEach(resetDb)
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

type Who = "BORROWER" | "CUSTODIAN"
const history = async (who: Who, id: string) =>
	api()
		.get(`/api/items/${id}/history`)
		.set(as(await loginAs(app.url, who)))
const custodian = () => userId("custodian@example.test")
const requestIds = (body: { requestId: string }[]) => body.map((l) => l.requestId)

/** A handed-over loan: checked out by the Custodian at `checkedOutAt`, and returned when `returned` is given. */
async function loan(
	assetTag: string,
	borrowerId: string,
	startDate: string,
	dueDate: string,
	checkedOutAt: string,
	returned?: { at: string; condition: "GOOD" | "DAMAGED"; note?: string },
	id?: string
) {
	const c = await custodian()
	return insertRequest(assetTag, borrowerId, startDate, dueDate, returned ? "RETURNED" : "CHECKED_OUT", {
		...(id && { id }),
		decidedById: c,
		decidedAt: new Date(checkedOutAt),
		checkedOutById: c,
		checkedOutAt: new Date(checkedOutAt),
		...(returned && {
			returnedToId: c,
			returnedAt: new Date(returned.at),
			returnCondition: returned.condition,
			returnNote: returned.note ?? null,
		}),
	})
}

describe("GET /api/items/:id/history content and order (TEST-111, AC-92)", () => {
	it("lists only the CHECKED_OUT and RETURNED requests of the item, newest checkout first", async () => {
		const b1 = await borrower1()
		const returned = await loan("CPE-0202", b1, "2026-11-01", "2026-11-03", "2026-11-01T03:00:00Z", {
			at: "2026-11-03T08:00:00Z",
			condition: "GOOD",
		})
		const out = await loan("CPE-0202", b1, "2026-11-09", "2026-11-16", "2026-11-09T03:00:00Z")
		for (const status of ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const)
			await insertRequest("CPE-0202", await borrower2(), "2026-11-20", "2026-11-21", status)
		await loan("CPE-0203", b1, "2026-11-10", "2026-11-12", "2026-11-10T03:00:00Z", {
			at: "2026-11-12T03:00:00Z",
			condition: "GOOD",
		})

		const res = await history("CUSTODIAN", await itemId("CPE-0202"))
		expect(res.status).toBe(200)
		expect(requestIds(res.body)).toEqual([out.id, returned.id])
	})

	it("orders loans with the same checkedOutAt by id ascending", async () => {
		const b1 = await borrower1()
		const at = "2026-11-05T03:00:00Z"
		const done = { at: "2026-11-06T03:00:00Z", condition: "GOOD" as const }
		const high = "ffffffff-0000-4000-8000-000000000000"
		const low = "00000000-0000-4000-8000-000000000000"
		await loan("CPE-0202", b1, "2026-11-05", "2026-11-06", at, done, high)
		await loan("CPE-0202", b1, "2026-11-05", "2026-11-06", at, done, low)

		const res = await history("CUSTODIAN", await itemId("CPE-0202"))
		expect(requestIds(res.body)).toEqual([low, high])
	})
})

describe("GET /api/items/:id/history fields and overdue (TEST-112, AC-93)", () => {
	it("returns each loan's people, times, condition and note as stored, and overdue only for a late loan", async () => {
		const [b1, b2, c] = [await borrower1(), await borrower2(), await custodian()]
		const damaged = await loan("CPE-0202", b1, "2026-11-01", "2026-11-02", "2026-11-01T03:30:00Z", {
			at: "2026-11-02T08:00:00Z",
			condition: "DAMAGED",
			note: "Cracked screen",
		})
		const good = await loan("CPE-0202", b2, "2026-11-04", "2026-11-05", "2026-11-04T03:30:00Z", {
			at: "2026-11-05T08:00:00Z",
			condition: "GOOD",
		})
		const late = await loan("CPE-0202", b1, "2026-11-08", "2026-11-10", "2026-11-08T03:30:00Z")

		const res = await history("CUSTODIAN", await itemId("CPE-0202"))
		expect(res.status).toBe(200)
		const person = (id: string, displayName: string) => ({ id, displayName })
		const custodianRef = person(c, "Custodian")
		const name = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).displayName
		const [n1, n2] = [await name(b1), await name(b2)]

		expect(res.body).toEqual([
			{
				requestId: late.id,
				status: "CHECKED_OUT",
				overdue: true,
				borrower: person(b1, n1),
				startDate: "2026-11-08",
				dueDate: "2026-11-10",
				purpose: "fixture",
				checkedOutBy: custodianRef,
				checkedOutAt: "2026-11-08T03:30:00.000Z",
				returnedTo: null,
				returnedAt: null,
				returnCondition: null,
				returnNote: null,
			},
			{
				requestId: good.id,
				status: "RETURNED",
				overdue: false,
				borrower: person(b2, n2),
				startDate: "2026-11-04",
				dueDate: "2026-11-05",
				purpose: "fixture",
				checkedOutBy: custodianRef,
				checkedOutAt: "2026-11-04T03:30:00.000Z",
				returnedTo: custodianRef,
				returnedAt: "2026-11-05T08:00:00.000Z",
				returnCondition: "GOOD",
				returnNote: null,
			},
			{
				requestId: damaged.id,
				status: "RETURNED",
				overdue: false,
				borrower: person(b1, n1),
				startDate: "2026-11-01",
				dueDate: "2026-11-02",
				purpose: "fixture",
				checkedOutBy: custodianRef,
				checkedOutAt: "2026-11-01T03:30:00.000Z",
				returnedTo: custodianRef,
				returnedAt: "2026-11-02T08:00:00.000Z",
				returnCondition: "DAMAGED",
				returnNote: "Cracked screen",
			},
		])
	})
})

describe("GET /api/items/:id/history empty, retired and unknown items (TEST-113, AC-94)", () => {
	it("returns [] for an item never lent, the loans of a RETIRED item, and 404 for an unknown or malformed id", async () => {
		const empty = await history("CUSTODIAN", await itemId("CPE-0202"))
		expect(empty.status).toBe(200)
		expect(empty.body).toEqual([])

		const old = await loan("CPE-0999", await borrower1(), "2026-10-01", "2026-10-03", "2026-10-01T03:00:00Z", {
			at: "2026-10-03T03:00:00Z",
			condition: "GOOD",
		})
		const retired = await history("CUSTODIAN", await itemId("CPE-0999"))
		expect(retired.status).toBe(200)
		expect(requestIds(retired.body)).toEqual([old.id])

		for (const id of ["4b1e2c8a-0000-4000-8000-000000000000", "abc"]) {
			const res = await history("CUSTODIAN", id)
			expect(res.status).toBe(404)
			expect(res.body.error.code).toBe("NOT_FOUND")
		}
	})
})

describe("GET /api/items/:id/history permissions (TEST-114, AC-95)", () => {
	it("is 403 with no loan data for a Borrower, even for a malformed id, and 401 without a token", async () => {
		const id = await itemId("CPE-0202")
		await loan("CPE-0202", await borrower1(), "2026-11-09", "2026-11-16", "2026-11-09T03:00:00Z")

		for (const target of [id, "abc"]) {
			const res = await history("BORROWER", target)
			expect(res.status).toBe(403)
			expect(res.body).toEqual({ error: expect.objectContaining({ code: "FORBIDDEN" }) })
		}

		const anon = await api().get(`/api/items/${id}/history`)
		expect(anon.status).toBe(401)
		expect(anon.body.error.code).toBe("UNAUTHENTICATED")
	})
})
