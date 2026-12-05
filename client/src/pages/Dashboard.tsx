import { Link } from "react-router"

import { formatDate } from "../api/requests"
import { useApi } from "../api/useApi"
import { card } from "../components/RequestRow"
import { ErrorState, LoadingState } from "../components/states"

type Counts = {
	date: string
	pendingRequests: number
	checkoutsDueToday: number
	loansDueToday: number
	overdueLoans: number
	itemsInMaintenance: number
}

const cards: { key: Exclude<keyof Counts, "date">; label: string; to: string }[] = [
	{ key: "pendingRequests", label: "Pending requests", to: "/requests?tab=pending" },
	{ key: "checkoutsDueToday", label: "Checkouts due today", to: "/requests?tab=approved" },
	{ key: "loansDueToday", label: "Loans due today", to: "/requests?tab=checked-out" },
	{ key: "overdueLoans", label: "Overdue loans", to: "/overdue" },
	{ key: "itemsInMaintenance", label: "Items in maintenance", to: "/manage/items" },
]

/** F-13 (FR-20): today's counts for the Custodian, each a link to the list behind it. */
export function Dashboard() {
	const { state, retry } = useApi<Counts>("/dashboard")

	return (
		<div>
			<h1 className="text-[22px] leading-[30px] font-semibold md:text-[28px] md:leading-9">Dashboard</h1>
			{state.status === "ok" && <p className="mt-1 text-secondary">Today, {formatDate(state.data.date)}</p>}

			<div className="mt-4 md:mt-6">
				{state.status === "loading" && (
					<div className={card}>
						<LoadingState message="Loading dashboard…" />
					</div>
				)}
				{state.status === "error" && <ErrorState onRetry={retry} />}
				{state.status === "ok" && (
					<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{cards.map((c) => (
							<li key={c.key}>
								<Link
									to={c.to}
									aria-label={`${c.label}: ${state.data[c.key]}`}
									className={`${card} flex h-full flex-col-reverse justify-end gap-1 p-4 hover:border-line-strong md:px-5`}>
									<span className="text-secondary">{c.label}</span>{" "}
									<span className="text-[28px] leading-9 font-semibold">{state.data[c.key]}</span>
								</Link>
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	)
}
