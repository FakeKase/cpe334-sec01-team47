/** A spreadsheet runs a cell that starts with one of these as a formula (F-14 §2, formula guard). */
const FORMULA_START = /^[=+\-@\t\r]/
/** RFC 4180: a field with one of these is quoted. */
const NEEDS_QUOTES = /[",\r\n]/

function field(value: string | null): string {
	if (value === null) return ""
	const safe = FORMULA_START.test(value) ? `'${value}` : value
	return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** F-14 §2: UTF-8 with a byte order mark (so Excel reads Thai text), and every row ends with CRLF. */
export const toCsv = (rows: (string | null)[][]) => `﻿${rows.map((r) => `${r.map(field).join(",")}\r\n`).join("")}`
