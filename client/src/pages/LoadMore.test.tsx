import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"

import { borrower, custodian, renderApp } from "../test/render"
import { server } from "../test/server"

// TEST-155 (AC-133, F-04 v0.3): the unfiltered list arrives a page at a time, and Load more fetches the next one.
const request = (n: number) => ({
	id: `r${n}`,
	status: "RETURNED",
	item: { id: `i${n}`, assetTag: `CPE-${String(n).padStart(4, "0")}`, name: `Item number ${n}` },
	borrower: { id: "u1", displayName: "Borrower One" },
	startDate: "2026-11-20",
	dueDate: "2026-11-22",
	purpose: `Purpose ${n}`,
	rejectionReason: null,
	decidedBy: null,
	decidedAt: null,
	createdAt: "2026-11-12T07:05:00.000Z",
})
const first = [request(1), request(2)]
const second = [request(3)]

type Second = () => Response | Promise<Response>

/** The first page carries `X-Next-Cursor: c1`; a call with `before=c1` gets `next`. */
function pages(user: typeof borrower | typeof custodian, next: Second = () => HttpResponse.json(second)) {
	sessionStorage.setItem("token", "t")
	const befores: (string | null)[] = []
	server.use(
		http.get("/api/auth/me", () => HttpResponse.json({ user })),
		http.get("/api/requests", ({ request }) => {
			const before = new URL(request.url).searchParams.get("before")
			befores.push(before)
			return before === null ? HttpResponse.json(first, { headers: { "X-Next-Cursor": "c1" } }) : next()
		})
	)
	return befores
}

const rows = () => screen.getAllByRole("listitem")

describe.each([
	["My requests", borrower, "/my-requests"],
	["the Custodian's All tab", custodian, "/requests?tab=all"],
] as const)("Load more on %s (TEST-155, AC-133)", (_name, user, path) => {
	it("appends the next page below the first and then goes away", async () => {
		const befores = pages(user)
		renderApp(path)
		expect(await screen.findByText("Item number 2")).toBeInTheDocument()
		expect(rows()).toHaveLength(2)

		await userEvent.click(screen.getByRole("button", { name: "Load more" }))

		expect(await screen.findByText("Item number 3")).toBeInTheDocument()
		expect(rows()).toHaveLength(3)
		expect(within(rows()[0]).getByText("Item number 1")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument()
		expect(befores).toEqual([null, "c1"])
	})

	it("keeps the loaded rows when the next page fails, and tries again on request", async () => {
		let calls = 0
		pages(user, () =>
			++calls === 1
				? HttpResponse.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 })
				: HttpResponse.json(second)
		)
		renderApp(path)
		await screen.findByText("Item number 2")

		await userEvent.click(screen.getByRole("button", { name: "Load more" }))

		expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more requests.")
		expect(rows()).toHaveLength(2)

		await userEvent.click(screen.getByRole("button", { name: "Try again" }))

		expect(await screen.findByText("Item number 3")).toBeInTheDocument()
		expect(rows()).toHaveLength(3)
		expect(screen.queryByRole("alert")).not.toBeInTheDocument()
	})

	it("shows no button when the response has no cursor", async () => {
		sessionStorage.setItem("token", "t")
		server.use(
			http.get("/api/auth/me", () => HttpResponse.json({ user })),
			http.get("/api/requests", () => HttpResponse.json(first))
		)
		renderApp(path)
		await screen.findByText("Item number 2")
		expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument()
	})
})
