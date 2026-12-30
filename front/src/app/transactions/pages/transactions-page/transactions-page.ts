import { formatNumber } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
	Component,
	computed,
	DestroyRef,
	effect,
	ElementRef,
	inject,
	LOCALE_ID,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter, Subscription, tap } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { keepInAddress, oneOf, readSort, writeSort } from '../../../shared/address/keep-in-address';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { lastLoaded } from '../../../shared/dialog-choices/dialog-choices';
import { reloadOnLateChange } from '../../../shared/late-changes/late-changes';
import { PageHeader } from '../../../shared/page-header/page-header';
import { infiniteList } from '../../../shared/paging/infinite-list';
import { ListCounter } from '../../../shared/paging/list-counter/list-counter';
import { ListMore } from '../../../shared/paging/list-more/list-more';
import { listSelection } from '../../../shared/paging/list-selection';
import { quotedName } from '../../../shared/quoted-name/quoted-name';
import { reloadWhenIdle } from '../../../shared/reload-when-idle/reload-when-idle';
import { rowSaving } from '../../../shared/row-saving/row-saving';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { DeleteSelectedButton } from '../../components/delete-selected-button/delete-selected-button';
import {
	DeleteSelectedDialog,
	DeleteSelectedDialogData,
} from '../../components/delete-selected-dialog/delete-selected-dialog';
import { TransactionForm, TransactionFormData } from '../../components/transaction-form/transaction-form';
import { TransactionsFilters } from '../../components/transactions-filters/transactions-filters';
import { TransactionsTable } from '../../components/transactions-table/transactions-table';
import { TransactionsService } from '../../services/transactions.service';
import { Transaction, TransactionInput } from '../../types/transaction';
import { MAX_DELETE } from '../../types/transaction-batch-delete';
import { TransactionFilters } from '../../types/transaction-filters';
import { meetsFilters } from './meets-filters';

