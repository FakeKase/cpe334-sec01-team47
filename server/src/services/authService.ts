import type { PrismaClient, Role } from "@prisma/client"

import type { Clock } from "../clock"
import { AppError, unauthenticated } from "../errors"
import { DUMMY_HASH, hashToken, newToken, verifyPassword } from "../security"

export type AuthUser = { id: string; email: string; displayName: string; role: Role }

/** NFR-14: this many failures for one email within the window block further logins for it until the window passes. */
export const MAX_LOGIN_FAILURES = 5
const FAILURE_WINDOW_MS = 15 * 60_000

const toAuthUser = ({ id, email, displayName, role }: AuthUser): AuthUser => ({ id, email, displayName, role })

export function authService({
	prisma,
	clock,
	sessionTtlHours,
}: {
	prisma: PrismaClient
	clock: Clock
	sessionTtlHours: number
}) {
	/**
	 * Counts this attempt as a failure before the password is checked, so guesses sent at the same time cannot all pass
	 * the count. The lock makes attempts for one email take turns. Returns the row, which a success removes.
	 */
	const countAttempt = (email: string) =>
		prisma.$transaction(async (tx) => {
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${email}))`
			const now = clock()
			const windowStart = new Date(now.getTime() - FAILURE_WINDOW_MS)
			// Failures older than the window no longer count.
			await tx.loginFailure.deleteMany({ where: { email, failedAt: { lte: windowStart } } })
			if ((await tx.loginFailure.count({ where: { email } })) >= MAX_LOGIN_FAILURES)
				throw new AppError("TOO_MANY_ATTEMPTS", 429, "Too many attempts. Try again later.")
			return tx.loginFailure.create({ data: { email, failedAt: now } })
		})

	return {
		async login(email: string, password: string) {
			const address = email.trim().toLowerCase()
			const attempt = await countAttempt(address)
			const user = await prisma.user.findUnique({ where: { email: address } })
			// Always run bcrypt so an unknown email costs the same as a wrong password.
			const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH)
			if (!user || !ok) throw new AppError("INVALID_CREDENTIALS", 401, "Invalid email or password.")
			await prisma.loginFailure.deleteMany({ where: { id: attempt.id } })

			const token = newToken()
			const expiresAt = new Date(clock().getTime() + sessionTtlHours * 3_600_000)
			await prisma.session.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt } })
			return { token, expiresAt: expiresAt.toISOString(), user: toAuthUser(user) }
		},

		/** Resolves a Bearer token to its session and user. Deletes an expired session. */
		async authenticate(authorization: string | null | undefined) {
			const match = /^Bearer (\S+)$/.exec(authorization ?? "")
			if (!match) throw unauthenticated()
			const session = await prisma.session.findUnique({
				where: { tokenHash: hashToken(match[1]) },
				include: { user: true },
			})
			if (!session) throw unauthenticated()
			if (session.expiresAt <= clock()) {
				await prisma.session.deleteMany({ where: { id: session.id } })
				throw unauthenticated()
			}
			return { sessionId: session.id, user: toAuthUser(session.user) }
		},

		async logout(sessionId: string) {
			await prisma.session.deleteMany({ where: { id: sessionId } })
		},
	}
}

export type AuthService = ReturnType<typeof authService>
