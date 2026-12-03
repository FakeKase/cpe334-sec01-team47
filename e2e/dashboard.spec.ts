import { expect, test } from "@playwright/test"

import { apiAs, dayFromToday, logIn } from "./helpers"

const PURPOSE = "E2E TEST-125"
const TAG = "CPE-0102" // no other spec uses it

type Request = { id: string; purpose: string; status: string }

test.beforeEach(async ({ request }) => {
	// Cancel what an earlier run left behind, so today's period on the item is free, then add one PENDING request.
	const borrower = await apiAs(request, "BORROWER")
	for (const r of await borrower.get<Request[]>("/requests"))
		if (r.purpose === PURPOSE && (r.status === "PENDING" || r.status === "APPROVED"))
			await borrower.post(`/requests/${r.id}/cancel`)

	const item = (await borrower.get<{ id: string; assetTag: string }[]>("/items")).find((i) => i.assetTag === TAG)!
	const created = await borrower.post("/requests", {
		itemId: item.id,
		startDate: dayFromToday(0),
		dueDate: dayFromToday(1),
		purpose: PURPOSE,
	})
	expect(created.status()).toBe(201)
})

test("TEST-125 (AC-105): approving a request that starts today raises Checkouts due today, and the card opens it", async ({
	page,
}) => {
	await logIn(page, "CUSTODIAN")
	const card = page.getByRole("link", { name: /^Checkouts due today: \d+$/ })
	const count = async () => Number((await card.getAttribute("aria-label"))!.split(": ")[1])

	await page.getByRole("link", { name: "Dashboard" }).click()
	const before = await count()

	await page.goto("/requests")
	const row = page.getByRole("listitem").filter({ hasText: `Purpose: ${PURPOSE}` })
	await row.getByRole("button", { name: "Approve" }).click()
	await expect(page.getByText(/^Request approved/)).toBeVisible()

	await page.getByRole("link", { name: "Dashboard" }).click()
	await expect(card).toHaveAccessibleName(`Checkouts due today: ${before + 1}`)

	await card.click()
	await expect(page).toHaveURL(/\/requests\?tab=approved$/)
	await expect(page.getByRole("tab", { name: "Approved" })).toHaveAttribute("aria-selected", "true")
	await expect(row).toBeVisible()
})
