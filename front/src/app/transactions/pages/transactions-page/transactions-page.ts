import { HttpErrorResponse, httpResource } from '@angular/common/http';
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
import { ListPaginator } from '../../../shared/paging/list-paginator/list-paginator';
import { PagedList } from '../../../shared/paging/paged-list';
import { urlPaging } from '../../../shared/paging/url-paging';
import { reloadWhenIdle } from '../../../shared/reload-when-idle/reload-when-idle';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { SortMenu, SortOption } from '../../../shared/sort-menu/sort-menu';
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
		SortMenu,
		TransactionsFilters,
		TransactionsTable,
		ListPaginator,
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
	 * page with a month (`YYYY-MM`); the filters start open to show them.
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
	protected readonly filtersVisible = signal<boolean>(!!this.categoryId || !!this.accountId || !!this.month);

	protected readonly sort = signal<Sort>({ active: 'date', direction: 'desc' }, { equal: shallowEqual });
	protected readonly sortOptions: SortOption[] = [
		{ active: 'date', direction: 'desc', label: 'Mais recentes primeiro' },
		{ active: 'date', direction: 'asc', label: 'Mais antigos primeiro' },
		{ active: 'description', direction: 'asc', label: 'Descrição (A–Z)' },
		{ active: 'description', direction: 'desc', label: 'Descrição (Z–A)' },
		{ active: 'categoryName', direction: 'asc', label: 'Categoria (A–Z)' },
		{ active: 'categoryName', direction: 'desc', label: 'Categoria (Z–A)' },
		{ active: 'value', direction: 'desc', label: 'Maior valor primeiro' },
		{ active: 'value', direction: 'asc', label: 'Menor valor primeiro' },
	];

	/** The page in use, in the address; a change of the filters or of the sort goes back to the first one. */
	protected readonly paging = urlPaging(() => [this.filters(), this.sort()]);
	protected readonly transactions = httpResource<PagedList<Transaction>>(() =>
		this.transactionsService.list(this.filters(), this.sort(), this.paging.request()),
	);
	/** Reloads after a change the API accepted, even while the list is already loading. */
	private readonly reloadTransactions = reloadWhenIdle(this.transactions);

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

	constructor() {
		this.paging.watch(this.transactions);
	}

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
				this.reloadTransactions();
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
					this.reloadTransactions();
				},
				error: (error: HttpErrorResponse) => this.showError(error, 'Não foi possível salvar a transação.'),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
