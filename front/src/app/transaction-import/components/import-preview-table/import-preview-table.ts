import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, input, linkedSignal, model, output } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Category } from '../../../shared/categories/category';
import { ListPaginator } from '../../../shared/paging/list-paginator/list-paginator';
import { PageRequest } from '../../../shared/paging/paged-list';
import { RowFilter } from '../../types/import';
import { PreviewCounts, PreviewEntry, ToggleAllState } from '../../types/preview';

const PAGE_SIZE = 50;

/**
 * The preview of the rows: the filter, the select-all box and a table that renders only the page in view. It holds
 * only the page and the filter; what is selected and the categories belong to whoever owns the entries.
 */
@Component({
	selector: 'app-import-preview-table',
	templateUrl: './import-preview-table.html',
	styleUrl: './import-preview-table.scss',
	imports: [
		CurrencyPipe,
		DecimalPipe,
		ListPaginator,
		MatButtonToggleModule,
		MatCheckboxModule,
		MatFormFieldModule,
		MatSelectModule,
		MatTableModule,
		MatTooltipModule,
	],
})
export class ImportPreviewTable {
	/** Why the select-all box is disabled (FR-014). */
	protected readonly noRowToSelect = 'Nenhuma linha válida sem aviso neste filtro.';

	/** The rows the filter keeps, in the file order. */
	readonly entries = input.required<PreviewEntry[]>();
	/** The quantities of the filter options; they cover every row. */
	readonly counts = input.required<PreviewCounts>();
	readonly toggleAll = input.required<ToggleAllState>();
	readonly categories = input.required<Category[]>();
	/** Locks the check boxes only, while the duplicates are being checked (FR-017). */
	readonly selectionLocked = input(false);
	/** Locks every field, while the import is being sent (FR-019). */
	readonly disabled = input(false);
	readonly filter = model<RowFilter>('all');
	readonly selectedChange = output<{ index: number; checked: boolean }>();
	readonly selectAll = output<boolean>();
	readonly categoryChange = output<{ index: number; categoryId: string }>();

	protected readonly columns = ['select', 'line', 'date', 'description', 'value', 'category', 'status'];
	/** An invalid row: the reason spans the three columns of the date, the description and the value. */
	protected readonly invalidColumns = ['select', 'line', 'reason', 'category', 'status'];

	protected readonly isInvalid = (_: number, entry: PreviewEntry) => entry.row.reason !== null;

	/** The page asked for; it goes back to the first one when the filter changes. */
	private readonly requested = linkedSignal<RowFilter, PageRequest>({
		source: this.filter,
		computation: (_, previous) => ({ page: 1, pageSize: previous?.value.pageSize ?? PAGE_SIZE }),
	});

	/** The page in view: the one asked for, or the last that still exists when the rows shrink. */
	protected readonly request = computed<PageRequest>(() => {
		const { page, pageSize } = this.requested();
		const lastPage = Math.max(1, Math.ceil(this.entries().length / pageSize));
		return { page: Math.min(page, lastPage), pageSize };
	});

	protected readonly visible = computed(() => {
		const { page, pageSize } = this.request();
		return this.entries().slice((page - 1) * pageSize, page * pageSize);
	});

	/**
	 * Keeps the row of an entry (and its select) while the entry is replaced by a new one with the same index. An invalid
	 * row has other columns, so it is another row: a read of the file again can turn a row valid or invalid.
	 */
	protected readonly trackEntry = (_: number, entry: PreviewEntry) =>
		`${entry.index}${this.isInvalid(0, entry) ? '!' : ''}`;

	protected changePage(event: PageEvent) {
		this.requested.set({ page: event.pageIndex + 1, pageSize: event.pageSize });
	}

	/** `YYYY-MM-DD` as `dd/mm/aaaa`, cut from the text so no time zone gets in. */
	protected date(entry: PreviewEntry) {
		const date = entry.row.date;
		return date === null ? '' : `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
	}
}
