/** SR-03 (NFR-12, NFR-13): every screen of §2.2 at 360 px, axe in both themes, and three keyboard-only journeys. */
import AxeBuilder from "@axe-core/playwright"
import { type APIRequestContext, expect, type Locator, type Page, test, type TestInfo } from "@playwright/test"

import { apiAs, dayFromToday, logIn, users } from "./helpers"

// Long on purpose, with a part that has no space to wrap at, so a screen that cannot cope scrolls sideways.
const ITEM = {
	assetTag: "HRDNG-00001",
	name: "Keysight InfiniiVision DSOX1204G four-channel oscilloscope with built-in function generator",
	location: "Equipment-room-cabinet-C-shelf-3-left-of-the-spectrum-analyser-and-the-power-supplies",
	description: "Long description. https://example.test/manuals/keysight/infiniivision/dsox1204g/users-guide-2026.pdf",
}
// Borrower Two throughout: the other specs leave Borrower One near the limit of 3 active requests (BR-05).
const PURPOSE = "SR-03 screens"
const LONG_PURPOSE = `${PURPOSE}: https://example.test/courses/cpe334/lab-reports/a-very-long-link-without-any-spaces-in-it`
const JOURNEY = "E2E TEST-138"
/** No other spec uses it. */
const JOURNEY_TAG = "CPE-0201"
const JOURNEY_ITEM = "Rigol DS1054Z oscilloscope"

// Fixes the order of the date fields, which the keyboard journeys type into.
test.use({ locale: "en-US", launchOptions: { args: ["--lang=en-US"] } })

type Item = { id: string; assetTag: string }
type Request = { id: string; purpose: string; status: string; item: { assetTag: string } }

const items = async (api: Awaited<ReturnType<typeof apiAs>>) => api.get<Item[]>("/items")

/** Closes whatever this spec left open, by an earlier run or this one. */
async function cleanUp(request: APIRequestContext) {
	const custodian = await apiAs(request, "CUSTODIAN")
	const borrower = await apiAs(request, "BORROWER2")
	for (const r of await custodian.get<Request[]>("/requests")) {
		if (!r.purpose.startsWith(PURPOSE) && !r.purpose.startsWith(JOURNEY)) continue
		if (r.status === "CHECKED_OUT") await custodian.post(`/requests/${r.id}/return`, { condition: "GOOD" })
		if (r.status === "PENDING" || r.status === "APPROVED") await borrower.post(`/requests/${r.id}/cancel`)
	}
}

/** The long item with a past loan, a loan that is out, an approved request and a pending one. */
async function fixture(request: APIRequestContext) {
	await cleanUp(request)
	const custodian = await apiAs(request, "CUSTODIAN")
	const borrower = await apiAs(request, "BORROWER2")
	let item = (await items(custodian)).find((i) => i.assetTag === ITEM.assetTag)
	if (!item) {
		const [category] = await custodian.get<{ id: string }[]>("/categories")
		const res = await custodian.post("/items", { ...ITEM, categoryId: category.id })
		expect(res.status()).toBe(201)
		item = (await items(custodian)).find((i) => i.assetTag === ITEM.assetTag)!
	}
	const ask = async (from: number, to: number) => {
		const res = await borrower.post("/requests", {
			itemId: item.id,
			startDate: dayFromToday(from),
			dueDate: dayFromToday(to),
			purpose: LONG_PURPOSE,
		})
		expect(res.status()).toBe(201)
		return ((await res.json()) as Request).id
	}
	const act = async (id: string, action: string, body?: unknown) =>
		expect((await custodian.post(`/requests/${id}/${action}`, body)).ok()).toBe(true)

	const past = await ask(0, 1)
	await act(past, "approve")
	await act(past, "checkout")
	await act(past, "return", { condition: "GOOD", note: LONG_PURPOSE })
	const out = await ask(0, 1)
	await act(out, "approve")
	await act(out, "checkout")
	await act(await ask(5, 6), "approve")
	await ask(10, 11)
}

type Who = "ANONYMOUS" | "BORROWER2" | "CUSTODIAN"
type Screen = { name: string; who: Who; path: (itemId: string) => string; ready: (page: Page) => Locator }

const text = (value: string) => (page: Page) => page.getByText(value).first()
const heading = (name: string) => (page: Page) => page.getByRole("heading", { name }).first()

