import { z } from "zod"

import type { ErrorDetail } from "../errors"
import { validateLoanPeriod } from "./loanPeriod"

export const MAX_SEARCH_LENGTH = 100

export type ItemSearchInput = { q?: string; freeFrom?: string; freeTo?: string }
export type ItemSearch = { q?: string; period?: { from: string; to: string } }

const isDate = (v: string) => z.iso.date().safeParse(v).success

/**
 * F-11 §2. Returns the cleaned filters, or the first failing rule. The period rules are BR-01's
 * `validateLoanPeriod`, so the filter only answers questions a request could also ask.
 */
export function parseItemSearch(
	input: ItemSearchInput,
	today: string
): { search: ItemSearch; errors: [] } | { errors: ErrorDetail[] } {
	const q = input.q?.trim() || undefined
	if (q && q.length > MAX_SEARCH_LENGTH)
		return { errors: [{ field: "q", message: `Search can be at most ${MAX_SEARCH_LENGTH} characters.` }] }

	const { freeFrom, freeTo } = input
	if (!freeFrom && !freeTo) return { search: { q }, errors: [] }
	if (!freeFrom) return { errors: [{ field: "freeFrom", message: "Choose both dates." }] }
	if (!freeTo) return { errors: [{ field: "freeTo", message: "Choose both dates." }] }
	if (!isDate(freeFrom)) return { errors: [{ field: "freeFrom", message: "Enter a valid date." }] }
	if (!isDate(freeTo)) return { errors: [{ field: "freeTo", message: "Enter a valid date." }] }

	const period = validateLoanPeriod(freeFrom, freeTo, today)
	if (period.length)
		return {
			errors: period.map((e) => ({ ...e, field: e.field === "startDate" ? "freeFrom" : "freeTo" })),
		}
	return { search: { q, period: { from: freeFrom, to: freeTo } }, errors: [] }
}
