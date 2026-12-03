import { z } from "zod"

import type { ErrorDetail } from "../errors"
import { inclusiveDays } from "./loanPeriod"

export const MAX_REPORT_DAYS = 366

const isDate = (v: unknown): v is string => typeof v === "string" && z.iso.date().safeParse(v).success

/**
 * F-14 §2. Each field's own problem first; the order and the length only once both dates are valid. The values come
 * straight from the query string, so a repeated key (an array) is "Enter a valid date." like any other bad value.
 */
export function reportRangeErrors(from: unknown, to: unknown): ErrorDetail[] {
	const errors: ErrorDetail[] = []
	if (from === undefined || from === "") errors.push({ field: "from", message: "From is required." })
	else if (!isDate(from)) errors.push({ field: "from", message: "Enter a valid date." })
	if (to === undefined || to === "") errors.push({ field: "to", message: "To is required." })
	else if (!isDate(to)) errors.push({ field: "to", message: "Enter a valid date." })
	if (errors.length) return errors

	const [start, end] = [from as string, to as string]
	if (end < start) return [{ field: "to", message: "To must be on or after From." }]
	if (inclusiveDays(start, end) > MAX_REPORT_DAYS)
		return [{ field: "to", message: `The range can be at most ${MAX_REPORT_DAYS} days.` }]
	return []
}
