import { computed, signal } from '@angular/core';
import { toImportRow } from '../../reading/preview-rows';
import { ImportRow, RowFilter } from '../../types/import';
import { ImportPreviewLine } from '../../types/import-preview-response';
import { TransactionBatchItem } from '../../types/transaction-batch';

/** One row of the preview with what the person sees and decides about it. */
export interface ImportPreviewEntry {
	/** The position in the rows of the file (not the file line: that is `row.line`). */
	index: number;
	row: ImportRow;
	selected: boolean;
	/** The category of the row, or the default one; `null` while none is chosen. */
	categoryId: string | null;
	/** Balance line, possible duplicate and reasons the API gave, in this order. */
	warnings: string[];
}

/** What the confirmation shows. The totals are positive, in reais. */
export interface ImportSummary {
	count: number;
	income: number;
	expense: number;
}

const BALANCE_WARNING = 'Parece uma linha de saldo';
const ITEM_ERROR_KEY = /^items\[(\d+)\]$/;

/** Whether the row can be sent: it has no reason to be invalid. */
function isValid(row: ImportRow): row is ImportRow & { date: string; value: number } {
	return row.reason === null && row.date !== null && row.value !== null;
}

/** The date of the file as an instant at midnight UTC, so the day is the same in any time zone. */
function toIsoDate(date: string) {
	return `${date}T00:00:00.000Z`;
}

function duplicateWarning(description: string | null) {
	return description ? `Possível duplicada de: ${description}` : 'Possível duplicada de uma transação sem descrição';
}

/**
 * The state of the import preview: what is selected, the category of each row, the warnings, the counts and
 * the items of the batch. It does no HTTP; the page calls the services and hands the answers here.
 */
export class ImportPreview {
	readonly accountId = signal<string | null>(null);
	readonly defaultCategoryId = signal<string | null>(null);
	readonly filter = signal<RowFilter>('all');

	private readonly selected = signal<boolean[]>([]);
	/** The category chosen row by row; `null` where the row takes the default. */
	private readonly ownCategories = signal<(string | null)[]>([]);
	/** The "possible duplicate" warning of each row; `null` where it was not pointed. */
	private readonly duplicateNotes = signal<(string | null)[]>([]);
	/** The reasons the API gave for each row when it refused the batch. */
	private readonly apiErrors = signal<string[][]>([]);
	private readonly touched = signal(false);
	/** Whether the person marked or unmarked a row, or gave one a category: a new preview drops that (FR-058). */
	readonly adjusted = this.touched.asReadonly();

	constructor(readonly rows: ImportRow[]) {
		this.selected.set(rows.map((row) => isValid(row) && !row.isBalance && !row.duplicateOf));
		this.ownCategories.set(rows.map(() => null));
		this.duplicateNotes.set(
			rows.map((row) => (isValid(row) && row.duplicateOf ? duplicateWarning(row.duplicateOf.description) : null)),
		);
		this.apiErrors.set(rows.map(() => []));
	}

	readonly entries = computed<ImportPreviewEntry[]>(() => {
		const selected = this.selected();
		const own = this.ownCategories();
		const notes = this.duplicateNotes();
		const errors = this.apiErrors();
		const defaultCategoryId = this.defaultCategoryId();
		return this.rows.map((row, index) => {
			const warnings: string[] = [];
			if (isValid(row)) {
				if (row.isBalance) warnings.push(BALANCE_WARNING);
				const note = notes[index];
				if (note) warnings.push(note);
				warnings.push(...errors[index]);
			}
			return { index, row, selected: selected[index], categoryId: own[index] ?? defaultCategoryId, warnings };
		});
	});

	readonly filteredEntries = computed(() => {
		const filter = this.filter();
		if (filter === 'all') return this.entries();
		return this.entries().filter((entry) => {
			switch (filter) {
				case 'selected':
					return entry.selected;
				case 'warning':
					return entry.warnings.length > 0;
				case 'invalid':
					return entry.row.reason !== null;
			}
		});
	});

	/** The counts of the filter options; they cover every row, whatever the filter. */
	readonly counts = computed(() => {
		const entries = this.entries();
		return {
			all: entries.length,
			selected: entries.filter((entry) => entry.selected).length,
			warning: entries.filter((entry) => entry.warnings.length > 0).length,
			invalid: entries.filter((entry) => entry.row.reason !== null).length,
		};
	});

	/** How many rows are valid: with none, there is nothing to import, and no read with the account. */
	readonly validCount = computed(() => this.rows.filter(isValid).length);

	/** The state of the select-all box: it covers only the valid rows without a warning. */
	readonly toggleAll = computed(() => {
		const eligible = this.entries().filter((entry) => isValid(entry.row) && entry.warnings.length === 0);
		const selected = eligible.filter((entry) => entry.selected).length;
		const checked = eligible.length > 0 && selected === eligible.length;
		return { checked, indeterminate: selected > 0 && !checked };
	});

