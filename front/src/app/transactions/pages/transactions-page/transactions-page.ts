import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable, tap } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { PageHeader } from '../../../shared/page-header/page-header';
import { infiniteList } from '../../../shared/paging/infinite-list';
import { ListCounter } from '../../../shared/paging/list-counter/list-counter';
import { ListMore } from '../../../shared/paging/list-more/list-more';
import { listSelection } from '../../../shared/paging/list-selection';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { TransactionForm, TransactionFormData } from '../../components/transaction-form/transaction-form';
import { TransactionsFilters } from '../../components/transactions-filters/transactions-filters';
import { TransactionsTable } from '../../components/transactions-table/transactions-table';
import { TransactionsService } from '../../services/transactions.service';
import { Transaction } from '../../types/transaction';
import { TransactionFilters } from '../../types/transaction-filters';

@Component({
	selector: 'app-transactions-page',
	templateUrl: './transactions-page.html',
	styleUrl: './transactions-page.scss',
	imports: [
		MatButtonModule,
		MatCardModule,
		MatIconModule,
		MatProgressBarModule,
		MatTooltipModule,
		PageHeader,
		RouterLink,
		TransactionsFilters,
		TransactionsTable,
		ListCounter,
		ListMore,
	],
})
export class TransactionsPage {
	private readonly transactionsService = inject(TransactionsService);
	private readonly categoryListService = inject(CategoryListService);
	private readonly accountListService = inject(AccountListService);
	private readonly router = inject(Router);
	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);

	/**
	 * The categories page links here with a category, the accounts page with an account and a month, and the reports
	 * page with a month (`YYYY-MM`); the filters start with them.
	 */
	private readonly queryParams = inject(ActivatedRoute).snapshot.queryParamMap;
	private readonly categoryId = this.queryParams.get('categoryId') ?? '';
	private readonly accountId = this.queryParams.get('accountId') ?? '';
	private readonly month = DateUtils.fromMonthKey(this.queryParams.get('month'));

	/** The filters and the sort only notify, and reload the list, when their content changes. */
	protected readonly filters = signal<TransactionFilters>(
		{ description: '', type: '', categoryId: this.categoryId, accountId: this.accountId, month: this.month },
		{ equal: shallowEqual },
	);

	protected readonly sort = signal<Sort>({ active: 'date', direction: 'desc' }, { equal: shallowEqual });

	/** The selected rows; a change of the filters or of the sort clears them. */
	protected readonly selection = listSelection(() => [this.filters(), this.sort()]);
	/**
	 * The transactions in batches: a change of the filters or of the sort starts over, and a reload keeps what is loaded.
	 * The names of the categories and of the accounts are not part of the query, so they are not fetched again.
	 */
	protected readonly transactions = infiniteList({
		query: () => ({ filters: this.filters(), sort: this.sort() }),
		fetch: ({ filters, sort }, page) => this.transactionsService.list(filters, sort, page),
		onReloaded: (loaded) => this.selection.keep(loaded.map((transaction) => transaction.id)),
	});

	/** The ids of the transactions being deleted, from the click until they leave the list or the API refuses. */
	protected readonly deleting = signal<ReadonlySet<string>>(new Set());
	/** How many undone deletions are being restored; they may overlap. */
	protected readonly restoring = signal(0);
	/** Every category, through every page: they name and color the rows, and feed the filters and the form. */
	protected readonly categories = rxResource({ stream: () => this.categoryListService.listAll() });
	protected readonly categoryList = computed(() => (this.categories.hasValue() ? this.categories.value() : []));
	/** Every account, through every page, for the same uses; a transaction can't be saved without one. */
	protected readonly accounts = rxResource({ stream: () => this.accountListService.listAll() });
	protected readonly accountList = computed(() => (this.accounts.hasValue() ? this.accounts.value() : []));
	/** Until the accounts first load, an empty list can't tell "no account" from "not loaded yet". */
	protected readonly accountsPending = computed(() => !this.accounts.hasValue() && !this.accounts.error());

	protected reload() {
		this.transactions.reload();
		this.categories.reload();
		this.accounts.reload();
	}

	protected openForm(transaction?: Transaction) {
		if (this.categories.error()) {
			this.snackBar.open('Não foi possível carregar as categorias. Tente novamente.', 'Fechar', { duration: 5000 });
			return;
		}
		if (this.accountsPending()) return;
		if (this.accounts.error()) {
			this.snackBar.open('Não foi possível carregar as contas. Tente novamente.', 'Fechar', { duration: 5000 });
			return;
		}
		if (!this.accountList().length) {
			this.snackBar
				.open('Cadastre uma conta antes de registrar uma transação.', 'Ver contas', { duration: 5000 })
				.onAction()
				.subscribe(() => this.router.navigateByUrl('/accounts'));
			return;
		}
		const data: TransactionFormData = {
			transaction,
			categories: this.categoryList(),
			accounts: this.accountList(),
			accountId: this.filters().accountId ?? '',
			save: (input) =>
				transaction
					? this.save(this.transactionsService.update(transaction.id, input), 'Transação salva.')
					: this.save(this.transactionsService.create(input), 'Transação criada.'),
		};
		this.dialog.open(TransactionForm, { data });
	}

	protected delete({ id, description, categoryId, accountId, value, date }: Transaction) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(id)) return;
		this.deleting.update((ids) => new Set(ids).add(id));
		this.transactionsService.delete(id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				this.transactions.reload();
				// The API has no undelete, so undoing creates the transaction again.
				this.snackBar
					.open('Transação excluída.', 'Desfazer', { duration: 5000 })
					.onAction()
					.subscribe(() =>
						this.restore(this.transactionsService.create({ description, categoryId, accountId, value, date })),
					);
			},
			error: (error: HttpErrorResponse) => {
				this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
				this.showError(error, 'Não foi possível excluir a transação.');
			},
		});
	}

	private restore(request: Observable<unknown>) {
		this.restoring.update((count) => count + 1);
		this.save(request.pipe(finalize(() => this.restoring.update((count) => count - 1))), 'Transação restaurada.')
			// save() already showed the error.
			.subscribe({ error: () => undefined });
	}

	/** The request, showing the outcome: on success the message and a reload, on refusal the error. */
	private save(request: Observable<unknown>, message: string) {
		return request.pipe(
			tap({
				next: () => {
					this.snackBar.open(message, undefined, { duration: 3000 });
					this.transactions.reload();
				},
				error: (error: HttpErrorResponse) => this.showError(error, 'Não foi possível salvar a transação.'),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
