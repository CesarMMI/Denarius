import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input, output, Resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { PagedList } from '../../../shared/paging/paged-list';
import { Transaction } from '../../types/transaction';

@Component({
	selector: 'app-transactions-table',
	templateUrl: './transactions-table.html',
	styleUrl: './transactions-table.scss',
	imports: [
		CurrencyPipe,
		DatePipe,
		MatButtonModule,
		MatChipsModule,
		MatIconModule,
		MatProgressSpinnerModule,
		MatTableModule,
		MatTooltipModule,
		MatChipColor,
	],
})
export class TransactionsTable {
	/** A page of the list. */
	readonly transactions = input.required<Resource<PagedList<Transaction> | undefined>>();
	/** Every category and every account: they give the rows their names and colors. */
	readonly categories = input.required<Resource<Category[] | undefined>>();
	readonly accounts = input.required<Resource<Account[] | undefined>>();
	/** The ids of the transactions being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Transaction>();
	readonly delete = output<Transaction>();

	protected readonly columns = ['date', 'description', 'category', 'account', 'value', 'actions'];

	/** Waits for every list. `value()` throws while a resource is in error, `hasValue()` does not. */
	protected readonly rows = computed(() => {
		const transactions = this.transactions();
		return transactions.hasValue() && this.categories().hasValue() && this.accounts().hasValue()
			? transactions.value().items
			: [];
	});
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
}
