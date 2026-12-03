import { useId } from "react"

import type { Loan } from "../api/catalog"
import { formatPeriod, formatTimestamp, requestStatus } from "../api/requests"
import { useApi } from "../api/useApi"
import { card, OverdueBadge } from "./RequestRow"
import { ErrorState, LoadingState } from "./states"

const badge = "inline-block rounded-full px-2 py-0.5 text-xs font-medium"
const condition = {
	GOOD: { label: "Good", tone: "bg-success-bg text-fg" },
	DAMAGED: { label: "Damaged", tone: "bg-badge-error-bg text-error-fg" },
}

/** F-12: every hand-over of the item, newest first. Rendered for Custodians only, so a Borrower never sends the request. */
export function LoanHistory({ itemId }: { itemId: string }) {
	const headingId = useId()
	const { state, retry } = useApi<Loan[]>(`/items/${encodeURIComponent(itemId)}/history`)

	return (
		<section aria-labelledby={headingId} className="mt-6">
			<h2 id={headingId} className="text-lg font-semibold">
				Loan history
			</h2>
			{state.status === "loading" ? (
				<LoadingState message="Loading history…" />
			) : state.status === "error" ? (
				<ErrorState onRetry={retry} />
			) : state.data.length === 0 ? (
				<p className="mt-2 text-muted">This item has never been lent.</p>
			) : (
				<ul className="mt-2 flex flex-col gap-2">
					{state.data.map((l) => (
						<LoanRow key={l.requestId} loan={l} />
					))}
				</ul>
			)}
		</section>
	)
}

function LoanRow({ loan: l }: { loan: Loan }) {
	const returned = l.returnCondition && condition[l.returnCondition]
	return (
		<li className={`${card} flex flex-col gap-1 p-4`}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<p className="font-medium">{l.borrower.displayName}</p>
				<p className="text-sm font-medium">{formatPeriod(l.startDate, l.dueDate)}</p>
				<div className="flex flex-wrap gap-1">
					{returned ? (
						<span className={`${badge} ${returned.tone}`}>{returned.label}</span>
					) : (
						<span className={`${badge} ${requestStatus.CHECKED_OUT.tone}`}>{requestStatus.CHECKED_OUT.label}</span>
					)}
					{l.overdue && <OverdueBadge />}
				</div>
			</div>
			<p className="text-sm text-muted">
				Handed over {formatTimestamp(l.checkedOutAt)} by {l.checkedOutBy.displayName}
			</p>
			{l.returnedAt && (
				<p className="text-sm text-muted">
					Returned {formatTimestamp(l.returnedAt)}
					{l.returnedTo && ` by ${l.returnedTo.displayName}`}
				</p>
			)}
			{l.returnNote && <p className="text-sm text-secondary">Note: {l.returnNote}</p>}
		</li>
	)
}
