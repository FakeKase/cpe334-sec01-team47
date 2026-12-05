import type { More } from "../api/useApi"
import { buttonClass } from "./states"

/** F-04 v0.3: fetches the next page of a paged request list. Absent on the last page. */
export function LoadMore({ more }: { more: More }) {
	if (!more.available) return null
	return (
		<div className="mt-4 flex flex-col items-center gap-2">
			{more.failed && (
				<p role="alert" className="text-sm text-error-fg">
					Could not load more requests.
				</p>
			)}
			<button type="button" className={buttonClass("secondary")} disabled={more.loading} onClick={more.load}>
				{more.loading ? "Loading…" : more.failed ? "Try again" : "Load more"}
			</button>
		</div>
	)
}
