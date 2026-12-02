import { Elysia } from "elysia"
import { z } from "zod"

import { requireAuth, requireRole } from "../middleware/auth"
import type { AuthService } from "../services/authService"
import type { ReportService } from "../services/reportService"

export const reportRoutes = (auth: AuthService, reports: ReportService) =>
	new Elysia().use(requireAuth(auth)).get(
		"/reports/requests.csv",
		async ({ query, set }) => {
			const { filename, csv } = await reports.requestsCsv(query.from || undefined, query.to || undefined)
			set.headers["content-type"] = "text/csv; charset=utf-8"
			set.headers["content-disposition"] = `attachment; filename="${filename}"`
			return csv
		},
		{
			// F-14: from and to are checked by reportRangeErrors so the messages follow the contract.
			query: z.object({ from: z.string().optional(), to: z.string().optional() }),
			transform: requireRole("CUSTODIAN"),
		}
	)
