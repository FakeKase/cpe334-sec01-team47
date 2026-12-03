import { describe, expect, it } from "vitest"

import { toCsv } from "../../src/domain/csv"

const BOM = "﻿"
/** One row written alone, without the BOM. */
const row = (...fields: (string | null)[]) => toCsv([fields]).slice(BOM.length)

describe("the CSV writer (TEST-126, AC-108, AC-109)", () => {
	it("starts the file with a byte order mark and ends every row with CRLF", () => {
		expect(
			toCsv([
				["a", "b"],
				["c", "d"],
			])
		).toBe(`${BOM}a,b\r\nc,d\r\n`)
		expect(toCsv([])).toBe(BOM)
	})

	it("quotes a field with a comma, a double quote, CR or LF, and doubles the quotes inside", () => {
		expect(row("a,b")).toBe('"a,b"\r\n')
		expect(row('say "hi"')).toBe('"say ""hi"""\r\n')
		expect(row("line 1\nline 2")).toBe('"line 1\nline 2"\r\n')
		expect(row("line 1\rline 2")).toBe('"line 1\rline 2"\r\n')
	})

	it("writes Thai text, an empty string and plain text as they are, and null as an empty field", () => {
		expect(row("ยืมไปทำแล็บ", "", null, "plain")).toBe("ยืมไปทำแล็บ,,,plain\r\n")
	})

	it("puts a single quote in front of a field a spreadsheet would run as a formula", () => {
		expect(row("=1+1", "+cmd", "-2", "@SUM(A1)", "plain")).toBe("'=1+1,'+cmd,'-2,'@SUM(A1),plain\r\n")
		expect(row("\tcmd")).toBe("'\tcmd\r\n")
		expect(row("\rcmd")).toBe('"\'\rcmd"\r\n')
		expect(row('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"\r\n')
	})
})
