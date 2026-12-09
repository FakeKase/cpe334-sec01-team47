import { useCallback, useEffect, useState } from "react"

import { api, type ApiError } from "./client"

type Result<T> = { status: "ok"; data: T } | { status: "error"; error: ApiError }
type State<T> = { status: "loading" } | Result<T>

/** GET `path` and reload when it changes. A result is only shown for the request that produced it.
 * `null` sends nothing and stays loading, for data a page only needs in some states. */
export function useApi<T>(path: string | null) {
	const [attempt, setAttempt] = useState(0)
	const key = `${attempt}:${path}`
	const [result, setResult] = useState<(Result<T> & { key: string }) | null>(null)

	useEffect(() => {
		if (path === null) return
		let ignore = false
		api<T>(path).then(
			(data) => !ignore && setResult({ key, status: "ok", data }),
			(error: ApiError) => !ignore && setResult({ key, status: "error", error })
		)
		return () => {
			ignore = true
		}
	}, [path, key])

	const retry = useCallback(() => setAttempt((n) => n + 1), [])
	const state: State<T> = result?.key === key ? result : { status: "loading" }
	return { state, retry }
}

export type More = { available: boolean; loading: boolean; failed: boolean; load: () => void }

type Paged<T> = { key: string; data: T[]; next?: string; loading: boolean; failed: boolean }

const withBefore = (path: string, cursor: string) =>
	`${path}${path.includes("?") ? "&" : "?"}before=${encodeURIComponent(cursor)}`

/** Like `useApi` for a list the server pages (F-04 v0.3): the first page loads with `path`, and `more.load()` appends the
 * page that `X-Next-Cursor` points to. A list without that header has nothing more. A failed page keeps the rows
 * already loaded (`more.failed`), and loading again retries it. */
export function usePagedApi<T>(path: string) {
	const [attempt, setAttempt] = useState(0)
	const key = `${attempt}:${path}`
	const [result, setResult] = useState<
		({ status: "ok" } & Paged<T>) | { status: "error"; key: string; error: ApiError } | null
	>(null)

	useEffect(() => {
		let ignore = false
		let next: string | undefined
		api<T[]>(path, { onResponse: (res) => (next = res.headers.get("X-Next-Cursor") ?? undefined) }).then(
			(data) => !ignore && setResult({ key, status: "ok", data, next, loading: false, failed: false }),
			(error: ApiError) => !ignore && setResult({ key, status: "error", error })
		)
		return () => {
			ignore = true
		}
	}, [path, key])

	const current = result?.key === key ? result : null
	const load = useCallback(() => {
		if (current?.status !== "ok" || !current.next || current.loading) return
		const cursor = current.next
		setResult({ ...current, loading: true, failed: false })
		let next: string | undefined
		api<T[]>(withBefore(path, cursor), {
			onResponse: (res) => (next = res.headers.get("X-Next-Cursor") ?? undefined),
		}).then(
			(page) =>
				setResult((r) =>
					r?.key === key && r.status === "ok" ? { ...r, data: [...r.data, ...page], next, loading: false } : r
				),
			() => setResult((r) => (r?.key === key && r.status === "ok" ? { ...r, loading: false, failed: true } : r))
		)
	}, [current, path, key])

	const retry = useCallback(() => setAttempt((n) => n + 1), [])
	const state: State<T[]> = current
		? current.status === "ok"
			? { status: "ok", data: current.data }
			: current
		: { status: "loading" }
	const more: More = {
		available: current?.status === "ok" && current.next !== undefined,
		loading: current?.status === "ok" && current.loading,
		failed: current?.status === "ok" && current.failed,
		load,
	}
	return { state, retry, more }
}
