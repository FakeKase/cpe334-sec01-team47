import type { PrismaClient } from "@prisma/client"

import { type Clock, today } from "../clock"
import { toCsv } from "../domain/csv"
import { effectiveEnd, isOverdue } from "../domain/overdue"
import { periodsOverlap } from "../domain/overlap"
import { reportRangeErrors } from "../domain/reportRange"
import { AppError } from "../errors"
import { requestResourceSelect, ymd } from "./requestResource"

/** F-14 §2, in this order. */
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

const iso = (d: Date | null) => d?.toISOString() ?? null

export function reportService({ prisma, clock, timeZone }: { prisma: PrismaClient; clock: Clock; timeZone: string }) {
	return {
		/** FR-21: every request whose loan period overlaps [from, to], as the CSV file of F-14 §2. Read-only. */
		async requestsCsv(from?: string, to?: string) {
			const errors = reportRangeErrors(from, to)
			if (errors.length) throw new AppError("VALIDATION_ERROR", 400, "The request is invalid.", errors)
			const [start, end] = [from!, to!]
			const t = today(clock, timeZone)

			// The where clause only narrows the rows: a CHECKED_OUT loan past its due date runs to today (BR-03), so
			// periodsOverlap with effectiveEnd decides, as in F-11.
			const found = await prisma.borrowRequest.findMany({
				where: {
					startDate: { lte: new Date(end) },
					OR: [{ status: "CHECKED_OUT" }, { dueDate: { gte: new Date(start) } }],
				},
				select: {
					...requestResourceSelect,
					item: { select: { assetTag: true, name: true, category: { select: { name: true } } } },
				},
				orderBy: [{ startDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
			})

			const rows = found
				.filter((r) => periodsOverlap(start, end, ymd(r.startDate), effectiveEnd(r.status, ymd(r.dueDate), t)))
				.map((r) => [
					r.id,
					r.item.assetTag,
					r.item.name,
					r.item.category.name,
					r.borrower.displayName,
					r.status,
					ymd(r.startDate),
					ymd(r.dueDate),
					r.purpose,
					iso(r.createdAt),
					r.decidedBy?.displayName ?? null,
					iso(r.decidedAt),
					r.rejectionReason,
					iso(r.cancelledAt),
					r.checkedOutBy?.displayName ?? null,
					iso(r.checkedOutAt),
					r.returnedTo?.displayName ?? null,
					iso(r.returnedAt),
					r.returnCondition,
					r.returnNote,
					String(isOverdue(r.status, ymd(r.dueDate), t)),
				])
			return { filename: `loans_${start}_${end}.csv`, csv: toCsv([HEADER, ...rows]) }
		},
	}
}

export type ReportService = ReturnType<typeof reportService>