const SCREENS: Screen[] = [
	{ name: "/login", who: "ANONYMOUS", path: () => "/login", ready: heading("Log in") },
	{ name: "/items (Borrower)", who: "BORROWER2", path: () => "/items", ready: text(ITEM.name) },
	{
		name: "/items/:id (Borrower)",
		who: "BORROWER2",
		path: (id) => `/items/${id}`,
		ready: heading("Request this item"),
	},
	{ name: "/my-requests", who: "BORROWER2", path: () => "/my-requests", ready: text(ITEM.name) },
	{ name: "/requests (Pending)", who: "CUSTODIAN", path: () => "/requests", ready: text(LONG_PURPOSE) },
	{ name: "/requests (Approved)", who: "CUSTODIAN", path: () => "/requests?tab=approved", ready: text(ITEM.name) },
	{
		name: "/requests (Checked out)",
		who: "CUSTODIAN",
		path: () => "/requests?tab=checked-out",
		ready: text(ITEM.name),
	},
	{ name: "/requests (All)", who: "CUSTODIAN", path: () => "/requests?tab=all", ready: text(ITEM.name) },
	{ name: "/overdue", who: "CUSTODIAN", path: () => "/overdue", ready: text(ITEM.name) },
	{ name: "/items (Custodian)", who: "CUSTODIAN", path: () => "/items", ready: text(ITEM.name) },
	{ name: "/items/:id (Custodian)", who: "CUSTODIAN", path: (id) => `/items/${id}`, ready: heading("Loan history") },
	{ name: "/manage/items", who: "CUSTODIAN", path: () => "/manage/items", ready: text(ITEM.name) },
	{
		name: "/manage/items/new",
		who: "CUSTODIAN",
		path: () => "/manage/items/new",
		ready: (p) => p.getByLabel("Asset tag"),
	},
	{
		name: "/manage/items/:id",
		who: "CUSTODIAN",
		path: (id) => `/manage/items/${id}`,
		ready: (p) => p.getByLabel("Asset tag"),
	},
	{ name: "/manage/categories", who: "CUSTODIAN", path: () => "/manage/categories", ready: text("Microcontrollers") },
	{ name: "/dashboard", who: "CUSTODIAN", path: () => "/dashboard", ready: heading("Dashboard") },
	{ name: "/reports", who: "CUSTODIAN", path: () => "/reports", ready: heading("Reports") },
]

/** A loan cannot be made overdue through the API, so the list is served with the real open loan moved into the past. */
async function serveOverdueLoan(page: Page) {
	await page.route(/\/api\/requests\?overdue=true$/, async (route) => {
		const headers = route.request().headers()
		const res = await route.fetch({ url: route.request().url().replace("overdue=true", "status=CHECKED_OUT"), headers })
		const loans = ((await res.json()) as Request[]).filter((r) => r.item.assetTag === ITEM.assetTag)
		await route.fulfill({
			response: res,
			json: loans.map((r) => ({ ...r, startDate: dayFromToday(-9), dueDate: dayFromToday(-3), overdue: true })),
		})
	})
}

async function open(page: Page, request: APIRequestContext, screen: Screen) {
	const custodian = await apiAs(request, "CUSTODIAN")
	const item = (await items(custodian)).find((i) => i.assetTag === ITEM.assetTag)!
	if (screen.who !== "ANONYMOUS") await logIn(page, screen.who)
	if (screen.name === "/overdue") await serveOverdueLoan(page)
	await page.goto(screen.path(item.id))
	await expect(screen.ready(page)).toBeVisible()
	await expect(page.getByText(/^Loading/)).toHaveCount(0)
	await page.waitForLoadState("networkidle")
}

/** What breaks NFR-12 on the page as it is now. */
const layoutProblems = (page: Page) =>
	page.evaluate(() => {
		const problems: string[] = []
		const { scrollWidth } = document.documentElement
		if (scrollWidth > window.innerWidth)
			problems.push(`scrolls sideways: ${scrollWidth} px wide in a ${window.innerWidth} px window`)
		const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]"
		for (const el of document.querySelectorAll<HTMLElement>(controls)) {
			if (!el.checkVisibility({ visibilityProperty: true })) continue
			// A checkbox or radio is pressed through its label.
			const target = el.matches("input[type=checkbox], input[type=radio]") ? (el.closest("label") ?? el) : el
			const { width, height } = target.getBoundingClientRect()
			if (width <= 1 || height >= 43.5) continue
			const label = (el.getAttribute("aria-label") ?? el.textContent?.trim()) || el.id || el.getAttribute("type")
			problems.push(`${el.tagName.toLowerCase()} "${label?.slice(0, 40)}" is ${Math.round(height)} px high`)
		}
		return problems
	})

async function accessibilityProblems(page: Page, testInfo: TestInfo) {
	const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
	const describe = (v: (typeof violations)[number]) =>
		`${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0].target.join(" ")} | ${v.nodes[0].failureSummary?.split("\n")[1]?.trim()}`
	const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical")
	for (const v of violations.filter((v) => !serious.includes(v)))
		testInfo.annotations.push({ type: "lesser violation", description: describe(v) })
	return serious.map(describe)
}

