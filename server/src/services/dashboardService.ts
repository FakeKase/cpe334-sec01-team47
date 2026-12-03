import type { PrismaClient } from "@prisma/client"

import { type Clock, today } from "../clock"
import { overdueWhere } from "../domain/overdue"

/** F-13 (FR-20): the Custodian's five counts, derived on every read. One repeatable-read transaction, so the counts
 * describe a single moment. */
export function dashboardService({
	prisma,
	clock,
	timeZone,
}: {
	prisma: PrismaClient
	clock: Clock
	timeZone: string
}) {
	return {
		async counts() {
			const date = today(clock, timeZone)
			const day = new Date(date)
			const [pendingRequests, checkoutsDueToday, loansDueToday, overdueLoans, itemsInMaintenance] =
				await prisma.$transaction(
					[
						prisma.borrowRequest.count({ where: { status: "PENDING" } }),
						prisma.borrowRequest.count({ where: { status: "APPROVED", startDate: day } }),
						prisma.borrowRequest.count({ where: { status: "CHECKED_OUT", dueDate: day } }),
						prisma.borrowRequest.count({ where: overdueWhere(date) }),
						prisma.item.count({ where: { status: "MAINTENANCE" } }),
					],
					{ isolationLevel: "RepeatableRead" }
				)
			return { date, pendingRequests, checkoutsDueToday, loansDueToday, overdueLoans, itemsInMaintenance }
		},
	}
}

export type DashboardService = ReturnType<typeof dashboardService>
