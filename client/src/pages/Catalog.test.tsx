import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay, http, HttpResponse } from "msw"
import { MemoryRouter, useLocation } from "react-router"

import { dayMonth, formatDate, today } from "../api/requests"
import { App } from "../App"
import { AuthProvider } from "../auth/AuthContext"
import { borrower, custodian, renderApp } from "../test/render"
import { server } from "../test/server"

const measurement = { id: "c1", name: "Measurement instruments" }
const power = { id: "c2", name: "Power supplies" }

const scope = {
	id: "i1",
	assetTag: "CPE-0201",
	name: "Rigol DS1054Z oscilloscope",
	status: "ACTIVE",
	availableToday: true,
	category: measurement,
}
const booked = { ...scope, id: "i2", assetTag: "CPE-0202", name: "Fluke 87V multimeter", availableToday: false }
const broken = {
	...scope,
	id: "i3",
	assetTag: "CPE-0901",
	name: "Bench PSU",
	status: "MAINTENANCE",
	availableToday: false,
	category: power,
}

function signIn(user: typeof borrower) {
	sessionStorage.setItem("token", "t")
	server.use(
		http.get("/api/auth/me", () => HttpResponse.json({ user })),
		http.get("/api/categories", () => HttpResponse.json([measurement, power]))
	)
}

describe("Catalog list (F-02, AC-14)", () => {
	it("shows the loading state, then the items with their status badges", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items", async () => {
				await delay(50)
				return HttpResponse.json([scope, booked, broken])
			})
		)
		renderApp("/items")

		expect(await screen.findByText("Loading items…")).toBeInTheDocument()
		const rows = await screen.findAllByRole("listitem")
		expect(rows).toHaveLength(3)
		expect(within(rows[0]).getByText("Rigol DS1054Z oscilloscope")).toBeInTheDocument()
		expect(within(rows[0]).getByText("CPE-0201 · Measurement instruments")).toBeInTheDocument()
		expect(within(rows[0]).getByText("Available today")).toBeInTheDocument()
		expect(within(rows[1]).getByText("Booked today")).toBeInTheDocument()
		expect(within(rows[2]).getByText("Under maintenance")).toBeInTheDocument()
		expect(screen.queryByText("Loading items…")).not.toBeInTheDocument()
	})

	it("filters by category, and shows the empty message for a category with no items", async () => {
		signIn(borrower)
		const asked: (string | null)[] = []
		server.use(
			http.get("/api/items", ({ request }) => {
				const id = new URL(request.url).searchParams.get("categoryId")
				asked.push(id)
				return HttpResponse.json(id === "c2" ? [] : [scope])
			})
		)
		renderApp("/items")
		await screen.findByText("Rigol DS1054Z oscilloscope")

		const select = screen.getByLabelText("Category")
		await waitFor(() => expect(select).toBeEnabled())
		await userEvent.selectOptions(select, "Power supplies")
		expect(await screen.findByText("No items in this category.")).toBeInTheDocument()
		expect(asked).toEqual([null, "c2"])

		await userEvent.selectOptions(select, "All categories")
		expect(await screen.findByText("Rigol DS1054Z oscilloscope")).toBeInTheDocument()
		expect(asked).toEqual([null, "c2", null])
	})

	it("shows a generic error with Retry when the items call fails, and recovers", async () => {
		signIn(borrower)
		let calls = 0
		server.use(
			http.get("/api/items", () =>
				++calls === 1
					? HttpResponse.json({ error: { code: "INTERNAL_ERROR", message: "boom" } }, { status: 500 })
					: HttpResponse.json([scope])
			)
		)
		renderApp("/items")

		const alert = await screen.findByRole("alert")
		expect(alert).toHaveTextContent("Something went wrong. Please try again.")
		expect(alert).not.toHaveTextContent("boom")
		await userEvent.click(screen.getByRole("button", { name: "Retry" }))
		expect(await screen.findByText("Rigol DS1054Z oscilloscope")).toBeInTheDocument()
	})

	it("links each item to its detail page", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items", () => HttpResponse.json([scope])),
			http.get("/api/items/i1", () =>
				HttpResponse.json({ ...scope, description: "4-channel 50 MHz", location: "Cabinet B2", committedPeriods: [] })
			)
		)
		renderApp("/items")
		await userEvent.click(await screen.findByRole("link", { name: "View Rigol DS1054Z oscilloscope" }))
		expect(await screen.findByRole("heading", { name: "Rigol DS1054Z oscilloscope" })).toBeInTheDocument()
	})
})

