import { type FormEvent, useState } from "react"

import { ApiError, api } from "../api/client"
import { inclusiveDays } from "../api/requests"
import { border, describedBy, FieldError, input } from "../components/form"
import { Alert, buttonClass } from "../components/states"
import { Toast } from "../components/Toast"
import { useToast } from "../components/useToast"

const MAX_DAYS = 366

type Field = "from" | "to"
type FieldErrors = Partial<Record<Field, string>>

/** F-14 §2, with the server's messages. The server checks again and decides. */
function validate(from: string, to: string): FieldErrors {
	const errors: FieldErrors = {}
	if (!from) errors.from = "From is required."
	if (!to) errors.to = "To is required."
	else if (from && to < from) errors.to = "To must be on or after From."
	else if (from && inclusiveDays(from, to) > MAX_DAYS) errors.to = `The range can be at most ${MAX_DAYS} days.`
	return errors
}

/**
 * A link cannot send the Bearer token, so the file is fetched and handed to the browser as an object URL (F-14 §1).
 * The anchor is attached while it is clicked, and the URL is revoked later: Firefox and Safari can start the download
 * after click() returns.
 */
function save(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	document.body.append(a)
	a.click()
	a.remove()
	setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** F-14 (FR-21): a Custodian downloads every request whose loan period touches a date range, as CSV. */
export function Reports() {
	const [from, setFrom] = useState("")
	const [to, setTo] = useState("")
	const [errors, setErrors] = useState<FieldErrors>({})
	const [serverError, setServerError] = useState("")
	const [busy, setBusy] = useState(false)
	const [toast, showToast] = useToast()

	async function download(e: FormEvent) {
		e.preventDefault()
		setServerError("")
		const local = validate(from, to)
		setErrors(local)
		if (Object.keys(local).length > 0) return

		setBusy(true)
		try {
			const query = new URLSearchParams({ from, to })
			save(await api<Blob>(`/reports/requests.csv?${query}`, { as: "blob" }), `loans_${from}_${to}.csv`)
			showToast("Report downloaded")
		} catch (err) {
			const fieldErrors: FieldErrors = {}
			if (err instanceof ApiError)
				for (const d of err.details) if (d.field === "from" || d.field === "to") fieldErrors[d.field] ??= d.message
			if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors)
			else setServerError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.")
		} finally {
			setBusy(false)
		}
	}

	const dateField = (id: Field, label: string, value: string, onChange: (v: string) => void) => (
		<div className="flex flex-col gap-1">
			<label htmlFor={id} className="text-sm font-medium">
				{label}
			</label>
			<input
				id={id}
				type="date"
				required
				value={value}
				onChange={(e) => onChange(e.target.value)}
				aria-invalid={!!errors[id]}
				aria-describedby={describedBy(id, errors[id])}
				className={`${input} ${border(errors[id])}`}
			/>
			<FieldError id={`${id}-error`} message={errors[id]} />
		</div>
	)

	return (
		<div>
			<h1 className="text-[22px] leading-[30px] font-semibold md:text-[28px] md:leading-9">Reports</h1>
			<p className="mt-1 text-secondary">
				Every request whose loan period touches the range, in any status, as a CSV file.
			</p>

			<form onSubmit={download} noValidate className="mt-4 flex max-w-xl flex-col gap-4 md:mt-6">
				{serverError && <Alert kind="error">{serverError}</Alert>}
				<div className="grid gap-4 sm:grid-cols-2">
					{dateField("from", "From", from, setFrom)}
					{dateField("to", "To", to, setTo)}
				</div>
				<button type="submit" disabled={busy} className={`${buttonClass()} self-start`}>
					{busy ? "Preparing…" : "Download CSV"}
				</button>
			</form>
			<Toast message={toast} />
		</div>
	)
}
