import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, model, output, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_CHECKBOX_DEFAULT_OPTIONS, MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Category } from '../../../shared/categories/category';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { ListSelection } from '../../../shared/paging/list-selection';

/** What the table reads of the infinite list of the page. */
export interface CategoriesTableList {
	readonly items: Signal<readonly Category[]>;
	readonly total: Signal<number>;
	readonly firstLoading: Signal<boolean>;
	readonly error: Signal<boolean>;
}

@Component({
	selector: 'app-categories-table',
	templateUrl: './categories-table.html',
	styleUrl: './categories-table.scss',
	// The checkboxes show only what the selection says: a click asks the selection and does not flip the checkbox, which
	// would drift from it (the checkbox of the header goes from partly to fully checked, or stays unchecked).
	providers: [{ provide: MAT_CHECKBOX_DEFAULT_OPTIONS, useValue: { clickAction: 'noop' } }],
	imports: [
		CurrencyPipe,
		RouterLink,
		MatButtonModule,
		MatCheckboxModule,
		MatChipsModule,
		MatIconModule,
		MatProgressSpinnerModule,
		MatSortModule,
		MatTableModule,
		MatTooltipModule,
		MatChipColor,
	],
})
export class CategoriesTable {
	/** The loaded rows and the state of the list. */
	readonly list = input.required<CategoriesTableList>();
	/** The rows that are selected. */
	readonly selection = input.required<ListSelection>();
	/** The month of the counts, carried to the transactions they link to; null for every month. */
	readonly month = input.required<Date | null>();
	/** The column the rows are sorted by and its direction. */
	readonly sort = model.required<Sort>();
	/** The ids of the categories being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Category>();
	readonly delete = output<Category>();

	protected readonly columns = ['select', 'name', 'transactionCount', 'balance', 'actions'];

	/** Null leaves the month out of the address. */
	protected readonly monthKey = computed(() => {
		const month = this.month();
		return month && DateUtils.toMonthKey(month);
	});

	protected readonly loadedIds = computed(() =>
		this.list()
			.items()
			.map((category) => category.id),
	);
	/** The checkbox of the header: its state and what its next click does. */
	protected readonly header = computed(() => this.selection().header(this.loadedIds(), this.list().total()));

	protected toggleAll() {
		this.selection().toggleAll(this.loadedIds(), this.list().total());
	}

	protected trackById(_: number, category: Category) {
		return category.id;
	}
}