const DEFAULT_SORT: Sort = { active: 'date', direction: 'desc' };
const SORT_COLUMNS = ['date', 'description', 'categoryName', 'accountName', 'value'];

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
		DeleteSelectedButton,
	],
})
export class TransactionsPage {
	private readonly transactionsService = inject(TransactionsService);
	private readonly categoryListService = inject(CategoryListService);
	private readonly accountListService = inject(AccountListService);
	private readonly router = inject(Router);
	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);
	private readonly locale = inject(LOCALE_ID);
	private readonly destroyRef = inject(DestroyRef);
	/** Always in the header: where the focus goes when the button of the selection goes away. */
	private readonly reloadButton = viewChild.required('reloadButton', { read: ElementRef });

	/** The filters and the sort only notify, and reload the list, when their content changes. */
	protected readonly filters = signal<TransactionFilters>(
		{ description: '', type: '', categoryId: '', accountId: '', month: null },
		{ equal: shallowEqual },
	);

	protected readonly sort = signal<Sort>(DEFAULT_SORT, { equal: shallowEqual });

	/** The selected rows; a change of the filters or of the sort clears them. */
	protected readonly selection = listSelection(() => [this.filters(), this.sort()]);
	/**
	 * The transactions in batches: a change of the filters or of the sort starts over, and a reload keeps what is loaded.
	 * The names of the categories and of the accounts are not part of the query, so they are not fetched again.
	 */
	protected readonly transactions = infiniteList({
		query: () => ({ filters: this.filters(), sort: this.sort() }),
		fetch: ({ filters, sort }, page) => this.transactionsService.list(filters, sort, page),
		onLoaded: (loaded, whole) =>
			this.selection.keep(
				loaded.map((transaction) => transaction.id),
				whole,
			),
	});

	/** The ids of the loaded rows, which the counter looks at. */
	protected readonly loadedIds = computed(() => this.transactions.items().map((transaction) => transaction.id));

	/** The ids of the transactions being deleted, from the click until they leave the list or the API refuses. */
	protected readonly deleting = signal<ReadonlySet<string>>(new Set());
	protected readonly saving = rowSaving({
		reload: () => this.transactions.reload(),
		failed: 'Não foi possível salvar a transação.',
		missing: () => this.reload(),
	});
	/** Every category, through every page: they name and color the rows, and feed the filters and the form. */
	protected readonly categories = rxResource({ stream: () => this.categoryListService.listAll() });
	protected readonly categoryList = computed(() => (this.categories.hasValue() ? this.categories.value() : []));
	/** Every account, through every page, for the same uses; a transaction can't be saved without one. */
	protected readonly accounts = rxResource({ stream: () => this.accountListService.listAll() });
	protected readonly accountList = computed(() => (this.accounts.hasValue() ? this.accounts.value() : []));
	/** What the form offers, which changes when a refusal says that something no longer exists. */
	private readonly formCategories = lastLoaded(this.categories);
	private readonly formAccounts = lastLoaded(this.accounts);
	/** Until both first load, an empty list can't tell "no category" or "no account" from "not loaded yet". */
	protected readonly categoriesPending = computed(() => !this.categories.hasValue() && !this.categories.error());
	protected readonly accountsPending = computed(() => !this.accounts.hasValue() && !this.accounts.error());

	/** The total the table shows rows of; 0 when it shows none: on failure, or without the categories or accounts. */
	protected readonly shownTotal = computed(() =>
		!this.transactions.error() && this.categories.hasValue() && this.accounts.hasValue() ? this.transactions.total() : 0,
	);
	/** How many are selected, for the counter and the button. */
	protected readonly selectedCount = computed(() =>
		this.shownTotal() ? this.selection.count(this.shownTotal(), this.loadedIds()) : 0,
	);

	/** True while the list is read to find out which transactions are selected. */
	protected readonly preparing = signal(false);
	private preparation?: Subscription;

	constructor() {
		// The categories page links here with a category, the accounts page with an account, and both, like the reports
		// page, with a month. The description stays out of the address, which the browser keeps in its history.
		keepInAddress({
			read: (params) => {
				this.filters.set({
					description: '',
					type: oneOf(params.get('type'), ['in', 'out']),
					categoryId: params.get('categoryId') ?? '',
					accountId: params.get('accountId') ?? '',
					month: DateUtils.fromMonthKey(params.get('month')),
				});
				this.sort.set(readSort(params, SORT_COLUMNS, DEFAULT_SORT));
			},
			write: () => {
				const { type, categoryId, accountId, month } = this.filters();
				return {
					type: type || null,
					categoryId: categoryId || null,
					accountId: accountId || null,
					month: month ? DateUtils.toMonthKey(month) : null,
					...writeSort(this.sort(), DEFAULT_SORT),
				};
			},
		});
		const reloadCategories = reloadWhenIdle(this.categories);
		const reloadAccounts = reloadWhenIdle(this.accounts);
		reloadOnLateChange(() => {
			this.cancelPreparation();
			this.transactions.reload();
			reloadCategories();
			reloadAccounts();
		});
		// What the read was asked for no longer holds. Loading more rows changes none of these.
		effect(() => {
			this.filters();
			this.sort();
			this.selection.changes();
			this.transactions.reloading();
			untracked(() => this.cancelPreparation());
		});
		// The page is only destroyed once the next one is downloaded: until then, the dialog would open over it.
		this.router.events
			.pipe(
				filter((event) => event instanceof NavigationStart),
				takeUntilDestroyed(),
			)
			.subscribe(() => this.cancelPreparation());
	}

	protected reload() {
		this.cancelPreparation();
		this.transactions.reload();
		this.categories.reload();
		this.accounts.reload();
	}

	protected openForm(transaction?: Transaction) {
		this.cancelPreparation();
		if (this.categories.error()) {
			this.snackBar.open('Não foi possível carregar as categorias. Tente novamente.', 'Fechar', { duration: 5000 });
			return;
		}
		if (this.categoriesPending() || this.accountsPending()) return;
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
		if (!this.categoryList().length) {
			this.snackBar
				.open('Cadastre uma categoria antes de registrar uma transação.', 'Ver categorias', { duration: 5000 })
				.onAction()
				.subscribe(() => this.router.navigateByUrl('/categories'));
			return;
		}
		const data: TransactionFormData = {
			transaction,
			categories: this.formCategories,
			accounts: this.formAccounts,
			accountId: this.filters().accountId ?? '',
			save: (input) =>
				transaction
					? this.saving.save(this.transactionsService.update(transaction.id, input), () =>
							this.savedMessage('Transação salva', input),
						)
					: this.saving.save(this.transactionsService.create(input), () => this.savedMessage('Transação criada', input)),
		};
		this.dialog.open(TransactionForm, { ...FORM_DIALOG, data });
	}

	protected delete({ id, description, categoryId, accountId, value, date }: Transaction) {
		this.cancelPreparation();
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(id)) return;
		this.deleting.update((ids) => new Set(ids).add(id));
		this.transactionsService.delete(id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				this.selection.forget(id);
				this.transactions.reload();
				// The API has no undelete, so undoing creates the transaction again.
				this.snackBar
					.open(`Transação ${quotedName(description)} excluída.`, 'Desfazer', { duration: 10000 })
					.onAction()
					.subscribe(() => {
						this.cancelPreparation();
						this.saving.restore(
							this.transactionsService.create({ description, categoryId, accountId, value, date }),
							`Transação ${quotedName(description)} restaurada.`,
							`Não foi possível restaurar a transação ${quotedName(description)}.`,
						);
					});
			},
			error: (error: HttpErrorResponse) => {
				this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
				this.saving.showError(error, 'Não foi possível excluir a transação.');
			},
		});
	}

	/**
	 * "Excluir <N>". The selected rows that are not loaded have to be read from the API first, which only happens after
	 * all of the list was selected.
	 */
	protected deleteSelected() {
		if (this.preparing()) return;
		const clickedCount = this.selectedCount();
		if (!this.selection.isAll() || this.loadedIds().length >= this.shownTotal()) {
			this.confirmDeletion(this.selectedAmong(this.loadedIds()), clickedCount);
			return;
		}
		this.preparing.set(true);
		this.preparation = this.transactionsService
			.listWhole(this.filters())
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ items, whole }) => {
					this.preparing.set(false);
					const read = items.map((transaction) => transaction.id);
					const ids = this.selectedAmong([...this.loadedIds(), ...read]);
					// With the whole list, an unselected one that is neither in it nor on screen is gone. Only after `ids`.
					if (whole) this.selection.keep([...read, ...this.loadedIds()], true);
					this.confirmDeletion(ids, clickedCount);
				},
				error: () => {
					this.preparing.set(false);
					this.showMessage('Não foi possível carregar as transações selecionadas.');
				},
			});
	}

	protected cancelPreparation() {
		this.preparation?.unsubscribe();
		this.preparing.set(false);
	}

	/** The selected ones of `ids`, each once. */
	private selectedAmong(ids: string[]) {
		return [...new Set(ids)].filter((id) => this.selection.isSelected(id));
	}

	/** Asks to confirm the deletion of `ids`, which stay the same however many times it is tried. */
	private confirmDeletion(ids: string[], clickedCount: number) {
		if (ids.length > MAX_DELETE) {
			this.showMessage(`Selecione até ${formatNumber(MAX_DELETE, this.locale)} para excluir.`);
			return;
		}
		if (!ids.length) {
			this.showMessage('As transações selecionadas já não estão na lista.');
			this.selection.clear();
			this.transactions.reload();
			this.focusReload();
			return;
		}
		// After a failure the deletion may have happened without the answer arriving, so the list is read again once the
		// dialog is closed. "Voltar" closes it with the request under way, and then the failure comes last.
		let failed = false;
		let closed = false;
		const reloadAfterFailure = () => {
			if (failed && closed && !this.destroyRef.destroyed) this.transactions.reload();
		};
		const data: DeleteSelectedDialogData = {
			count: ids.length,
			clickedCount,
			delete: () =>
				this.deleteMany(ids).pipe(
					tap({
						error: () => {
							failed = true;
							reloadAfterFailure();
						},
					}),
				),
		};
		this.dialog
			.open<DeleteSelectedDialog, DeleteSelectedDialogData, boolean | ''>(DeleteSelectedDialog, { data })
			.afterClosed()
			.subscribe((deleted) => {
				closed = true;
				if (this.destroyRef.destroyed) return;
				// The button that opened the dialog is gone with the selection.
				if (deleted === true) this.focusReload();
				else reloadAfterFailure();
			});
	}

	/** The deletion, showing the outcome. It goes on after the page is left, to say how it ended. */
	private deleteMany(ids: string[]) {
		return this.transactionsService.deleteMany(ids).pipe(
			tap({
				next: ({ deleted }) => {
					this.snackBar.open(this.deletedMessage(deleted), undefined, { duration: 3000 });
					this.selection.clear();
					this.transactions.reload();
				},
				error: (error: HttpErrorResponse) => this.saving.showError(error, 'Não foi possível excluir as transações.'),
			}),
		);
	}

	private deletedMessage(deleted: number) {
		if (!deleted) return 'As transações selecionadas já não existiam.';
		if (deleted === 1) return '1 transação excluída.';
		return `${formatNumber(deleted, this.locale)} transações excluídas.`;
	}

	private focusReload() {
		this.reloadButton().nativeElement.focus();
	}

	/** What was done to `saved`, which also says when the filters in use leave it out of the list. */
	private savedMessage(done: string, saved: TransactionInput) {
		return !this.destroyRef.destroyed && !meetsFilters(saved, this.filters())
			? { text: `${done}, mas ela não aparece com os filtros em uso.`, duration: 5000 }
			: { text: `${done}.`, duration: 3000 };
	}

	/** A message that something could not be done, to be closed or to go away. */
	private showMessage(message: string) {
		this.snackBar.open(message, 'Fechar', { duration: 5000 });
	}
}
