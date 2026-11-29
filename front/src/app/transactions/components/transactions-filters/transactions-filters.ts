import { Component, input, model } from '@angular/core';
import { debounce, form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import { TransactionFilters } from '../../types/transaction-filters';

@Component({
	selector: 'app-transactions-filters',
	templateUrl: './transactions-filters.html',
	styleUrl: './transactions-filters.scss',
	imports: [MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MonthField, FormField],
})
export class TransactionsFilters {
	readonly filters = model.required<TransactionFilters>();
	readonly categories = input<Category[]>([]);
	readonly accounts = input<Account[]>([]);
	/** Every change reloads the list, so the description waits for a pause in the typing or for leaving the field. */
	protected readonly form = form(this.filters, (path) => debounce(path.description!, 300));

	/** Empties a filter, which then keeps every transaction. The click would also open the select around the button. */
	protected clear(event: Event, filter: 'description' | 'type' | 'categoryId' | 'accountId') {
		event.stopPropagation();
		this.filters.update((filters) => ({ ...filters, [filter]: '' }));
	}
}
