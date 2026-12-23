/** A page of a list, as the API answers a paginated list (`back/docs/api.md`, "Paginação"). */
export interface PagedList<T> {
	/** The items of the page, in the order asked. */
	items: T[];
	/** How many items match the filters, across every page. */
	total: number;
}

/** The page of a list to ask for. */
export interface PageRequest {
	/** From 1. */
	page: number;
	pageSize: number;
}

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;
/** The largest page the API accepts, used to read whole lists. */
export const MAX_PAGE_SIZE = 100;
/** The largest page number the API accepts. */
export const MAX_PAGE = 2147483647;
/** How many items an infinite list asks for at a time. */
export const BATCH_SIZE = 50;

/** `current` followed by the items of `batch` it does not have yet: a list that changes between two pages may repeat one. */
export function withoutRepeats<T extends { id: string }>(current: T[], batch: T[]): T[] {
	const seen = new Set(current.map((item) => item.id));
	return [...current, ...batch.filter((item) => !seen.has(item.id) && seen.add(item.id))];
}
