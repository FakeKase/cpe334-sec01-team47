import { RequestStatus, ReturnCondition } from "@prisma/client"
import { Elysia } from "elysia"
import { z } from "zod"

import { requireAuth, requireRole } from "../middleware/auth"
import type { AuthService } from "../services/authService"
import type { RequestService } from "../services/requestService"

// Unknown keys such as borrowerId or status are stripped (F-03 contract §2 case 9).
const newRequestBody = z.object({
	itemId: z.string().uuid(),
	startDate: z.iso.date(),
	dueDate: z.iso.date(),
	purpose: z.string().trim().min(1, "Purpose is required.").max(300, "Purpose can be at most 300 characters."),
})

// BR-07: 1-500 characters after trimming.
const rejectBody = z.object({
	reason: z
		.string({ error: "Reason is required." })
		.trim()
		.min(1, "Reason is required.")
		.max(500, "Reason can be at most 500 characters."),
})

// F-07: the condition is required, the note is optional and at most 500 characters after trimming. Unknown keys are stripped.
const returnBody = z.object({
	condition: z.enum(ReturnCondition, { error: "Condition must be GOOD or DAMAGED." }),
	note: z.string().trim().max(500, "Note can be at most 500 characters.").optional(),
})

// Unknown keys such as borrowerId are stripped (F-04 contract §2).
// `overdue=true` keeps overdue loans only (F-08 §2). `limit` and `before` page the unfiltered list (F-04 v0.3); the
// filtered lists are working sets and are not paged.
const LIMIT_MESSAGE = "Limit must be a whole number from 1 to 500."
const listQuery = z
	.object({
		status: z.enum(RequestStatus).optional(),
		overdue: z.enum(["true", "false"]).optional(),
		limit: z
			.string()
			.regex(/^[1-9]\d{0,2}$/, LIMIT_MESSAGE)
			.refine((v) => Number(v) <= 500, LIMIT_MESSAGE)
			.optional(),
		before: z.string().min(1, "Use the cursor from the previous page.").optional(),
	})
	.superRefine((q, ctx) => {
		if (q.status === undefined && q.overdue !== "true") return
		for (const field of ["limit", "before"] as const)
			if (q[field] !== undefined)
				ctx.addIssue({ code: "custom", path: [field], message: `${field} cannot be used with status or overdue.` })
	})

export const requestRoutes = (auth: AuthService, requests: RequestService) =>
	new Elysia()
		.use(requireAuth(auth))
		.post(
			"/requests",
			async ({ body, user, set }) => {
				set.status = 201
				return requests.create(user.id, body)
			},
			{ body: newRequestBody, transform: requireRole("BORROWER") }
		)
		.get(
			"/requests",
			async ({ query, user, set }) => {
				if (query.status !== undefined || query.overdue === "true")
					return requests.list(user, query.status, query.overdue === "true")
				const { items, next } = await requests.page(user, query.limit ? Number(query.limit) : undefined, query.before)
				if (next) set.headers["x-next-cursor"] = next
				return items
			},
			{ query: listQuery }
		)
		.get("/requests/:id", ({ params, user }) => requests.get(user, params.id))
		.post("/requests/:id/approve", ({ params, user }) => requests.approve(user.id, params.id), {
			transform: requireRole("CUSTODIAN"),
		})
		.post("/requests/:id/checkout", ({ params, user }) => requests.checkout(user.id, params.id), {
			transform: requireRole("CUSTODIAN"),
		})
		.post(
			"/requests/:id/return",
			({ params, body, user }) => requests.returnItem(user.id, params.id, body.condition, body.note),
			{ body: returnBody, transform: requireRole("CUSTODIAN") }
		)
		.post("/requests/:id/cancel", ({ params, user }) => requests.cancel(user.id, params.id), {
			transform: requireRole("BORROWER"),
		})
		.post("/requests/:id/reject", ({ params, body, user }) => requests.reject(user.id, params.id, body.reason), {
			body: rejectBody,
			transform: requireRole("CUSTODIAN"),
		})
