import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay, http, HttpResponse } from "msw"

import { borrower, custodian, renderApp } from "../test/render"
import { server } from "../test/server"

const item = {
	id: "i1",
	assetTag: "CPE-0202",
	name: "Fluke 117 multimeter",
	status: "ACTIVE",
	availableToday: false,
	category: { id: "c1", name: "Measurement instruments" },
	description: null,
	location: null,
	committedPeriods: [],
}

const staff = { id: "u2", displayName: "Custodian" }
const loan = (over: object) => ({
	requestId: "r0",
	status: "RETURNED",
	overdue: false,
	borrower: { id: "u1", displayName: "Borrower One" },
	startDate: "2026-11-10",
	dueDate: "2026-11-12",
	purpose: "Signals lab",
	checkedOutBy: staff,
	checkedOutAt: "2026-11-10T03:30:00.000Z",
	returnedTo: staff,
	returnedAt: "2026-11-12T08:00:00.000Z",
	returnCondition: "GOOD",
	returnNote: null,
	...over,
})
const out = { returnedTo: null, returnedAt: null, returnCondition: null, returnNote: null }

const loans = [
	loan({
		requestId: "r3",
		status: "CHECKED_OUT",
		overdue: true,
		startDate: "2026-11-08",
		dueDate: "2026-11-10",
		checkedOutAt: "2026-11-08T02:00:00.000Z",
		...out,
	}),
	loan({
		requestId: "r2",
		borrower: { id: "u3", displayName: "Borrower Two" },
		returnedTo: { id: "u4", displayName: "Custodian Two" },
		returnCondition: "DAMAGED",
		returnNote: "Cracked screen",
	}),
	loan({
		requestId: "r1",
		startDate: "2026-11-01",
		dueDate: "2026-11-02",
		checkedOutAt: "2026-11-01T03:30:00.000Z",
		returnedAt: "2026-11-02T08:00:00.000Z",
	}),
]

function signIn(user: typeof borrower) {
	sessionStorage.setItem("token", "t")
	server.use(
		http.get("/api/auth/me", () => HttpResponse.json({ user })),
		http.get("/api/items/i1", () => HttpResponse.json(item))
	)
}
const section = () => screen.findByRole("region", { name: "Loan history" })

describe("Item loan history (F-12, TEST-115, AC-96)", () => {
	it("lists a Custodian's loans newest first with their people, times and badges", async () => {
		signIn(custodian)
		server.use(http.get("/api/items/i1/history", () => HttpResponse.json(loans)))
		renderApp("/items/i1")

		const history = await section()
		const rows = await within(history).findAllByRole("listitem")
		expect(rows).toHaveLength(3)

		const [late, damaged, good] = rows as [HTMLElement, HTMLElement, HTMLElement]
		expect(late).toHaveTextContent("Borrower One")
		expect(late).toHaveTextContent("8 Nov – 10 Nov 2026")
		expect(late).toHaveTextContent("Handed over 8 Nov 2026, 09:00 by Custodian")
		expect(within(late).getByText("Checked out")).toBeInTheDocument()
		expect(within(late).getByText("Overdue")).toBeInTheDocument()
		expect(late).not.toHaveTextContent("Returned")

		expect(damaged).toHaveTextContent("Borrower Two")
		expect(damaged).toHaveTextContent("Handed over 10 Nov 2026, 10:30 by Custodian")
		expect(damaged).toHaveTextContent("Returned 12 Nov 2026, 15:00 by Custodian Two")
		expect(within(damaged).getByText("Damaged")).toBeInTheDocument()
		expect(damaged).toHaveTextContent("Cracked screen")
		expect(within(damaged).queryByText("Overdue")).not.toBeInTheDocument()

		expect(good).toHaveTextContent("1 Nov – 2 Nov 2026")
		expect(good).toHaveTextContent("Returned 2 Nov 2026, 15:00 by Custodian")
		expect(within(good).getByText("Good")).toBeInTheDocument()
		expect(within(good).queryByText("Checked out")).not.toBeInTheDocument()
	})

	it("shows the loading text, then the empty text for an item never lent", async () => {
		signIn(custodian)
		server.use(
			http.get("/api/items/i1/history", async () => {
				await delay(50)
				return HttpResponse.json([])
			})
		)
		renderApp("/items/i1")

		expect(await screen.findByText("Loading history…")).toBeInTheDocument()
		expect(await within(await section()).findByText("This item has never been lent.")).toBeInTheDocument()
	})

	it("shows Retry on error with the item still shown, and Retry loads the history", async () => {
		signIn(custodian)
		let calls = 0
		server.use(
			http.get("/api/items/i1/history", () =>
				++calls === 1
					? HttpResponse.json({ error: { code: "INTERNAL", message: "x" } }, { status: 500 })
					: HttpResponse.json(loans)
			)
		)
		renderApp("/items/i1")

		const history = await section()
		await userEvent.click(await within(history).findByRole("button", { name: "Retry" }))
		expect(screen.getByRole("heading", { name: "Fluke 117 multimeter" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Booked periods" })).toBeInTheDocument()
		expect(await within(history).findAllByRole("listitem")).toHaveLength(3)
		expect(calls).toBe(2)
	})

	it("shows no history section to a Borrower and sends no history request", async () => {
		signIn(borrower)
		let requested = false
		server.use(
			http.get("/api/items/i1/history", () => {
				requested = true
				return HttpResponse.json(loans)
			})
		)
		renderApp("/items/i1")

		expect(await screen.findByRole("heading", { name: "Request this item" })).toBeInTheDocument()
		await waitFor(() => expect(screen.queryByText("Loading item…")).not.toBeInTheDocument())
		expect(screen.queryByRole("region", { name: "Loan history" })).not.toBeInTheDocument()
		expect(screen.queryByText("Loan history")).not.toBeInTheDocument()
		expect(requested).toBe(false)
	})
})
