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
import { Account } from '../../../shared/accounts/account';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { ListSelection } from '../../../shared/paging/list-selection';

/** What the table reads of the infinite list of the page. */
export interface AccountsTableList {
	readonly items: Signal<readonly Account[]>;
	readonly total: Signal<number>;
	readonly firstLoading: Signal<boolean>;
	readonly error: Signal<boolean>;
}

@Component({
	selector: 'app-accounts-table',
	templateUrl: './accounts-table.html',
	styleUrl: './accounts-table.scss',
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
export class AccountsTable {
	/** The loaded rows and the state of the list. */
	readonly list = input.required<AccountsTableList>();
	/** The rows that are selected. */
	readonly selection = input.required<ListSelection>();
	/** The column the rows are sorted by and its direction. */
	readonly sort = model.required<Sort>();
	/** The month of the balances, carried to the transactions the month movement links to. */
	readonly month = input.required<Date>();
	/** The ids of the accounts being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Account>();
	readonly delete = output<Account>();

	protected readonly columns = ['select', 'name', 'currentBalance', 'balance', 'monthBalance', 'actions'];

	protected readonly monthKey = computed(() => DateUtils.toMonthKey(this.month()));

	protected readonly loadedIds = computed(() =>
		this.list()
			.items()
			.map((account) => account.id),
	);
	/** The checkbox of the header: its state and what its next click does. */
	protected readonly header = computed(() => this.selection().header(this.loadedIds(), this.list().total()));

	protected toggleAll() {
		this.selection().toggleAll(this.loadedIds(), this.list().total());
	}

	protected trackById(_: number, account: Account) {
		return account.id;
	}
}
