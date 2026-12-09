import request from "supertest"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { createApp } from "../../src/app"
import { credentials } from "../helpers/app"
import { prisma, resetDb, TEST_NOW } from "../helpers/db"

let now = TEST_NOW
const start = () => createApp({ prisma, clock: () => now }).listen(0)
const app = start()
const url = app.server!.url.origin

const { email, password } = credentials.BORROWER
const login = (body: { email: string; password: string }, at = url) => request(at).post("/api/auth/login").send(body)
const wrong = async (times: number, as: string = email) => {
	for (let i = 0; i < times; i++) expect((await login({ email: as, password: "nope" })).status).toBe(401)
}
const after = (minutes: number) => new Date(TEST_NOW.getTime() + minutes * 60_000)

beforeEach(async () => {
	now = TEST_NOW
	await resetDb()
})
afterAll(async () => {
	await app.stop()
	await prisma.$disconnect()
})

describe("login throttling (NFR-14, TEST-140, AC-119)", () => {
	it("refuses the 6th login even with the correct password, and creates no session", async () => {
		await wrong(5)
		const res = await login(credentials.BORROWER)
		expect(res.status).toBe(429)
		expect(res.body.error).toEqual({ code: "TOO_MANY_ATTEMPTS", message: "Too many attempts. Try again later." })
		expect(await prisma.session.count()).toBe(0)
	})

	it("leaves other emails unaffected", async () => {
		await wrong(5)
		expect((await login(credentials.BORROWER2)).status).toBe(200)
	})

	it("lets the correct password in once the 15 minutes have passed, however often it was tried meanwhile", async () => {
		await wrong(5)
		now = after(14.9)
		expect((await login(credentials.BORROWER)).status).toBe(429)
		expect((await login({ email, password: "nope" })).status).toBe(429)
		now = after(15)
		expect((await login(credentials.BORROWER)).status).toBe(200)
	})

	it("still logs in after 4 failures, and a success does not clear them", async () => {
		await wrong(4)
		expect((await login(credentials.BORROWER)).status).toBe(200)
		await wrong(1)
		expect((await login(credentials.BORROWER)).status).toBe(429)
	})

	it("does not count successful logins", async () => {
		for (let i = 0; i < 7; i++) expect((await login(credentials.BORROWER)).status).toBe(200)
	})

	it("counts an unknown email too, so the answer does not reveal which emails exist", async () => {
		await wrong(5, "nobody@example.test")
		const res = await login({ email: "nobody@example.test", password: "nope" })
		expect(res.status).toBe(429)
		expect(res.body.error.code).toBe("TOO_MANY_ATTEMPTS")
	})

	it("counts the email whatever its letter case", async () => {
		await wrong(3, "Borrower1@Example.test")
		await wrong(2)
		expect((await login({ email: "BORROWER1@EXAMPLE.TEST", password })).status).toBe(429)
	})

	it("keeps the count across a restart (NFR-07)", async () => {
		await wrong(5)
		const restarted = start()
		try {
			expect((await login(credentials.BORROWER, restarted.server!.url.origin)).status).toBe(429)
		} finally {
			await restarted.stop()
		}
	})

	it("cannot be outrun by guesses sent at the same time", async () => {
		const results = await Promise.all(Array.from({ length: 12 }, () => login({ email, password: "nope" })))
		expect(results.map((r) => r.status).sort()).toEqual([...Array(5).fill(401), ...Array(7).fill(429)])
	})
})
