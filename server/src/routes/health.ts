import type { PrismaClient } from "@prisma/client"
import { Elysia } from "elysia"
import { z } from "zod"

export const healthRoutes = (prisma: PrismaClient) => {
	// NFR-10: the image build sets GIT_COMMIT, so the running release can be told apart.
	const commit = process.env.GIT_COMMIT || "unknown"
	return new Elysia({ name: "health" })
		.get("/health", () => ({ status: "ok" as const, commit }), {
			response: z.object({ status: z.literal("ok"), commit: z.string() }),
		})
		.get(
			"/ready",
			async ({ status }) => {
				try {
					await prisma.$queryRaw`SELECT 1`
					return { db: "connected" as const }
				} catch {
					return status(503, { db: "unavailable" as const })
				}
			},
			{
				response: {
					200: z.object({ db: z.literal("connected") }),
					503: z.object({ db: z.literal("unavailable") }),
				},
			}
		)
}
