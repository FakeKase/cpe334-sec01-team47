import { isUuid } from "../uuid"

/** F-04 v0.3: the cursor of the paged request list names the last request of the page, opaque to the client. */
export const encodeCursor = (id: string) => Buffer.from(id, "utf8").toString("base64url")

/** The request id inside a cursor, or null when it is not one the server issued. */
export function decodeCursor(cursor: string): string | null {
	const id = Buffer.from(cursor, "base64url").toString("utf8")
	return isUuid(id) && encodeCursor(id) === cursor ? id.toLowerCase() : null
}
