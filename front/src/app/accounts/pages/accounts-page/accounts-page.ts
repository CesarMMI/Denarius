import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
	keepInAddress,
	oneOf,
	readFlag,
	readSort,
	writeFlag,
	writeMonth,
	writeSort,
} from '../../../shared/address/keep-in-address';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { rowDeletion } from '../../../shared/delete-with-transactions/row-deletion';
import { reloadOnLateChange } from '../../../shared/late-changes/late-changes';
import { NameColorForm, NameColorFormData } from '../../../shared/name-color-form/name-color-form';
import { PageHeader } from '../../../shared/page-header/page-header';
import { infiniteList } from '../../../shared/paging/infinite-list';
import { ListCounter } from '../../../shared/paging/list-counter/list-counter';
import { ListMore } from '../../../shared/paging/list-more/list-more';
import { listSelection } from '../../../shared/paging/list-selection';
import { quotedName } from '../../../shared/quoted-name/quoted-name';
import { rowSaving } from '../../../shared/row-saving/row-saving';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { AccountsFilters } from '../../components/accounts-filters/accounts-filters';
import { AccountsTable } from '../../components/accounts-table/accounts-table';
import { AccountsService } from '../../services/accounts.service';
import { Account } from '../../../shared/accounts/account';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { AccountFilters } from '../../types/account-filters';

const DEFAULT_SORT: Sort = { active: 'name', direction: 'asc' };
const SORT_COLUMNS = ['name', 'currentBalance', 'balance', 'monthBalance'];

@Component({
	selector: 'app-accounts-page',
	templateUrl: './accounts-page.html',
	styleUrl: './accounts-page.scss',
	imports: [
		MatButtonModule,
		MatCardModule,
		MatIconModule,
		MatProgressBarModule,
		MatTooltipModule,
		PageHeader,
		AccountsFilters,
		AccountsTable,
		ListCounter,
		ListMore,
	],
})
export class AccountsPage {
	private readonly accountsService = inject(AccountsService);
	private readonly accountListService = inject(AccountListService);
	private readonly dialog = inject(MatDialog);

	/**
	 * The filters (the month among them) and the sort only notify, and reload the list, when their content changes. The
	 * month is always set, starting at the API's current month, so the balances on screen and the month in the field
	 * always agree.
	 */
	protected readonly filters = signal<AccountFilters>(
		{ name: '', withTransaction: '', balanceSign: '', month: DateUtils.currentMonth() },
		{ equal: shallowEqual },
	);

	protected readonly sort = signal<Sort>(DEFAULT_SORT, { equal: shallowEqual });

	/** The selected rows; a change of the filters (the month included) or of the sort clears them. */
	protected readonly selection = listSelection(() => [this.filters(), this.sort()]);
	/** The accounts in batches: a change of the filters, of the month or of the sort starts over, and a reload keeps what is loaded. */
	protected readonly accounts = infiniteList({
		query: () => ({ filters: this.filters(), sort: this.sort() }),
		fetch: ({ filters, sort }, page) => this.accountsService.list(filters, sort, page),
		onLoaded: (loaded, whole) =>
			this.selection.keep(
				loaded.map((account) => account.id),
				whole,
			),
	});

	/** The ids of the loaded rows, which the counter looks at. */
	protected readonly loadedIds = computed(() => this.accounts.items().map((account) => account.id));

	protected readonly saving = rowSaving({
		reload: () => this.reload(),
		failed: 'Não foi possível salvar a conta.',
	});

	private readonly reloadButton = viewChild.required('reloadButton', { read: ElementRef });
	/** "Excluir" of a row: at once, or through a dialog when it has transactions. */
	protected readonly deletion = rowDeletion<Account>({
		list: this.accounts,
		selection: this.selection,
		reloadButton: this.reloadButton,
		delete: (id, choice) => this.accountsService.delete(id, choice),
		countTransactions: (id) => this.accountsService.countTransactions(id),
		listAll: () => this.accountListService.listAll(),
		restore: ({ name, color }) =>
			this.saving.restore(
				this.accountsService.create({ name, color }),
				`Conta ${quotedName(name)} restaurada.`,
				`Não foi possível restaurar a conta ${quotedName(name)}.`,
			),
		noun: 'conta',
		deleteWarning: 'O saldo desta conta deixa de existir, e os relatórios mudam, também os de meses passados.',
	});

	constructor() {
		// The name stays out of the address, which the browser keeps in its history.
		keepInAddress({
			read: (params) => {
				this.filters.set({
					name: '',
					withTransaction: readFlag(params.get('withTransaction')),
					balanceSign: oneOf(params.get('balanceSign'), ['positive', 'negative', 'zero']),
					month: DateUtils.fromMonthKey(params.get('month')) ?? DateUtils.currentMonth(),
				});
				this.sort.set(readSort(params, SORT_COLUMNS, DEFAULT_SORT));
			},
			write: () => {
				const { withTransaction, balanceSign, month } = this.filters();
				return {
					withTransaction: writeFlag(withTransaction),
					balanceSign: balanceSign || null,
					month: writeMonth(month),
					...writeSort(this.sort(), DEFAULT_SORT),
				};
			},
		});
		reloadOnLateChange(() => this.reload());
	}

	protected reload() {
		this.deletion.cancel();
		this.accounts.reload();
	}

	protected openForm(account?: Account) {
		this.deletion.cancel();
		const data: NameColorFormData = {
			noun: 'conta',
			item: account,
			save: (input) =>
				account
					? this.saving.save(this.accountsService.update(account.id, input), 'Conta salva.')
					: this.saving.save(this.accountsService.create(input), 'Conta criada.'),
		};
		this.dialog.open(NameColorForm, { ...FORM_DIALOG, data });
	}
}