describe("Item detail (F-02)", () => {
	const detail = (over = {}) => ({
		...scope,
		description: "4-channel 50 MHz",
		location: "Cabinet B2",
		committedPeriods: [
			{ startDate: "2026-11-20", dueDate: "2026-11-22", status: "APPROVED", borrower: { displayName: "Borrower Two" } },
		],
		...over,
	})

	it("shows details and booked periods, with the borrower name for a Custodian", async () => {
		signIn(custodian)
		server.use(
			http.get("/api/items/i1", () => HttpResponse.json(detail())),
			http.get("/api/items/i1/history", () => HttpResponse.json([]))
		)
		renderApp("/items/i1")

		expect(await screen.findByRole("heading", { name: "Rigol DS1054Z oscilloscope" })).toBeInTheDocument()
		expect(screen.getByText("Cabinet B2")).toBeInTheDocument()
		expect(screen.getByText("4-channel 50 MHz")).toBeInTheDocument()
		expect(screen.getByText(/2026-11-20 – 2026-11-22/)).toHaveTextContent("Borrower Two")
		expect(screen.queryByRole("heading", { name: "Request this item" })).not.toBeInTheDocument()
	})

	it("shows 'No upcoming bookings.' when there are none, and no borrower name for a Borrower", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items/i1", () =>
				HttpResponse.json(
					detail({ committedPeriods: [{ startDate: "2026-11-20", dueDate: "2026-11-22", status: "APPROVED" }] })
				)
			),
			http.get("/api/items/i2", () => HttpResponse.json(detail({ id: "i2", committedPeriods: [] })))
		)
		const view = renderApp("/items/i1")
		expect(await screen.findByText(/2026-11-20 – 2026-11-22/)).not.toHaveTextContent("Borrower Two")
		view.unmount()

		renderApp("/items/i2")
		expect(await screen.findByText("No upcoming bookings.")).toBeInTheDocument()
	})

	it("disables the request form with the maintenance message for a MAINTENANCE item (TEST-16)", async () => {
		signIn(borrower)
		server.use(http.get("/api/items/i3", () => HttpResponse.json(detail({ ...broken, committedPeriods: [] }))))
		renderApp("/items/i3")

		expect(await screen.findByText("Under maintenance")).toBeInTheDocument()
		expect(screen.getByText("This item is under maintenance and cannot be requested.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled()
	})

	it("marks an overdue loan among the booked periods (F-08, TEST-93, AC-76)", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items/i1", () =>
				HttpResponse.json(
					detail({
						availableToday: false,
						committedPeriods: [
							{ startDate: "2026-11-10", dueDate: "2026-11-14", status: "CHECKED_OUT", overdue: true },
							{ startDate: "2026-11-20", dueDate: "2026-11-22", status: "APPROVED", overdue: false },
						],
					})
				)
			)
		)
		renderApp("/items/i1")

		expect(await screen.findByText(/2026-11-10 – 2026-11-14/)).toHaveTextContent("Overdue, not returned yet")
		expect(screen.getByText(/2026-11-20 – 2026-11-22/)).not.toHaveTextContent("Overdue")
		expect(screen.getByText("Booked today")).toBeInTheDocument()
	})

	it("shows the 404 page for an unknown item", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items/nope", () =>
				HttpResponse.json({ error: { code: "NOT_FOUND", message: "Item not found." } }, { status: 404 })
			)
		)
		renderApp("/items/nope")
		expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument()
	})
})

