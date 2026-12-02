import { z } from "zod"

import type { ErrorDetail } from "../errors"

export const MAX_REPORT_DAYS = 366

const isDate = (v: string) => z.iso.date().safeParse(v).success
const dayNumber = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / 86_400_000

/** F-14 §2. Each field's own problem first; the order and the length only once both dates are valid. */
export function reportRangeErrors(from?: string, to?: string): ErrorDetail[] {
	const errors: ErrorDetail[] = []
	if (!from) errors.push({ field: "from", message: "From is required." })
	else if (!isDate(from)) errors.push({ field: "from", message: "Enter a valid date." })
	if (!to) errors.push({ field: "to", message: "To is required." })
	else if (!isDate(to)) errors.push({ field: "to", message: "Enter a valid date." })
	if (errors.length) return errors

	if (to! < from!) return [{ field: "to", message: "To must be on or after From." }]
	// Both ends count, as for a loan period (BR-01).
	if (dayNumber(to!) - dayNumber(from!) + 1 > MAX_REPORT_DAYS)
		return [{ field: "to", message: `The range can be at most ${MAX_REPORT_DAYS} days.` }]
	return []
}
