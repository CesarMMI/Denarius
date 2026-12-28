import { ImportRow } from './import';

/** One row of the preview with what the person sees and decides about it. */
export interface PreviewEntry {
	/** The position in the rows of the file (not the file line: that is `row.line`). */
	index: number;
	row: ImportRow;
	selected: boolean;
	/** The category of the row, or the default one; `null` while none is chosen. */
	categoryId: string | null;
	/** Balance line, possible duplicate and reasons the API gave, in this order. */
	warnings: string[];
}

/** How many rows each filter option holds. */
export interface PreviewCounts {
	all: number;
	selected: number;
	warning: number;
	invalid: number;
}

/** The state of the select-all box. */
export interface ToggleAllState {
	checked: boolean;
	indeterminate: boolean;
	/** The filter shows no row the box could change. */
	disabled: boolean;
}
