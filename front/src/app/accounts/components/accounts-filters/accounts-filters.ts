import { Component, model } from '@angular/core';
import { debounce, form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import { AccountFilters } from '../../types/account-filters';

/** The month can't be cleared: the balances always refer to one. */
@Component({
	selector: 'app-accounts-filters',
	imports: [MatButtonModule, MatIconModule, MatInputModule, MatSelectModule, MonthField, FormField],
	templateUrl: './accounts-filters.html',
	styleUrl: './accounts-filters.scss',
})
export class AccountsFilters {
	readonly filters = model.required<AccountFilters>({});
	/** Every change reloads the list, so the name waits for a pause in the typing or for leaving the field. */
	protected readonly form = form(this.filters, (path) => debounce(path.name!, 300));

	protected clear(event: Event, filter: 'name' | 'withTransaction' | 'balanceSign') {
		event.stopPropagation();
		this.filters.update((filters) => ({ ...filters, [filter]: '' }));
	}
}
