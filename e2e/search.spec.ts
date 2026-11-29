import { expect, test } from "@playwright/test"

import { dayFromToday, logIn } from "./helpers"

// Far ahead, so the bookings other specs make cannot overlap the period.
const FROM = dayFromToday(60)
const TO = dayFromToday(62)

test("TEST-110 (AC-91): a Borrower searches 'uno', picks free dates, and a reload keeps the filters", async ({
	page,
}) => {
	await logIn(page, "BORROWER")
	await page.goto("/items")
	const rows = page.getByRole("listitem")
	await expect(rows.first()).toBeVisible()

	await page.getByRole("searchbox", { name: "Search" }).fill("uno")
	await expect(page).toHaveURL(/[?&]q=uno(&|$)/)
	await expect(rows).toHaveCount(2)
	for (const tag of ["CPE-0001", "CPE-0002"]) await expect(rows.filter({ hasText: tag })).toHaveCount(1)

	await page.getByLabel("Free from").fill(FROM)
	await expect(page.getByText("Choose both dates.")).toBeVisible()
	await page.getByLabel("Free to").fill(TO)
	await expect(page.getByText(/^2 items free from /)).toBeVisible()
	await expect(page).toHaveURL(new RegExp(`from=${FROM}&to=${TO}`))
	await expect(rows).toHaveCount(2)

	await page.reload()
	await expect(page.getByRole("searchbox", { name: "Search" })).toHaveValue("uno")
	await expect(page.getByLabel("Free from")).toHaveValue(FROM)
	await expect(page.getByLabel("Free to")).toHaveValue(TO)
	await expect(page.getByText(/^2 items free from /)).toBeVisible()
	await expect(rows).toHaveCount(2)
})
