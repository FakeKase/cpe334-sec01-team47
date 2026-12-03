/** Fills a `*_perf` database with the data of SR-03 §2.1. It empties the database first. */
import { PrismaClient, type RequestStatus } from "@prisma/client"

import { seed } from "../prisma/seedData"
import { systemClock, today } from "../src/clock"
import { hashPassword } from "../src/security"
import { assertPerfDatabase, buildPerfData } from "./perfLib"

/** Synthetic: this account only ever exists in a local `*_perf` database. */
export const PERF_CUSTODIAN = { email: "custodian@example.test", password: "perf-only-password" }

export async function seedPerf(url: string, timeZone: string) {
	assertPerfDatabase(url)
	const prisma = new PrismaClient({ datasourceUrl: url })
	try {
		const day = today(systemClock, timeZone)
		await prisma.$executeRaw`TRUNCATE "BorrowRequest", "Session", "Item", "Category", "User" RESTART IDENTITY CASCADE`
		// The real seed gives the categories and the Custodian.
		await seed(prisma, { adminPassword: PERF_CUSTODIAN.password, demoRequests: false, bcryptCost: 12, today: day })
		await prisma.item.deleteMany()
		const categories = await prisma.category.findMany({ orderBy: { name: "asc" } })
		const custodian = await prisma.user.findUniqueOrThrow({ where: { email: PERF_CUSTODIAN.email } })
		const data = buildPerfData(day, categories.length)

		const passwordHash = await hashPassword(PERF_CUSTODIAN.password, 4)
		const borrowers = await prisma.user.createManyAndReturn({
			data: Array.from({ length: data.borrowers }, (_, i) => ({
				email: `perf${i + 1}@example.test`,
				displayName: `Perf Borrower ${i + 1}`,
				passwordHash,
				role: "BORROWER" as const,
			})),
		})
		const items = await prisma.item.createManyAndReturn({
			data: data.items.map(({ category, ...item }) => ({
				...item,
				categoryId: categories[category].id,
				location: "Equipment room",
				description: "Performance data.",
			})),
		})
		const idOf = new Map(items.map((i) => [i.assetTag, i.id]))
		const decided: RequestStatus[] = ["APPROVED", "REJECTED", "CHECKED_OUT", "RETURNED"]
		await prisma.borrowRequest.createMany({
			data: data.requests.map((r) => {
				const at = new Date(`${r.startDate}T03:00:00Z`)
				const out = r.status === "CHECKED_OUT" || r.status === "RETURNED"
				const back = r.status === "RETURNED"
				return {
					itemId: idOf.get(data.items[r.item].assetTag)!,
					borrowerId: borrowers[r.borrower].id,
					startDate: new Date(r.startDate),
					dueDate: new Date(r.dueDate),
					purpose: "Performance data",
					status: r.status,
					createdAt: at,
					...(decided.includes(r.status) && { decidedById: custodian.id, decidedAt: at }),
					...(r.status === "REJECTED" && { rejectionReason: "Performance data" }),
					...(r.status === "CANCELLED" && { cancelledAt: at }),
					...(out && { checkedOutById: custodian.id, checkedOutAt: at }),
					...(back && { returnedToId: custodian.id, returnedAt: at, returnCondition: "GOOD" as const }),
				}
			}),
		})
		return { today: day, busiestItemId: idOf.get(data.items[0].assetTag)! }
	} finally {
		await prisma.$disconnect()
	}
}

if (import.meta.main) {
	await seedPerf(process.env.DATABASE_URL ?? "", process.env.APP_TIMEZONE ?? "Asia/Bangkok")
	console.log("Performance data ready")
}
