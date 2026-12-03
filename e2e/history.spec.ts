import { expect, test } from "@playwright/test"

import { apiAs, dayFromToday, logIn } from "./helpers"

const PURPOSE = "E2E TEST-116"
const NOTE = "Lens cap missing"
const TAG = "CPE-0301" // no other spec uses it, because a damaged return leaves the item under maintenance

type Request = { id: string; purpose: string; status: string }
type Item = { id: string; assetTag: string; status: string }

let itemId = ""

test.beforeEach(async ({ request }) => {
	// Undo what an earlier, interrupted run left behind: cancel its open requests and take back a loan that is out.
	const borrower = await apiAs(request, "BORROWER")
	const custodian = await apiAs(request, "CUSTODIAN")
	for (const r of await borrower.get<Request[]>("/requests")) {
		if (r.purpose !== PURPOSE) continue
		if (r.status === "PENDING" || r.status === "APPROVED") await borrower.post(`/requests/${r.id}/cancel`)
		if (r.status === "CHECKED_OUT") await custodian.post(`/requests/${r.id}/return`, { condition: "GOOD" })
	}

	const item = (await borrower.get<Item[]>("/items")).find((i) => i.assetTag === TAG)!
	test.skip(item.status !== "ACTIVE", `${TAG} is under maintenance from an earlier run: reseed the database`)
	itemId = item.id

	const created = await borrower.post("/requests", {
		itemId,
		startDate: dayFromToday(0),
		dueDate: dayFromToday(1),
		purpose: PURPOSE,
	})
	expect(created.status()).toBe(201)
	const approved = await custodian.post(`/requests/${(await created.json()).id}/approve`)
	expect(approved.status()).toBe(200)
})

test("TEST-116 (AC-97): a loan returned as damaged appears first in the item's loan history", async ({ page }) => {
	await logIn(page, "CUSTODIAN")
	await page.goto("/requests")

	await page.getByRole("tab", { name: "Approved" }).click()
	const row = page.getByRole("listitem").filter({ hasText: `Purpose: ${PURPOSE}` })
	await row.getByRole("button", { name: "Check out" }).click()
	await expect(page.getByText("Item checked out")).toBeVisible()

	await page.getByRole("tab", { name: "Checked out" }).click()
	await row.getByRole("button", { name: "Return" }).click()
	const dialog = page.getByRole("dialog", { name: "Return item" })
	await dialog.getByRole("radio", { name: "Damaged" }).check()
	await dialog.getByLabel("Note (optional)").fill(NOTE)
	await dialog.getByRole("button", { name: "Return item" }).click()
	await expect(page.getByText("Item returned and set to maintenance")).toBeVisible()

	await page.goto(`/items/${itemId}`)
	const history = page.getByRole("region", { name: "Loan history" })
	const first = history.getByRole("listitem").first()
	await expect(first.getByText("Damaged", { exact: true })).toBeVisible()
	await expect(first).toContainText(NOTE)
	await expect(first).toContainText("Borrower One")
})