test.describe("screens with data", () => {
	test.use({ viewport: { width: 360, height: 640 } })
	test.beforeAll(async ({ request }) => fixture(request))
	test.afterAll(async ({ request }) => cleanUp(request))

	for (const screen of SCREENS) {
		test(`TEST-136 (AC-115): ${screen.name} fits 360 px and its controls are 44 px high`, async ({ page, request }) => {
			await open(page, request, screen)
			const problems = await layoutProblems(page)
			const menu = page.getByRole("button", { name: "Menu" })
			if (await menu.isVisible()) {
				await menu.click()
				for (const p of await layoutProblems(page)) if (!problems.includes(p)) problems.push(`with the menu open, ${p}`)
			}
			expect(problems).toEqual([])
		})

		for (const theme of ["light", "dark"] as const) {
			test(`TEST-137 (AC-116): ${screen.name} has no serious axe violation, ${theme}`, async ({
				page,
				request,
			}, testInfo) => {
				await page.addInitScript((t) => localStorage.setItem("theme", t), theme)
				await open(page, request, screen)
				await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/)
				expect(await accessibilityProblems(page, testInfo)).toEqual([])
			})
		}
	}
})

/** Presses Tab until `target` has the focus, which must then be visible. Fails when the keyboard cannot reach it. */
async function tabTo(page: Page, target: Locator) {
	await expect(target).toBeVisible()
	for (let i = 0; i < 150; i++) {
		if (await target.evaluate((el) => el === document.activeElement)) return expectVisibleFocus(target)
		await page.keyboard.press("Tab")
	}
	throw new Error(`Tab never reached ${target}`)
}

async function expectVisibleFocus(target: Locator) {
	await expect(target).toBeFocused()
	const ring = await target.evaluate((el) => {
		const s = getComputedStyle(el)
		return (s.outlineStyle !== "none" && Number.parseFloat(s.outlineWidth) >= 1) || s.boxShadow !== "none"
	})
	expect(ring, "the focused control shows a focus ring").toBe(true)
}

async function typeInto(page: Page, target: Locator, value: string) {
	await tabTo(page, target)
	await page.keyboard.type(value)
}

/** A date input takes month, day and year in the browser's en-US locale. */
async function typeDate(page: Page, target: Locator, ymd: string) {
	await typeInto(page, target, `${ymd.slice(5, 7)}${ymd.slice(8, 10)}${ymd.slice(0, 4)}`)
	await expect(target).toHaveValue(ymd)
}

async function keyboardLogIn(page: Page, email: string, password: string) {
	await page.goto("/login")
	await typeInto(page, page.getByLabel("Email"), email)
	await typeInto(page, page.getByLabel("Password"), password)
	await page.keyboard.press("Enter")
	await expect(page).not.toHaveURL(/\/login/)
}

test.describe("keyboard only (TEST-138, AC-117)", () => {
	test.beforeEach(async ({ request }) => cleanUp(request))
	test.afterEach(async ({ request }) => cleanUp(request))

	test("TEST-138 (1): log in", async ({ page }) => {
		await keyboardLogIn(page, users.BORROWER2.email, users.BORROWER2.password)
		await expect(page).toHaveURL(/\/items$/)
	})

	test("TEST-138 (2): a Borrower opens an item, fills the request form and submits it", async ({ page }) => {
		await keyboardLogIn(page, users.BORROWER2.email, users.BORROWER2.password)
		await tabTo(page, page.getByRole("link", { name: `View ${JOURNEY_ITEM}` }))
		await page.keyboard.press("Enter")
		await typeDate(page, page.getByLabel("Start date"), dayFromToday(25))
		await typeDate(page, page.getByLabel("Due date"), dayFromToday(26))
		await typeInto(page, page.getByLabel("Purpose"), `${JOURNEY} request form`)
		await tabTo(page, page.getByRole("button", { name: "Submit request" }))
		await page.keyboard.press("Enter")
		await expect(page).toHaveURL(/\/my-requests$/)
		await expect(page.getByRole("listitem").filter({ hasText: JOURNEY_TAG }).first()).toBeVisible()
	})

	test("TEST-138 (3): a Custodian opens the reject dialog, closes it with Esc and approves", async ({
		page,
		request,
	}) => {
		const borrower = await apiAs(request, "BORROWER2")
		const item = (await items(borrower)).find((i) => i.assetTag === JOURNEY_TAG)!
		const purpose = `${JOURNEY} decision`
		const created = await borrower.post("/requests", {
			itemId: item.id,
			startDate: dayFromToday(28),
			dueDate: dayFromToday(29),
			purpose,
		})
		expect(created.status()).toBe(201)

		await keyboardLogIn(page, users.CUSTODIAN.email, users.CUSTODIAN.password)
		await page.goto("/requests")
		const row = page.getByRole("listitem").filter({ hasText: `Purpose: ${purpose}` })
		const reject = row.getByRole("button", { name: "Reject" })
		await tabTo(page, reject)
		await page.keyboard.press("Enter")
		const reason = page.getByRole("dialog").getByLabel("Reason (required)")
		await expectVisibleFocus(reason)
		await page.keyboard.type("Not this week")
		await page.keyboard.press("Escape")
		await expect(page.getByRole("dialog")).toBeHidden()
		await expectVisibleFocus(reject)

		await tabTo(page, row.getByRole("button", { name: "Approve" }))
		await page.keyboard.press("Enter")
		await expect(page.getByText("Request approved")).toBeVisible()
	})
})
