import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input, model, output, Resource, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_CHECKBOX_DEFAULT_OPTIONS, MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { ListSelection } from '../../../shared/paging/list-selection';
import { Transaction } from '../../types/transaction';

/** What the table reads of the infinite list of the page. */
export interface TransactionsTableList {
	readonly items: Signal<readonly Transaction[]>;
	readonly total: Signal<number>;
	readonly firstLoading: Signal<boolean>;
	readonly error: Signal<boolean>;
}

@Component({
	selector: 'app-transactions-table',
	templateUrl: './transactions-table.html',
	styleUrl: './transactions-table.scss',
	// The checkboxes show only what the selection says: a click asks the selection and does not flip the checkbox, which
	// would drift from it (the checkbox of the header goes from partly to fully checked, or stays unchecked).
	providers: [{ provide: MAT_CHECKBOX_DEFAULT_OPTIONS, useValue: { clickAction: 'noop' } }],
	imports: [
		CurrencyPipe,
		DatePipe,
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
export class TransactionsTable {
	/** The loaded rows and the state of the list. */
	readonly list = input.required<TransactionsTableList>();
	/** The rows that are selected. */
	readonly selection = input.required<ListSelection>();
	/** The column the rows are sorted by and its direction. */
	readonly sort = model.required<Sort>();
	/** Every category and every account: they give the rows their names and colors. */
	readonly categories = input.required<Resource<Category[] | undefined>>();
	readonly accounts = input.required<Resource<Account[] | undefined>>();
	/** The ids of the transactions being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Transaction>();
	readonly delete = output<Transaction>();

	protected readonly columns = ['select', 'date', 'description', 'category', 'account', 'value', 'actions'];

	/** Waits for every list. `value()` throws while a resource is in error, `hasValue()` does not. */
	protected readonly rows = computed(() => {
		return this.categories().hasValue() && this.accounts().hasValue() && !this.list().error() ? this.list().items() : [];
	});
	protected readonly loadedIds = computed(() => this.rows().map((transaction) => transaction.id));
	/** The checkbox of the header: its state and what its next click does. */
	protected readonly header = computed(() => this.selection().header(this.loadedIds(), this.list().total()));

	/** The transactions followed by another of the same date, compared by the day shown in the date column. */
	protected readonly sameDate = computed(() => {
		const rows = this.rows();
		return new Set(rows.filter((t, i) => rows[i + 1]?.date.slice(0, 10) === t.date.slice(0, 10)));
	});

	protected readonly categoryById = computed(() => {
		const categories = this.categories();
		return new Map((categories.hasValue() ? categories.value() : []).map((c) => [c.id, c]));
	});

	protected readonly accountById = computed(() => {
		const accounts = this.accounts();
		return new Map((accounts.hasValue() ? accounts.value() : []).map((a) => [a.id, a]));
	});

	protected toggleAll() {
		this.selection().toggleAll(this.loadedIds(), this.list().total());
	}

	protected trackById(_: number, transaction: Transaction) {
		return transaction.id;
	}
}
