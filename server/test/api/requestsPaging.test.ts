import request from "supertest"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { loginAs, startTestApp } from "../helpers/app"
import { borrower1, borrower2, itemId, prisma, resetDb } from "../helpers/db"

// F-04 v0.3 (SR-03, AC-114): the unfiltered GET /api/requests is paged. TEST-153 (AC-131), TEST-154 (AC-132).
const app = startTestApp()
const api = () => request(app.url)
const as = (token: string) => ({ Authorization: `Bearer ${token}` })

beforeEach(resetDb)
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

const minute = (i: number) => new Date(Date.UTC(2026, 10, 1, 0, i))
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

type Row = {
	id: string
	createdAt: Date
	borrowerId: string
	status: "PENDING" | "CHECKED_OUT" | "RETURNED"
	overdue: boolean
}

/** Inserts the rows directly. Ids are fixed so a tie on `createdAt` is ordered by id. */
async function insertMany(rows: Pick<Row, "createdAt" | "borrowerId" | "status" | "overdue">[]) {
	const item = await itemId("CPE-0201")
	await prisma.borrowRequest.createMany({
		data: rows.map((r, i) => ({
			id: uuid(i + 1),
			itemId: item,
			borrowerId: r.borrowerId,
			startDate: new Date(r.overdue ? "2026-11-05" : "2026-11-20"),
			dueDate: new Date(r.overdue ? "2026-11-10" : "2026-11-22"),
			purpose: "fixture",
			status: r.status,
			createdAt: r.createdAt,
		})),
	})
}

/** Every page of a list, following the cursor header. Returns the ids per page. */
async function pages(token: string, query = "") {
	const out: string[][] = []
	let before: string | undefined
	do {
		const params = [query, before && `before=${before}`].filter(Boolean).join("&")
		const res = await api()
			.get(`/api/requests${params && `?${params}`}`)
			.set(as(token))
		expect(res.status).toBe(200)
		out.push((res.body as { id: string }[]).map((r) => r.id))
		before = res.headers["x-next-cursor"]
		expect(out.length).toBeLessThan(10)
	} while (before)
	return out
}

