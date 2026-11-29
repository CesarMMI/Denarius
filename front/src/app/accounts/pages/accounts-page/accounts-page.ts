import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize, Observable, tap } from 'rxjs';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ListPaginator } from '../../../shared/paging/list-paginator/list-paginator';
import { PagedList } from '../../../shared/paging/paged-list';
import { urlPaging } from '../../../shared/paging/url-paging';
import { reloadWhenIdle } from '../../../shared/reload-when-idle/reload-when-idle';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { SortMenu, SortOption } from '../../../shared/sort-menu/sort-menu';
import { AccountForm, AccountFormData } from '../../components/account-form/account-form';
import { AccountsFilters } from '../../components/accounts-filters/accounts-filters';
import { AccountsTable } from '../../components/accounts-table/accounts-table';
import { AccountsService } from '../../services/accounts.service';
import { Account } from '../../../shared/accounts/account';
import { AccountFilters } from '../../types/account-filters';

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
		SortMenu,
		AccountsFilters,
		AccountsTable,
		ListPaginator,
	],
})
export class AccountsPage {
	private readonly accountsService = inject(AccountsService);
	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);

	/**
	 * The filters and the sort only notify, and reload the list, when their content changes. The month is always set,
	 * starting at the API's current month, so the balances on screen and the month in the field always agree.
	 */
	protected readonly filters = signal<AccountFilters>(
		{ name: '', withTransaction: '', balanceSign: '', month: DateUtils.currentMonth() },
		{ equal: shallowEqual },
	);
	protected readonly filtersVisible = signal<boolean>(false);

	protected readonly sort = signal<Sort>({ active: 'name', direction: 'asc' }, { equal: shallowEqual });
	protected readonly sortOptions: SortOption[] = [
		{ active: 'name', direction: 'asc', label: 'Nome (A–Z)' },
		{ active: 'name', direction: 'desc', label: 'Nome (Z–A)' },
		{ active: 'currentBalance', direction: 'desc', label: 'Maior saldo atual primeiro' },
		{ active: 'currentBalance', direction: 'asc', label: 'Menor saldo atual primeiro' },
		{ active: 'balance', direction: 'desc', label: 'Maior saldo no fim do mês primeiro' },
		{ active: 'balance', direction: 'asc', label: 'Menor saldo no fim do mês primeiro' },
		{ active: 'monthBalance', direction: 'desc', label: 'Maior movimento do mês primeiro' },
		{ active: 'monthBalance', direction: 'asc', label: 'Menor movimento do mês primeiro' },
	];

	/** The page in use, in the address; a change of the filters, of the month or of the sort goes back to the first one. */
	protected readonly paging = urlPaging(() => [this.filters(), this.sort()]);
	protected readonly accounts = httpResource<PagedList<Account>>(() =>
		this.accountsService.list(this.filters(), this.sort(), this.paging.request()),
	);
	/** Reloads after a change the API accepted, even while the list is already loading. */
	private readonly reloadAccounts = reloadWhenIdle(this.accounts);

	/** The ids of the accounts being deleted, from the click until they leave the list or the API refuses. */
	protected readonly deleting = signal<ReadonlySet<string>>(new Set());
	/** How many undone deletions are being restored; they may overlap. */
	protected readonly restoring = signal(0);

	constructor() {
		this.paging.watch(this.accounts);
	}

	protected openForm(account?: Account) {
		const data: AccountFormData = {
			account,
			save: (input) =>
				account
					? this.save(this.accountsService.update(account.id, input), 'Conta salva.')
					: this.save(this.accountsService.create(input), 'Conta criada.'),
		};
		this.dialog.open(AccountForm, { data });
	}

	/** The API refuses to delete an account with transactions, and its error says so. */
	protected delete({ id, name, color }: Account) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(id)) return;
		this.deleting.update((ids) => new Set(ids).add(id));
		this.accountsService.delete(id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				this.reloadAccounts();
				// The API has no undelete, so undoing creates the account again.
				this.snackBar
					.open('Conta excluída.', 'Desfazer', { duration: 5000 })
					.onAction()
					.subscribe(() => this.restore(this.accountsService.create({ name, color })));
			},
			error: (error: HttpErrorResponse) => {
				this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
				this.showError(error, 'Não foi possível excluir a conta.');
			},
		});
	}

	private restore(request: Observable<unknown>) {
		this.restoring.update((count) => count + 1);
		this.save(request.pipe(finalize(() => this.restoring.update((count) => count - 1))), 'Conta restaurada.')
			// save() already showed the error.
			.subscribe({ error: () => undefined });
	}

	/** The request, showing the outcome: on success the message and a reload, on refusal the error. */
	private save(request: Observable<unknown>, message: string) {
		return request.pipe(
			tap({
				next: () => {
					this.snackBar.open(message, undefined, { duration: 3000 });
					this.reloadAccounts();
				},
				error: (error: HttpErrorResponse) => this.showError(error, 'Não foi possível salvar a conta.'),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