	setSelected(index: number, checked: boolean) {
		if (!isValid(this.rows[index])) return;
		this.touched.set(true);
		this.selected.update((selected) => selected.map((value, i) => (i === index ? checked : value)));
	}

	/** Selects or unselects the valid rows without a warning; the others keep their state. */
	setAllEligible(checked: boolean) {
		this.touched.set(true);
		const eligible = new Set(
			this.entries()
				.filter((entry) => isValid(entry.row) && entry.warnings.length === 0)
				.map((entry) => entry.index),
		);
		this.selected.update((selected) => selected.map((value, index) => (eligible.has(index) ? checked : value)));
	}

	/** Gives the row its own category; the reasons the API gave for it no longer apply. */
	setCategory(index: number, categoryId: string | null) {
		this.touched.set(true);
		this.ownCategories.update((own) => own.map((value, i) => (i === index ? categoryId : value)));
		this.apiErrors.update((errors) => errors.map((reasons, i) => (i === index ? [] : reasons)));
	}

	/** Changes the category of the rows without their own; the reasons the API gave for them no longer apply. */
	setDefaultCategory(categoryId: string | null) {
		this.defaultCategoryId.set(categoryId);
		const own = this.ownCategories();
		this.apiErrors.update((errors) => errors.map((reasons, index) => (own[index] === null ? [] : reasons)));
	}

	/** Changes the account; the reasons the API gave no longer apply. The page then reads the file again with it. */
	setAccount(accountId: string | null) {
		this.accountId.set(accountId);
		this.clearBatchErrors();
	}

	/**
	 * Applies the read of the file with the account, whose lines match the rows by the line number. It keeps the
	 * selection and the categories and applies the possible duplicates by the rules of FR-017. Returns `false`, and
	 * changes nothing, when the lines are not the same as the rows (the file changed): the page then takes the answer
	 * as a new read.
	 */
	applyAccountRead(lines: ImportPreviewLine[]): boolean {
		if (lines.length !== this.rows.length) return false;
		const same = lines.every((line, index) => {
			const row = this.rows[index];
			const read = toImportRow(line);
			return (
				row.line === read.line &&
				row.date === read.date &&
				row.description === read.description &&
				row.value === read.value &&
				row.reason === read.reason &&
				row.isBalance === read.isBalance
			);
		});
		if (!same) return false;
		const notes = lines.map((line, index) =>
			isValid(this.rows[index]) && line.duplicateOf ? duplicateWarning(line.duplicateOf.description) : null,
		);
		this.applyDuplicateNotes(notes);
		return true;
	}

	private applyDuplicateNotes(notes: (string | null)[]) {
		const previous = this.duplicateNotes();
		this.selected.update((selected) =>
			selected.map((value, index) => {
				if (notes[index]) return false;
				// Pointed by the previous check and not by this one: it goes back to selected, unless it is a balance line.
				if (previous[index] && !this.rows[index].isBalance) return true;
				return value;
			}),
		);
		this.duplicateNotes.set(notes);
	}

	/** The selected rows, in the file order. Empty while there is no account or a selected row has no category. */
	batchItems(): TransactionBatchItem[] {
		const accountId = this.accountId();
		if (!accountId) return [];
		const items: TransactionBatchItem[] = [];
		for (const entry of this.entries()) {
			if (!entry.selected) continue;
			const { row, categoryId } = entry;
			if (!categoryId || !isValid(row)) return [];
			items.push({
				description: row.description,
				date: toIsoDate(row.date),
				value: row.value,
				categoryId,
				accountId,
			});
		}
		return items;
	}

	/** The selected rows summed in whole cents, so floating point error does not pile up. */
	summary(): ImportSummary {
		let count = 0;
		let income = 0;
		let expense = 0;
		for (const entry of this.entries()) {
			if (!entry.selected || entry.row.value === null) continue;
			count++;
			const cents = Math.round(entry.row.value * 100);
			if (cents > 0) income += cents;
			else expense -= cents;
		}
		return { count, income: income / 100, expense: expense / 100 };
	}

	/**
	 * Shows the reasons the API gave for the items of the batch it refused. Only the keys `items[i]` count, where
	 * `i` is the position in `batchItems()` (the i-th selected row); any other key is no warning for a row.
	 */
	applyBatchErrors(errors: Record<string, string[]> | null | undefined) {
		const selectedIndexes = this.entries()
			.filter((entry) => entry.selected)
			.map((entry) => entry.index);
		const next: string[][] = this.rows.map(() => []);
		for (const [key, reasons] of Object.entries(errors ?? {})) {
			const position = ITEM_ERROR_KEY.exec(key)?.[1];
			const index = position === undefined ? undefined : selectedIndexes[Number(position)];
			if (index !== undefined) next[index].push(...reasons);
		}
		this.apiErrors.set(next);
	}

	clearBatchErrors() {
		this.apiErrors.set(this.rows.map(() => []));
	}
}
