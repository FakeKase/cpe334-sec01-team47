/** Response shapes of F-02 (docs/sprints/sprint-1/F-02-catalog.md §4). */
export type Category = { id: string; name: string }

export type ItemStatus = "ACTIVE" | "MAINTENANCE" | "RETIRED"

export type ItemSummary = {
	id: string
	assetTag: string
	name: string
	status: ItemStatus
	availableToday: boolean
	category: Category
}

export type CommittedPeriod = {
	startDate: string
	dueDate: string
	status: "APPROVED" | "CHECKED_OUT"
	/** A CHECKED_OUT loan past its due date; it still holds the item (F-08). */
	overdue: boolean
	/** Present only for Custodians. */
	borrower?: { displayName: string }
}

export type ItemDetail = ItemSummary & {
	description: string | null
	location: string | null
	committedPeriods: CommittedPeriod[]
}

export const availability = (item: Pick<ItemSummary, "status" | "availableToday">) =>
	item.status === "RETIRED"
		? { label: "Retired", tone: "bg-subtle text-secondary border-line-strong" }
		: item.status === "MAINTENANCE"
			? { label: "Under maintenance", tone: "bg-error-bg text-error-fg border-error-border" }
			: item.availableToday
				? { label: "Available today", tone: "bg-info-bg text-info-fg border-info-border" }
				: { label: "Booked today", tone: "bg-surface text-muted border-line-strong" }

type Person = { id: string; displayName: string }

/** One loan in an item's history: a request that was handed over (F-12 §4). The return fields are null while it is out. */
export type Loan = {
	requestId: string
	status: "CHECKED_OUT" | "RETURNED"
	/** A CHECKED_OUT loan past its due date (F-08), derived by the server. */
	overdue: boolean
	borrower: Person
	startDate: string
	dueDate: string
	purpose: string
	checkedOutBy: Person
	checkedOutAt: string
	returnedTo: Person | null
	returnedAt: string | null
	returnCondition: "GOOD" | "DAMAGED" | null
	returnNote: string | null
}
