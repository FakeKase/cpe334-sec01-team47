import { useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router"

import type { Category, ItemSummary } from "../api/catalog"
import { dayMonth, formatDate, today } from "../api/requests"
import { useApi } from "../api/useApi"
import { useAuth } from "../auth/AuthContext"
import { border, describedBy, FieldError, input } from "../components/form"
import { buttonClass, EmptyState, ErrorState, LoadingState } from "../components/states"
import { StatusBadge } from "../components/StatusBadge"

const SEARCH_DELAY_MS = 300
const BOTH_DATES = "Choose both dates."

/** "6 items free from 1 Dec to 3 Dec 2026"; across a year both dates carry it. */
const periodText = (from: string, to: string) =>
	`free from ${from.slice(0, 4) === to.slice(0, 4) ? dayMonth(from) : formatDate(from)} to ${formatDate(to)}`

/** F-02 list, with the F-11 search, free-period and category filters held in the URL. */
export function Catalog() {
	const { user } = useAuth()
	const [params, setParams] = useSearchParams()
	const q = params.get("q") ?? ""
	const categoryId = params.get("category") ?? ""
	const freeFrom = params.get("from") ?? ""
	const freeTo = params.get("to") ?? ""

	/** Changes the URL filters in place, so Back leaves the page instead of stepping through every key. */
	const update = (changes: Record<string, string>) =>
		setParams(
			(prev) => {
				const next = new URLSearchParams(prev)
				for (const [k, v] of Object.entries(changes)) {
					if (v) next.set(k, v)
					else next.delete(k)
				}
				return next
			},
			{ replace: true }
		)

	// Search: the field updates at once, the URL (and so the request) 300 ms after the last key.
	const [text, setText] = useState(q)
	const pushed = useRef(q)
	useEffect(() => {
		if (q !== pushed.current) {
			pushed.current = q
			setText(q)
		}
	}, [q])
	useEffect(() => {
		if (text.trim() === pushed.current) return
		const timer = setTimeout(() => {
			pushed.current = text.trim()
			update({ q: text.trim() })
		}, SEARCH_DELAY_MS)
		return () => clearTimeout(timer)
		// eslint-disable-next-line react-hooks/exhaustive-deps -- `update` is stable in effect; only typing restarts the timer
	}, [text])

	// Dates: only a pair goes to the URL. A single date stays in its field with an error, and the URL (so the list)
	// has no period. `pushedDates` keeps the URL effect from wiping a date the user just picked.
	const [from, setFrom] = useState(freeFrom)
	const [to, setTo] = useState(freeTo)
	const pushedDates = useRef(`${freeFrom}/${freeTo}`)
	useEffect(() => {
		if (`${freeFrom}/${freeTo}` === pushedDates.current) return
		pushedDates.current = `${freeFrom}/${freeTo}`
		setFrom(freeFrom)
		setTo(freeTo)
	}, [freeFrom, freeTo])
	const changeDates = (nextFrom: string, nextTo: string) => {
		setFrom(nextFrom)
		setTo(nextTo)
		const pair = nextFrom && nextTo ? { from: nextFrom, to: nextTo } : { from: "", to: "" }
		pushedDates.current = `${pair.from}/${pair.to}`
		update(pair)
	}

	const query = new URLSearchParams()
	if (q) query.set("q", q)
	if (categoryId) query.set("categoryId", categoryId)
	if (freeFrom && freeTo) {
		query.set("freeFrom", freeFrom)
		query.set("freeTo", freeTo)
	}
	const categories = useApi<Category[]>("/categories")
	const items = useApi<ItemSummary[]>(query.size ? `/items?${query}` : "/items")

	const serverErrors =
		items.state.status === "error" && items.state.error.status === 400
			? Object.fromEntries(items.state.error.details.map((d) => [d.field, d.message]))
			: {}
	const errors: Record<string, string | undefined> = {
		q: serverErrors.q,
		freeFrom: from && !to ? undefined : !from && to ? BOTH_DATES : serverErrors.freeFrom,
		freeTo: from && !to ? BOTH_DATES : !from && to ? undefined : serverErrors.freeTo,
	}

	const filtered = !!(q || text || categoryId || from || to)
	const clear = () => {
		pushed.current = ""
		pushedDates.current = "/"
		setText("")
		setFrom("")
		setTo("")
		update({ q: "", category: "", from: "", to: "" })
	}
	const clearButton = filtered && (
		<button type="button" onClick={clear} className={buttonClass("secondary")}>
			Clear filters
		</button>
	)
	const period = freeFrom && freeTo

	return (
		<div>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="text-2xl font-semibold">Catalog</h1>
				{user?.role === "CUSTODIAN" && (
					<Link to="/manage/items/new" className={buttonClass()}>
						Add item
					</Link>
				)}
			</div>

			<div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor="search" className="text-sm font-medium">
						Search
					</label>
					<input
						id="search"
						type="search"
						value={text}
						maxLength={100}
						placeholder="Name or asset tag"
						onChange={(e) => setText(e.target.value)}
						aria-invalid={!!errors.q}
						aria-describedby={describedBy("search", errors.q)}
						className={`${input} ${border(errors.q)}`}
					/>
					<FieldError id="search-error" message={errors.q} />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor="freeFrom" className="text-sm font-medium">
						Free from
					</label>
					<input
						id="freeFrom"
						type="date"
						min={today()}
						value={from}
						onChange={(e) => changeDates(e.target.value, to)}
						aria-invalid={!!errors.freeFrom}
						aria-describedby={describedBy("freeFrom", errors.freeFrom)}
						className={`${input} ${border(errors.freeFrom)}`}
					/>
					<FieldError id="freeFrom-error" message={errors.freeFrom} />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor="freeTo" className="text-sm font-medium">
						Free to
					</label>
					<input
						id="freeTo"
						type="date"
						min={from || today()}
						value={to}
						onChange={(e) => changeDates(from, e.target.value)}
						aria-invalid={!!errors.freeTo}
						aria-describedby={describedBy("freeTo", errors.freeTo)}
						className={`${input} ${border(errors.freeTo)}`}
					/>
					<FieldError id="freeTo-error" message={errors.freeTo} />
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor="category" className="text-sm font-medium">
						Category
					</label>
					<select
						id="category"
						value={categoryId}
						onChange={(e) => update({ category: e.target.value })}
						disabled={categories.state.status !== "ok"}
						className="min-h-11 w-full rounded-lg border border-line-strong bg-page px-3 text-fg">
						<option value="">All categories</option>
						{categories.state.status === "ok" &&
							categories.state.data.map((c) => (
								<option key={c.id} value={c.id}>
									{c.name}
								</option>
							))}
					</select>
				</div>
			</div>
			{clearButton && <div className="mt-3">{clearButton}</div>}

			{items.state.status === "loading" && <LoadingState message="Loading items…" />}
			{items.state.status === "error" && items.state.error.status !== 400 && <ErrorState onRetry={items.retry} />}
			{items.state.status === "ok" &&
				(items.state.data.length === 0 ? (
					<EmptyState title={q || period ? "No items match your search." : "No items in this category."}>
						{clearButton}
					</EmptyState>
				) : (
					<>
						<p className="mt-4 text-sm text-secondary" aria-live="polite">
							{items.state.data.length} {items.state.data.length === 1 ? "item" : "items"}
							{period && ` ${periodText(freeFrom, freeTo)}`}
						</p>
						<ul className="mt-2 flex flex-col gap-3">
							{items.state.data.map((item) => (
								<li
									key={item.id}
									className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4">
									<div className="min-w-0 flex-1">
										<p className="font-medium">{item.name}</p>
										<p className="text-sm text-muted">
											{item.assetTag} · {item.category.name}
										</p>
									</div>
									{/* "Available today" describes today, not the chosen period (F-11 §6). */}
									{!period && <StatusBadge item={item} />}
									<Link
										to={`/items/${item.id}`}
										aria-label={`View ${item.name}`}
										className="inline-flex min-h-11 items-center rounded-lg border border-line-strong px-4 font-medium">
										View
									</Link>
								</li>
							))}
						</ul>
					</>
				))}
		</div>
	)
}