describe("Catalog search and free period (F-11, TEST-109, AC-91)", () => {
	const plusDays = (n: number) => {
		const d = new Date(`${today()}T00:00:00Z`)
		d.setUTCDate(d.getUTCDate() + n)
		return d.toISOString().slice(0, 10)
	}
	const from = plusDays(2)
	const to = plusDays(4)

	let location = ""
	function LocationProbe() {
		const l = useLocation()
		location = `${l.pathname}${l.search}`
		return null
	}
	const renderAt = (path: string) =>
		render(
			<MemoryRouter initialEntries={[path]}>
				<AuthProvider>
					<App />
					<LocationProbe />
				</AuthProvider>
			</MemoryRouter>
		)
	const params = () => Object.fromEntries(new URLSearchParams(location.split("?")[1] ?? ""))

	/** Answers like the server would for the seeded data, and records every query it was asked. */
	function serveItems() {
		const asked: Record<string, string>[] = []
		server.use(
			http.get("/api/items", ({ request }) => {
				const p = Object.fromEntries(new URL(request.url).searchParams)
				asked.push(p)
				let list = [scope, booked, broken]
				if (p.q) list = list.filter((i) => `${i.name} ${i.assetTag}`.toLowerCase().includes(p.q.toLowerCase()))
				if (p.categoryId) list = list.filter((i) => i.category.id === p.categoryId)
				if (p.freeFrom) list = list.filter((i) => i.status === "ACTIVE" && i.id !== "i2")
				return HttpResponse.json(list)
			})
		)
		return asked
	}

	it("search waits for typing to stop, then updates the list, the URL and the count", async () => {
		signIn(borrower)
		const asked = serveItems()
		renderAt("/items")
		expect(await screen.findByText("3 items")).toBeInTheDocument()

		await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "rigol")

		expect(await screen.findByText("1 item")).toBeInTheDocument()
		expect(screen.getAllByRole("listitem")).toHaveLength(1)
		expect(params()).toEqual({ q: "rigol" })
		// One call for the page and one after typing stopped, not one per key.
		expect(asked).toEqual([{}, { q: "rigol" }])
	})

	it("both dates filter to free items, hide 'Available today' and say the period; one date only shows an error", async () => {
		signIn(borrower)
		const asked = serveItems()
		renderAt("/items")
		await screen.findByText("3 items")

		fireEvent.change(screen.getByLabelText("Free from"), { target: { value: from } })
		expect(await screen.findByText("Choose both dates.")).toBeInTheDocument()
		expect(screen.getByLabelText("Free to")).toHaveAccessibleDescription("Choose both dates.")
		expect(asked).toHaveLength(1)

		fireEvent.change(screen.getByLabelText("Free to"), { target: { value: to } })
		expect(await screen.findByText(`1 item free from ${dayMonth(from)} to ${formatDate(to)}`)).toBeInTheDocument()
		expect(screen.queryByText("Choose both dates.")).not.toBeInTheDocument()
		expect(screen.queryByText("Available today")).not.toBeInTheDocument()
		expect(params()).toEqual({ from, to })
		expect(asked.at(-1)).toEqual({ freeFrom: from, freeTo: to })
		expect(screen.getByLabelText("Free from")).toHaveAttribute("min", today())

		// Clearing one date of an applied pair drops the period from the URL and the list, and keeps the other date.
		fireEvent.change(screen.getByLabelText("Free to"), { target: { value: "" } })
		expect(await screen.findByText("3 items")).toBeInTheDocument()
		expect(screen.queryByText(/free from/)).not.toBeInTheDocument()
		expect(params()).toEqual({})
		expect(asked.at(-1)).toEqual({})
		expect(screen.getByLabelText("Free from")).toHaveValue(from)
		expect(screen.getByLabelText("Free to")).toHaveAccessibleDescription("Choose both dates.")
	})

	it("filters combine, a reload at the URL shows the same list, and Clear filters resets everything", async () => {
		signIn(borrower)
		const asked = serveItems()
		const view = renderAt("/items")
		await screen.findByText("3 items")
		expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument()

		await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "cpe-0")
		await waitFor(() => expect(params()).toEqual({ q: "cpe-0" }))
		const select = screen.getByLabelText("Category")
		await waitFor(() => expect(select).toBeEnabled())
		await userEvent.selectOptions(select, "Measurement instruments")
		fireEvent.change(screen.getByLabelText("Free from"), { target: { value: from } })
		fireEvent.change(screen.getByLabelText("Free to"), { target: { value: to } })

		expect(await screen.findByText(/^1 item free from/)).toBeInTheDocument()
		expect(params()).toEqual({ q: "cpe-0", category: "c1", from, to })
		expect(asked.at(-1)).toEqual({ q: "cpe-0", categoryId: "c1", freeFrom: from, freeTo: to })
		const url = location
		view.unmount()

		renderAt(url)
		expect(await screen.findByText(/^1 item free from/)).toBeInTheDocument()
		expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("cpe-0")
		expect(screen.getByLabelText("Free from")).toHaveValue(from)
		expect(screen.getByLabelText("Free to")).toHaveValue(to)
		await waitFor(() => expect(screen.getByLabelText("Category")).toHaveValue("c1"))
		expect(asked.at(-1)).toEqual({ q: "cpe-0", categoryId: "c1", freeFrom: from, freeTo: to })

		await userEvent.click(screen.getByRole("button", { name: "Clear filters" }))
		expect(await screen.findByText("3 items")).toBeInTheDocument()
		expect(params()).toEqual({})
		expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("")
		expect(screen.getByLabelText("Free from")).toHaveValue("")
		expect(screen.getByLabelText("Category")).toHaveValue("")
		expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument()
	})

	it("shows 'No items match your search.' with Clear filters when nothing matches", async () => {
		signIn(borrower)
		serveItems()
		renderAt("/items?q=zzz")

		expect(await screen.findByText("No items match your search.")).toBeInTheDocument()
		await userEvent.click(
			within(screen.getByText("No items match your search.").parentElement!).getByRole("button", {
				name: "Clear filters",
			})
		)
		expect(await screen.findByText("3 items")).toBeInTheDocument()
	})

	it("puts a server 400 under the field it names", async () => {
		signIn(borrower)
		server.use(
			http.get("/api/items", ({ request }) =>
				new URL(request.url).searchParams.get("freeTo")
					? HttpResponse.json(
							{
								error: {
									code: "VALIDATION_ERROR",
									message: "The request is invalid.",
									details: [{ field: "freeTo", message: "A loan can be at most 14 days." }],
								},
							},
							{ status: 400 }
						)
					: HttpResponse.json([scope])
			)
		)
		renderAt(`/items?from=${from}&to=${plusDays(30)}`)

		expect(await screen.findByText("A loan can be at most 14 days.")).toBeInTheDocument()
		expect(screen.getByLabelText("Free to")).toHaveAccessibleDescription("A loan can be at most 14 days.")
		expect(screen.queryByRole("alert")).not.toBeInTheDocument()
	})
})
