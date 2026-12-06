import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay, http, HttpResponse } from "msw"
import { afterEach, beforeEach, vi } from "vitest"

import { borrower, custodian, renderApp } from "../test/render"
import { server } from "../test/server"

const CSV = "﻿requestId,assetTag\r\nr1,CPE-0001\r\n"

/** Every report call's query string, so the test can check what was sent. */
let calls: URLSearchParams[] = []
let downloads: { download: string; href: string; attached: boolean }[] = []
let blobs: Blob[] = []

function signIn(user: typeof borrower | typeof custodian, respond: () => Response | Promise<Response>) {
	sessionStorage.setItem("token", "t")
	server.use(
		http.get("/api/auth/me", () => HttpResponse.json({ user })),
		http.get("/api/reports/requests.csv", ({ request }) => {
			calls.push(new URL(request.url).searchParams)
			return respond()
		})
	)
}

const csv = async () => {
	await delay(30)
	return new HttpResponse(CSV, { headers: { "Content-Type": "text/csv; charset=utf-8" } })
}

const choose = (from: string, to: string) => {
	fireEvent.change(screen.getByLabelText("From"), { target: { value: from } })
	fireEvent.change(screen.getByLabelText("To"), { target: { value: to } })
}

beforeEach(() => {
	calls = []
	downloads = []
	blobs = []
	// jsdom has no object URLs and does not follow links; record what the page would save instead.
	URL.createObjectURL = vi.fn((blob: Blob) => {
		blobs.push(blob)
		return "blob:report"
	})
	URL.revokeObjectURL = vi.fn()
	vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
		downloads.push({ download: this.download, href: this.href, attached: this.isConnected })
	})
})
afterEach(() => vi.restoreAllMocks())

describe("Reports (F-14, TEST-133, AC-112)", () => {
	it("downloads the CSV for the two dates, with the button disabled meanwhile, and shows the toast", async () => {
		// The response is held until the busy button has been checked: with a timed delay it could arrive first.
		let release = () => {}
		const held = new Promise<void>((resolve) => (release = resolve))
		signIn(custodian, () => held.then(csv))
		renderApp("/reports")
		expect(await screen.findByRole("heading", { name: "Reports" })).toBeInTheDocument()
		expect(screen.getAllByRole("link", { name: "Reports" }).length).toBeGreaterThan(0)

		choose("2026-11-01", "2026-11-30")
		const timers = vi.spyOn(globalThis, "setTimeout")
		await userEvent.click(screen.getByRole("button", { name: "Download CSV" }))

		expect(await screen.findByRole("button", { name: "Preparing…" })).toBeDisabled()
		release()
		expect(await screen.findByText("Report downloaded")).toBeInTheDocument()
		expect(calls).toHaveLength(1)
		expect(Object.fromEntries(calls[0])).toEqual({ from: "2026-11-01", to: "2026-11-30" })
		// Attached while clicked: Firefox ignores a click on a detached anchor (review of #79).
		expect(downloads).toEqual([{ download: "loans_2026-11-01_2026-11-30.csv", href: "blob:report", attached: true }])
		expect(document.querySelector("a[download]")).toBeNull()
		// Compared as plain arrays: jsdom's Uint8Array is not the same class as Node's.
		expect(Array.from(new Uint8Array(await blobs[0].arrayBuffer()))).toEqual(Array.from(new TextEncoder().encode(CSV)))
		// Revoked later, not right after click(): the browser may read the URL after click() returns.
		expect(URL.revokeObjectURL).not.toHaveBeenCalled()
		const revoke = timers.mock.calls.find(([, ms]) => ms === 60_000)
		expect(revoke).toBeDefined()
		;(revoke![0] as () => void)()
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report")
		expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled()
	})

	it("a server error shows its message and keeps the dates", async () => {
		signIn(custodian, () =>
			HttpResponse.json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } }, { status: 500 })
		)
		renderApp("/reports")
		await screen.findByRole("heading", { name: "Reports" })

		choose("2026-11-01", "2026-11-30")
		await userEvent.click(screen.getByRole("button", { name: "Download CSV" }))

		expect(await screen.findByText("Something went wrong.")).toBeInTheDocument()
		expect(screen.getByLabelText("From")).toHaveValue("2026-11-01")
		expect(screen.getByLabelText("To")).toHaveValue("2026-11-30")
		expect(downloads).toEqual([])
		expect(screen.queryByText("Report downloaded")).not.toBeInTheDocument()
	})

	it("a 400 puts the server's message under its field and keeps the dates", async () => {
		signIn(custodian, () =>
			HttpResponse.json(
				{
					error: {
						code: "VALIDATION_ERROR",
						message: "The request is invalid.",
						details: [{ field: "to", message: "The range can be at most 366 days." }],
					},
				},
				{ status: 400 }
			)
		)
		renderApp("/reports")
		await screen.findByRole("heading", { name: "Reports" })

		choose("2026-01-01", "2026-12-31")
		await userEvent.click(screen.getByRole("button", { name: "Download CSV" }))

		expect(await screen.findByText("The range can be at most 366 days.")).toBeInTheDocument()
		expect(screen.getByLabelText("To")).toHaveAttribute("aria-invalid", "true")
		expect(screen.getByLabelText("From")).toHaveValue("2026-01-01")
	})

	it("checks the dates on the page first, with the messages of §2, and sends nothing", async () => {
		signIn(custodian, csv)
		renderApp("/reports")
		await screen.findByRole("heading", { name: "Reports" })
		const download = screen.getByRole("button", { name: "Download CSV" })

		await userEvent.click(download)
		expect(screen.getByText("From is required.")).toBeInTheDocument()
		expect(screen.getByText("To is required.")).toBeInTheDocument()

		choose("2026-11-20", "2026-11-19")
		await userEvent.click(download)
		expect(screen.getByText("To must be on or after From.")).toBeInTheDocument()

		choose("2026-11-15", "2027-11-16")
		await userEvent.click(download)
		expect(screen.getByText("The range can be at most 366 days.")).toBeInTheDocument()

		expect(calls).toHaveLength(0)
	})

	it("a Borrower has no Reports link, gets the not-allowed page, and no report is requested", async () => {
		signIn(borrower, csv)
		renderApp("/reports")
		expect(await screen.findByText("You are not allowed to do this")).toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument()
		expect(calls).toHaveLength(0)
	})
})
