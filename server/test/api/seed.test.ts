import { readFileSync } from "node:fs"

import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { seed } from "../../prisma/seedData"
import { fixtureOptions, prisma, resetDb } from "../helpers/db"

const counts = async () => ({
	categories: await prisma.category.count(),
	items: await prisma.item.count(),
	users: await prisma.user.count(),
	requests: await prisma.borrowRequest.count(),
})

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

describe("seed", () => {
	it("creates the documented data", async () => {
		expect(await counts()).toEqual({ categories: 4, items: 12, users: 3, requests: 0 })
		const special = await prisma.item.findMany({ where: { status: { not: "ACTIVE" } }, orderBy: { assetTag: "asc" } })
		expect(special.map((i) => [i.assetTag, i.status])).toEqual([
			["CPE-0901", "MAINTENANCE"],
			["CPE-0999", "RETIRED"],
		])
	})

	it("is idempotent: a second run changes no row counts", async () => {
		const before = await counts()
		await seed(prisma, fixtureOptions)
		expect(await counts()).toEqual(before)
	})

	it("stores hashed passwords only (NFR-03)", async () => {
		const user = await prisma.user.findUniqueOrThrow({ where: { email: "custodian@example.test" } })
		expect(user.passwordHash).not.toBe(fixtureOptions.adminPassword)
		expect(user.passwordHash.startsWith("$2")).toBe(true)
	})

	it("creates no Borrowers without SEED_DEMO_DATA", async () => {
		await prisma.$executeRaw`TRUNCATE "User" CASCADE`
		await seed(prisma, { ...fixtureOptions, demoUserPassword: undefined })
		expect(await prisma.user.count({ where: { role: "BORROWER" } })).toBe(0)
		expect(await prisma.user.count({ where: { role: "CUSTODIAN" } })).toBe(1)
	})

	it("demo booking is today+7..today+9 and is not duplicated on rerun", async () => {
		const demo = { ...fixtureOptions, demoRequests: true }
		await seed(prisma, demo)
		await seed(prisma, demo)
		const rows = await prisma.borrowRequest.findMany()
		expect(rows).toHaveLength(1)
		expect([rows[0].startDate, rows[0].dueDate].map((d) => d.toISOString().slice(0, 10))).toEqual([
			"2026-11-22",
			"2026-11-24",
		])
	})

	it("database rejects dueDate before startDate (BR-01 last line of defence)", async () => {
		const item = await prisma.item.findFirstOrThrow()
		const borrower = await prisma.user.findFirstOrThrow({ where: { role: "BORROWER" } })
		await expect(
			prisma.borrowRequest.create({
				data: {
					itemId: item.id,
					borrowerId: borrower.id,
					startDate: new Date("2026-11-20"),
					dueDate: new Date("2026-11-19"),
					purpose: "x",
				},
			})
		).rejects.toThrow()
	})
})

// UAT-D01 (AC-128): FR-05 says the detail page shows the description and location, so no item may ship without them.
describe("item location and description (AC-128, UAT-D01)", () => {
	const backfill = () =>
		readFileSync(
			new URL("../../prisma/migrations/20261129000100_backfill_item_details/migration.sql", import.meta.url),
			"utf8"
		)
			.split(";\n")
			.map((statement) => statement.replace(/^\s*--.*$/gm, "").trim())
			.filter(Boolean)
	const runBackfill = async () => {
		for (const statement of backfill()) await prisma.$executeRawUnsafe(statement)
	}
	const details = () =>
		prisma.item.findMany({
			select: { assetTag: true, location: true, description: true },
			orderBy: { assetTag: "asc" },
		})

	it("TEST-149: every seeded item has a non-empty location and description", async () => {
		const items = await details()
		expect(items).toHaveLength(12)
		for (const item of items) {
			expect(item.location?.trim(), `${item.assetTag} location`).toBeTruthy()
			expect(item.description?.trim(), `${item.assetTag} description`).toBeTruthy()
		}
	})

	it("TEST-150: the backfill fills empty items with the seed values, keeps edited items and is safe to run twice", async () => {
		const seeded = await details()
		await prisma.item.updateMany({ data: { location: null, description: null } })
		await prisma.item.update({ where: { assetTag: "CPE-0202" }, data: { location: "Custom shelf" } })

		await runBackfill()
		const after = await details()
		expect(after.filter((i) => i.assetTag !== "CPE-0202")).toEqual(seeded.filter((i) => i.assetTag !== "CPE-0202"))
		expect(after.find((i) => i.assetTag === "CPE-0202")).toEqual({
			assetTag: "CPE-0202",
			location: "Custom shelf",
			description: null,
		})

		await runBackfill()
		expect(await details()).toEqual(after)
	})
})
