import { readFile } from "node:fs/promises"

import { expect, test } from "@playwright/test"

import { apiAs, dayFromToday, logIn } from "./helpers"

const PURPOSE = "E2E TEST-134 report"
const TAG = "CPE-0101" // no other spec uses it

type Request = { id: string; purpose: string; status: string }

/** Cancels this spec's open request, so it holds neither the item nor a place in the pending counts. */
async function cancelOpen(borrower: Awaited<ReturnType<typeof apiAs>>) {
	for (const r of await borrower.get<Request[]>("/requests"))
		if (r.purpose === PURPOSE && (r.status === "PENDING" || r.status === "APPROVED"))
			await borrower.post(`/requests/${r.id}/cancel`)
}

test.beforeEach(async ({ request }) => {
	// An earlier, interrupted run may have left its request open: cancel it so this run makes a new one.
	const borrower = await apiAs(request, "BORROWER")
	await cancelOpen(borrower)

	const item = (await borrower.get<{ id: string; assetTag: string }[]>("/items")).find((i) => i.assetTag === TAG)!
	const created = await borrower.post("/requests", {
		itemId: item.id,
		startDate: dayFromToday(3),
		dueDate: dayFromToday(4),
		purpose: PURPOSE,
	})
	expect(created.status()).toBe(201)
})

test.afterEach(async ({ request }) => cancelOpen(await apiAs(request, "BORROWER")))

test("TEST-134 (AC-113): a Custodian downloads the report and the file holds the request", async ({ page }) => {
	await logIn(page, "CUSTODIAN")
	await page.getByRole("link", { name: "Reports" }).first().click()
	await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible()

	const [from, to] = [dayFromToday(0), dayFromToday(7)]
	await page.getByLabel("From", { exact: true }).fill(from)
	await page.getByLabel("To", { exact: true }).fill(to)
	const downloading = page.waitForEvent("download")
	await page.getByRole("button", { name: "Download CSV" }).click()
	const download = await downloading

	expect(download.suggestedFilename()).toBe(`loans_${from}_${to}.csv`)
	const file = await readFile(await download.path(), "utf8")
	const row = file.split("\r\n").find((line) => line.includes(PURPOSE))
	expect(row).toBeDefined()
	expect(row).toContain(TAG)
	await expect(page.getByText("Report downloaded")).toBeVisible()
})
