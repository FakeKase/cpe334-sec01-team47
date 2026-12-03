import { Elysia } from "elysia"

import { requireAuth, requireRole } from "../middleware/auth"
import type { AuthService } from "../services/authService"
import type { DashboardService } from "../services/dashboardService"

// F-13 §2: Custodian only, and any query parameter is ignored.
export const dashboardRoutes = (auth: AuthService, dashboard: DashboardService) =>
	new Elysia()
		.use(requireAuth(auth))
		.get("/dashboard", () => dashboard.counts(), { transform: requireRole("CUSTODIAN") })
