import type { PrismaClient, Role } from "@prisma/client"

import { type Clock, today } from "../clock"
import { type ItemSearch, type ItemSearchInput, parseItemSearch } from "../domain/itemSearch"
import { effectiveEnd, isOverdue } from "../domain/overdue"
import { periodsOverlap } from "../domain/overlap"
import { AppError, notFound } from "../errors"
import { isUuid } from "../uuid"

const OCCUPYING = ["APPROVED", "CHECKED_OUT"] as const
const ymd = (d: Date) => d.toISOString().slice(0, 10)
/** Prisma's `contains` becomes ILIKE '%…%' without escaping, so %, _ and \ must be matched literally (F-11 §2). */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

export function catalogService({ prisma, clock, timeZone }: { prisma: PrismaClient; clock: Clock; timeZone: string }) {
	// @db.Date columns come back as UTC midnight, so compare against UTC midnight of today.
	const todayDate = () => new Date(today(clock, timeZone))
	// A CHECKED_OUT loan holds the item until it is returned, even past its due date (BR-03, F-08).
	const stillBooked = () => ({
		status: { in: [...OCCUPYING] },
		OR: [{ status: "CHECKED_OUT" as const }, { dueDate: { gte: todayDate() } }],
	})
	const bookedToday = () => ({
		where: { ...stillBooked(), startDate: { lte: todayDate() } },
		select: { id: true },
		take: 1,
	})

	return {
		listCategories: () => prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),

		/**
		 * `includeRetired` is only passed for Custodians (F-09 §1). F-11: `input` adds the keyword and free-period
		 * filters. Two queries whatever the number of items: the items, then the bookings in the period (NFR-11).
		 */
		async listItems(categoryId?: string, includeRetired = false, input: ItemSearchInput = {}) {
			const t = today(clock, timeZone)
			const parsed = parseItemSearch(input, t)
			if (parsed.errors.length) throw new AppError("VALIDATION_ERROR", 400, "The request is invalid.", parsed.errors)
			const { q, period } = (parsed as { search: ItemSearch }).search

			const items = await prisma.item.findMany({
				where: {
					// A free period only lists items that can be requested (BR-02).
					...(period ? { status: "ACTIVE" as const } : !includeRetired && { status: { not: "RETIRED" as const } }),
					...(categoryId && { categoryId }),
					...(q && {
						OR: [
							{ name: { contains: escapeLike(q), mode: "insensitive" as const } },
							{ assetTag: { contains: escapeLike(q), mode: "insensitive" as const } },
						],
					}),
				},
				orderBy: [{ name: "asc" }, { assetTag: "asc" }],
				select: {
					id: true,
					assetTag: true,
					name: true,
					status: true,
					category: { select: { id: true, name: true } },
					requests: bookedToday(),
				},
			})
			const listed = items.map(({ requests, ...item }) => ({
				...item,
				availableToday: item.status === "ACTIVE" && requests.length === 0,
			}))
			if (!period || listed.length === 0) return listed

			// Same rule as request creation (BR-03): an APPROVED or CHECKED_OUT booking that overlaps the period, with an
			// overdue loan running to today (F-08). The where clause only narrows the rows; periodsOverlap decides.
			const bookings = await prisma.borrowRequest.findMany({
				where: {
					itemId: { in: listed.map((i) => i.id) },
					status: { in: [...OCCUPYING] },
					startDate: { lte: new Date(period.to) },
					OR: [{ status: "CHECKED_OUT" as const }, { dueDate: { gte: new Date(period.from) } }],
				},
				select: { itemId: true, status: true, startDate: true, dueDate: true },
			})
			const booked = new Set(
				bookings
					.filter((b) =>
						periodsOverlap(period.from, period.to, ymd(b.startDate), effectiveEnd(b.status, ymd(b.dueDate), t))
					)
					.map((b) => b.itemId)
			)
			return listed.filter((i) => !booked.has(i.id))
		},

		async getItem(id: string, role: Role) {
			const item = isUuid(id)
				? await prisma.item.findUnique({
						where: { id },
						select: {
							id: true,
							assetTag: true,
							name: true,
							description: true,
							location: true,
							status: true,
							category: { select: { id: true, name: true } },
							requests: {
								where: stillBooked(),
								orderBy: { startDate: "asc" },
								select: {
									startDate: true,
									dueDate: true,
									status: true,
									borrower: { select: { displayName: true } },
								},
							},
						},
					})
				: null
			// A Custodian can open a retired item to manage it (F-02 v0.2); for a Borrower it does not exist.
			if (!item || (item.status === "RETIRED" && role !== "CUSTODIAN")) throw notFound()

			const { requests, ...rest } = item
			const t = today(clock, timeZone)
			const bookedOnDay = (r: (typeof requests)[number]) =>
				ymd(r.startDate) <= t && effectiveEnd(r.status, ymd(r.dueDate), t) >= t
			return {
				...rest,
				availableToday: item.status === "ACTIVE" && !requests.some(bookedOnDay),
				committedPeriods: requests.map((r) => ({
					startDate: ymd(r.startDate),
					dueDate: ymd(r.dueDate),
					status: r.status,
					overdue: isOverdue(r.status, ymd(r.dueDate), t),
					...(role === "CUSTODIAN" && { borrower: { displayName: r.borrower.displayName } }),
				})),
			}
		},

		/** F-12: the item's loans (handed over at least once), newest checkout first. A retired item keeps its history. */
		async getHistory(id: string) {
			const item = isUuid(id) ? await prisma.item.findUnique({ where: { id }, select: { id: true } }) : null
			if (!item) throw notFound()

			const person = { select: { id: true, displayName: true } }
			const loans = await prisma.borrowRequest.findMany({
				where: { itemId: id, status: { in: ["CHECKED_OUT", "RETURNED"] } },
				orderBy: [{ checkedOutAt: "desc" }, { id: "asc" }],
				select: {
					id: true,
					status: true,
					borrower: person,
					startDate: true,
					dueDate: true,
					purpose: true,
					checkedOutBy: person,
					checkedOutAt: true,
					returnedTo: person,
					returnedAt: true,
					returnCondition: true,
					returnNote: true,
				},
			})
			const t = today(clock, timeZone)
			return loans.map(({ id: requestId, status, borrower, startDate, dueDate, ...rest }) => ({
				requestId,
				status,
				overdue: isOverdue(status, ymd(dueDate), t),
				borrower,
				startDate: ymd(startDate),
				dueDate: ymd(dueDate),
				...rest,
			}))
		},
	}
}

export type CatalogService = ReturnType<typeof catalogService>