describe("the unfiltered list is paged (TEST-153, AC-131)", () => {
	async function fixture() {
		const [b1, b2] = [await borrower1(), await borrower2()]
		// 150 requests: 120 of Borrower 1 and 30 of Borrower 2. Rows 10 and 11 share a createdAt.
		await insertMany(
			Array.from({ length: 150 }, (_, i) => ({
				createdAt: minute(i === 11 ? 10 : i),
				borrowerId: i % 5 === 4 ? b2 : b1,
				status: "RETURNED" as const,
				overdue: false,
			}))
		)
		return { b1, b2 }
	}
	const newestFirst = async (where = {}) =>
		(await prisma.borrowRequest.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }] })).map((r) => r.id)

	it("the Custodian gets 100 and a cursor, then 50 and none, every request once in order", async () => {
		await fixture()
		const token = await loginAs(app.url, "CUSTODIAN")

		const first = await api().get("/api/requests").set(as(token))
		expect(first.status).toBe(200)
		expect(first.body).toHaveLength(100)
		expect(first.headers["x-next-cursor"]).toBeTruthy()

		const got = await pages(token)
		expect(got.map((p) => p.length)).toEqual([100, 50])
		expect(got.flat()).toEqual(await newestFirst())
	})

	it("limit sets the page size", async () => {
		await fixture()
		const token = await loginAs(app.url, "CUSTODIAN")
		const got = await pages(token, "limit=40")
		expect(got.map((p) => p.length)).toEqual([40, 40, 40, 30])
		expect(got.flat()).toEqual(await newestFirst())
	})

	it("a page of exactly the limit has no cursor", async () => {
		await fixture()
		const token = await loginAs(app.url, "CUSTODIAN")
		const res = await api().get("/api/requests?limit=500").set(as(token))
		expect(res.body).toHaveLength(150)
		expect(res.headers["x-next-cursor"]).toBeUndefined()
	})

	it("rows that differ by microseconds are neither skipped nor repeated", async () => {
		const [b1, item] = [await borrower1(), await itemId("CPE-0201")]
		const at = ["000900", "000500", "000100"]
		for (const [i, us] of at.entries())
			await prisma.$executeRaw`INSERT INTO "BorrowRequest" (id, "itemId", "borrowerId", "startDate", "dueDate", purpose, status, "createdAt", "updatedAt")
				VALUES (${uuid(i + 1)}::uuid, ${item}::uuid, ${b1}::uuid, '2026-11-20', '2026-11-22', 'fixture', 'PENDING', ${`2026-11-01 00:00:00.${us}+00`}::timestamptz, now())`
		const token = await loginAs(app.url, "CUSTODIAN")
		expect((await pages(token, "limit=1")).flat()).toEqual([uuid(1), uuid(2), uuid(3)])
	})

	it("a cursor of another Borrower's request is refused", async () => {
		const { b1 } = await fixture()
		const custodian = await loginAs(app.url, "CUSTODIAN")
		const cursor = (await api().get("/api/requests?limit=1").set(as(custodian))).headers["x-next-cursor"]
		const theirs = await prisma.borrowRequest.findFirstOrThrow({ where: { borrowerId: { not: b1 } } })
		const token = await loginAs(app.url, "BORROWER")
		const res = await api()
			.get(`/api/requests?before=${Buffer.from(theirs.id).toString("base64url")}`)
			.set(as(token))
		expect(cursor).toBeTruthy()
		expect(res.status).toBe(400)
		expect(res.body.error.details[0].field).toBe("before")
	})

	it("a Borrower is paged over their own requests only", async () => {
		const { b1 } = await fixture()
		const token = await loginAs(app.url, "BORROWER")
		const got = await pages(token)
		expect(got.map((p) => p.length)).toEqual([100, 20])
		expect(got.flat()).toEqual(await newestFirst({ borrowerId: b1 }))
	})
})

describe("filtered lists and bad paging parameters (TEST-154, AC-132)", () => {
	async function fixture() {
		const b1 = await borrower1()
		await insertMany([
			...Array.from({ length: 110 }, (_, i) => ({
				createdAt: minute(i),
				borrowerId: b1,
				status: "PENDING" as const,
				overdue: false,
			})),
			...Array.from({ length: 110 }, (_, i) => ({
				createdAt: minute(200 + i),
				borrowerId: b1,
				status: "CHECKED_OUT" as const,
				overdue: true,
			})),
		])
	}

	it("?status=PENDING and ?overdue=true return every match and no cursor", async () => {
		await fixture()
		const token = await loginAs(app.url, "CUSTODIAN")
		for (const query of ["status=PENDING", "overdue=true"]) {
			const res = await api().get(`/api/requests?${query}`).set(as(token))
			expect(res.status).toBe(200)
			expect(res.body).toHaveLength(110)
			expect(res.headers["x-next-cursor"]).toBeUndefined()
		}
	})

	it("400 VALIDATION_ERROR for a bad limit or cursor, or paging a filtered list", async () => {
		await fixture()
		const token = await loginAs(app.url, "CUSTODIAN")
		const cursor = (await api().get("/api/requests").set(as(token))).headers["x-next-cursor"]
		expect(cursor).toBeTruthy()
		const cases: [query: string, field: string][] = [
			["limit=0", "limit"],
			["limit=501", "limit"],
			["limit=abc", "limit"],
			["limit=1.5", "limit"],
			["before=garbage", "before"],
			["status=PENDING&limit=10", "limit"],
			[`overdue=true&before=${cursor}`, "before"],
		]
		for (const [query, field] of cases) {
			const res = await api().get(`/api/requests?${query}`).set(as(token))
			expect(res.status, query).toBe(400)
			expect(res.body.error.code, query).toBe("VALIDATION_ERROR")
			expect(
				res.body.error.details.map((d: { field: string }) => d.field),
				query
			).toContain(field)
		}
	})
})
