import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, output, Resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { PagedList } from '../../../shared/paging/paged-list';
import { Account } from '../../../shared/accounts/account';

@Component({
	selector: 'app-accounts-table',
	templateUrl: './accounts-table.html',
	styleUrl: './accounts-table.scss',
	imports: [
		CurrencyPipe,
		RouterLink,
		MatButtonModule,
		MatChipsModule,
		MatIconModule,
		MatProgressSpinnerModule,
		MatTableModule,
		MatTooltipModule,
		MatChipColor,
	],
})
export class AccountsTable {
	/** A page of the list. */
	readonly accounts = input.required<Resource<PagedList<Account> | undefined>>();
	/** The month of the balances, carried to the transactions the month movement links to. */
	readonly month = input.required<Date>();
	/** The ids of the accounts being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Account>();
	readonly delete = output<Account>();

	protected readonly columns = ['name', 'currentBalance', 'balance', 'monthBalance', 'actions'];
	protected readonly monthKey = computed(() => DateUtils.toMonthKey(this.month()));

	/** `value()` throws while the resource is in error, `hasValue()` does not. */
	protected readonly rows = computed(() => {
		const accounts = this.accounts();
		return accounts.hasValue() ? accounts.value().items : [];
	});
}
