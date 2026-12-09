/** NFR-11 (SR-03 §2.1, TEST-135): seed `inventory_perf`, run the API, time each endpoint. `bun run perf` */
import { execSync } from "node:child_process"
import { arch, cpus, platform, release, totalmem } from "node:os"

import { PrismaClient } from "@prisma/client"

import { createApp } from "../src/app"
import { addDays } from "../src/clock"
import { PERF_CUSTODIAN, seedPerf } from "./perf-seed"
import { assertPerfDatabase, type Row, summarize, verdict } from "./perfLib"

const WARM_UP = 5
const CALLS = 50

// Not DATABASE_URL: bun loads server/.env, which points at the development database.
const url =
	process.env.PERF_DATABASE_URL ?? "postgresql://yuempuenma:yuempuenma@localhost:5432/inventory_perf?schema=public"
assertPerfDatabase(url)
const timeZone = process.env.APP_TIMEZONE ?? "Asia/Bangkok"

execSync("bunx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } })
const { today, busiestItemId } = await seedPerf(url, timeZone)

const prisma = new PrismaClient({ datasourceUrl: url })
const app = createApp({ prisma, timeZone }).listen(0)
const base = `http://localhost:${app.server!.port}/api`

async function call(path: string, init?: RequestInit) {
	const res = await fetch(base + path, init)
	const body = await res.text()
	if (!res.ok) throw new Error(`${path} answered ${res.status}`)
	return body
}

const { token } = JSON.parse(
	await call("/auth/login", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(PERF_CUSTODIAN),
	})
)
const headers = { authorization: `Bearer ${token}` }

const endpoints: [name: string, path: string, required: boolean][] = [
	["GET /api/items", "/items", true],
	["GET /api/requests", "/requests", true],
	[
		"GET /api/items?q=uno&freeFrom&freeTo",
		`/items?q=uno&freeFrom=${addDays(today, 7)}&freeTo=${addDays(today, 9)}`,
		false,
	],
	["GET /api/items/:id/history", `/items/${busiestItemId}/history`, false],
	["GET /api/dashboard", "/dashboard", false],
	[
		"GET /api/reports/requests.csv (366 days)",
		`/reports/requests.csv?from=${addDays(today, -300)}&to=${addDays(today, 65)}`,
		false,
	],
]

const rows: (Row & { bytes: number })[] = []
for (const [name, path, required] of endpoints) {
	for (let i = 0; i < WARM_UP; i++) await call(path, { headers })
	const times: number[] = []
	let bytes = 0
	for (let i = 0; i < CALLS; i++) {
		const started = performance.now()
		bytes = (await call(path, { headers })).length
		times.push(performance.now() - started)
	}
	rows.push({ name, required, bytes, ...summarize(times) })
}
await app.stop()
await prisma.$disconnect()

const git = (args: string) => execSync(`git ${args}`).toString().trim()
const commit = git("rev-parse --short HEAD") + (git("status --porcelain") ? " (with uncommitted changes)" : "")
const ms = (v: number) => v.toFixed(1)
console.log(`
Commit: ${commit}
Date: ${new Date().toISOString()}
Machine: ${cpus()[0].model.trim()}, ${cpus().length} threads, ${Math.round(totalmem() / 2 ** 30)} GiB, ${platform()} ${release()} ${arch()}, Bun ${Bun.version}
Run: ${WARM_UP} warm-up calls, then ${CALLS} sequential calls per endpoint

| Endpoint | Required | Median ms | p95 ms | Max ms | Characters | Under 500 ms |
|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.name} | ${r.required ? "yes" : "reported"} | ${ms(r.median)} | ${ms(r.p95)} | ${ms(r.max)} | ${r.bytes} | ${r.p95 < 500 ? "yes" : "**no**"} |`).join("\n")}
`)
const code = verdict(rows)
console.log(code === 0 ? "PASS: required endpoints are under 500 ms (p95)." : "FAIL: a required endpoint is too slow.")
process.exit(code)
