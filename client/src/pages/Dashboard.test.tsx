import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay, http, HttpResponse } from "msw"

import { borrower, custodian, renderApp } from "../test/render"
import { server } from "../test/server"

const counts = {
	date: "2026-11-15",
	pendingRequests: 3,
	checkoutsDueToday: 1,
	loansDueToday: 2,
	overdueLoans: 0,
	itemsInMaintenance: 1,
}

/** Counts each GET /api/dashboard, so a test can check that none was sent. */
function signIn(user: typeof borrower | typeof custodian, respond: () => Response | Promise<Response>) {
	sessionStorage.setItem("token", "t")
	const calls = { dashboard: 0 }
	server.use(
		http.get("/api/auth/me", () => HttpResponse.json({ user })),
		http.get("/api/dashboard", () => {
			calls.dashboard++
			return respond()
		}),
		http.get("/api/requests", () => HttpResponse.json([]))
	)
	return calls
}

describe("Custodian dashboard (F-13, TEST-122, AC-103)", () => {
	it("shows the day and five cards, each a link named by its label and count, to the list behind it", async () => {
		signIn(custodian, () => HttpResponse.json(counts))
		renderApp("/dashboard")

		expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument()
		expect(await screen.findByText("Today, 15 Nov 2026")).toBeInTheDocument()
		const cards: [string, string][] = [
			["Pending requests: 3", "/requests?tab=pending"],
			["Checkouts due today: 1", "/requests?tab=approved"],
			["Loans due today: 2", "/requests?tab=checked-out"],
			["Overdue loans: 0", "/overdue"],
			["Items in maintenance: 1", "/manage/items"],
		]
		for (const [name, href] of cards) expect(screen.getByRole("link", { name })).toHaveAttribute("href", href)
	})

	it("following a card opens its list", async () => {
		signIn(custodian, () => HttpResponse.json(counts))
		renderApp("/dashboard")

		await userEvent.click(await screen.findByRole("link", { name: "Overdue loans: 0" }))
		expect(await screen.findByRole("heading", { name: "Overdue loans" })).toBeInTheDocument()
	})

	it("shows loading, then the error state on a server error, and Retry reloads", async () => {
		let fail = true
		signIn(custodian, async () => {
			await delay(50)
			return fail
				? HttpResponse.json({ error: { code: "INTERNAL_ERROR", message: "x" } }, { status: 500 })
				: HttpResponse.json(counts)
		})
		renderApp("/dashboard")

		expect(await screen.findByText("Loading dashboard…")).toBeInTheDocument()
		const retry = await screen.findByRole("button", { name: "Retry" })
		expect(screen.getByRole("link", { name: "Requests" })).toBeInTheDocument() // the header stays usable
		fail = false
		await userEvent.click(retry)
		expect(await screen.findByRole("link", { name: "Pending requests: 3" })).toBeInTheDocument()
	})

	it("the Custodian's header links to it", async () => {
		signIn(custodian, () => HttpResponse.json(counts))
		renderApp("/requests")
		await userEvent.click(await screen.findByRole("link", { name: "Dashboard" }))
		expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument()
	})
})

describe("Borrower and the dashboard (F-13, TEST-123, AC-103)", () => {
	it("gets the not-allowed page, no Dashboard link and no request to the API", async () => {
		const calls = signIn(borrower, () => HttpResponse.json(counts))
		renderApp("/dashboard")

		expect(await screen.findByText("You are not allowed to do this")).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument()
		expect(calls.dashboard).toBe(0)
	})
})
