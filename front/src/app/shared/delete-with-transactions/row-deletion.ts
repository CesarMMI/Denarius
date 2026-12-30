import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, effect, ElementRef, inject, Signal, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationStart, Router } from '@angular/router';
import { filter, forkJoin, Observable, Subscription, tap } from 'rxjs';
import { LateChanges } from '../late-changes/late-changes';
import { InfiniteList } from '../paging/infinite-list';
import { ListSelection } from '../paging/list-selection';
import { quotedName } from '../quoted-name/quoted-name';
import {
	DELETE_WITH_TRANSACTIONS_DESCRIPTION,
	DeleteWithTransactionsDialog,
	DeleteWithTransactionsDialogData,
	TransactionsDestination,
} from './delete-with-transactions-dialog';
import { TransactionsChoice } from './transactions-choice';

/** A row of the list: an account or a category. */
export interface DeletableRow {
	id: string;
	name: string;
	/** It has no transactions, of any month. */
	canDelete: boolean;
}

export interface RowDeletionOptions<T extends DeletableRow> extends Pick<
	DeleteWithTransactionsDialogData,
	'noun' | 'moveWarning' | 'deleteWarning'
> {
	list: Pick<InfiniteList<unknown, unknown>, 'query' | 'reload'>;
	selection: Pick<ListSelection, 'forget'>;
	/** The "Recarregar" of the page, which takes the focus when the row is gone. */
	reloadButton: Signal<ElementRef<HTMLElement>>;
	/** The deletion, as the service of the feature asks for it; without a choice, the API refuses a row with transactions. */
	delete: (id: string, choice?: TransactionsChoice) => Observable<unknown>;
	/** How many transactions a row has, of every month. */
	countTransactions: (id: string) => Observable<number>;
	/** Every row there is, by name, whatever the filters of the list: where the transactions may go. */
	listAll: () => Observable<TransactionsDestination[]>;
	/** Creates a deleted row again, when the deletion is undone. */
	restore: (row: T) => void;
}

export interface RowDeletion<T extends DeletableRow> {
	/** The ids of the rows being deleted, from the click until they leave the list, the dialog opens or it fails. */
	readonly deleting: Signal<ReadonlySet<string>>;
	/** "Excluir": at once without transactions, offering to undo, or through a dialog that asks what to do with them. */
	delete(row: T): void;
	/** Gives up a dialog that has not opened yet: for every other action of the page. */
	cancel(): void;
}

/**
 * The deletion of a row of the accounts or of the categories, from the click to the outcome. Nothing is deleted or
 * moved along with a row without the confirmation of the dialog. Must be called in an injection context.
 */
export function rowDeletion<T extends DeletableRow>(options: RowDeletionOptions<T>): RowDeletion<T> {
	const dialog = inject(MatDialog);
	const snackBar = inject(MatSnackBar);
	const destroyRef = inject(DestroyRef);
	const lateChanges = inject(LateChanges);

	const { noun, list } = options;
	const Noun = noun === 'conta' ? 'Conta' : 'Categoria';
	const deleteFailed = `Não foi possível excluir a ${noun}.`;

	const deleting = signal<ReadonlySet<string>>(new Set());
	const mark = (id: string) => deleting.update((ids) => new Set(ids).add(id));
	const unmark = (id: string) => deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));

	/** The row whose dialog is being prepared, and what is being read for it. */
	let preparing: { id: string; reading?: Subscription } | undefined;
	/** Changes with every action of the page, so that a late answer can tell that it no longer opens a dialog. */
	let action = 0;

	function cancel() {
		action++;
		if (!preparing) return;
		preparing.reading?.unsubscribe();
		unmark(preparing.id);
		preparing = undefined;
	}

	// What the dialog was asked for no longer holds with other rows on screen.
	effect(() => {
		list.query();
		untracked(cancel);
	});
	// The page is only destroyed once the next one is downloaded: until then, the dialog would open over it.
	inject(Router)
		.events.pipe(
			filter((event) => event instanceof NavigationStart),
			takeUntilDestroyed(),
		)
		.subscribe(cancel);
	destroyRef.onDestroy(cancel);

	function reload() {
		if (destroyRef.destroyed) return;
		cancel();
		list.reload();
	}

	/** The row is gone: the list is read again, here or in the page that is open by now. */
	function reloadDeleted() {
		if (destroyRef.destroyed) lateChanges.notify();
		else reload();
	}

	function showError(message: string) {
		snackBar.open(message, 'Fechar', { duration: 5000 });
	}

	function remove(row: T) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (deleting().has(row.id)) return;
		cancel();
		mark(row.id);
		if (row.canDelete) deleteAtOnce(row, true);
		else prepare(row);
	}

	/** `mayAsk` says the list may be out of date, and a refusal then means that the row has transactions after all. */
	function deleteAtOnce(row: T, mayAsk: boolean) {
		const started = action;
		options.delete(row.id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				options.selection.forget(row.id);
				reloadDeleted();
				// The API has no undelete, so undoing creates the row again.
				snackBar
					.open(`${Noun} ${quotedName(row.name)} excluída.`, 'Desfazer', { duration: 10000 })
					.onAction()
					.subscribe(() => {
						cancel();
						options.restore(row);
					});
			},
			error: (error: HttpErrorResponse) => {
				if (error.status === 400 && mayAsk && started === action) {
					prepare(row);
					return;
				}
				unmark(row.id);
				showError(error.error?.detail ?? deleteFailed);
				if (error.status === 404) reload();
			},
		});
	}

	/** Reads what the dialog shows; the row is marked meanwhile. */
	function prepare(row: T) {
		const preparation: typeof preparing = { id: row.id };
		preparing = preparation;
		preparation.reading = forkJoin({
			count: options.countTransactions(row.id),
			rows: options.listAll(),
		}).subscribe({
			next: ({ count, rows }) => {
				preparing = undefined;
				if (!count) {
					deleteAtOnce(row, false);
					return;
				}
				unmark(row.id);
				ask(
					row,
					count,
					rows.filter(({ id }) => id !== row.id),
				);
			},
			error: () => {
				preparing = undefined;
				unmark(row.id);
				showError(`Não foi possível buscar as transações da ${noun}. Tente novamente.`);
			},
		});
	}

	function ask(row: T, count: number, destinations: TransactionsDestination[]) {
		// After a failure the deletion may have happened without the answer arriving, so the list is read again once the
		// dialog is closed. "Voltar" closes it with the request under way, and then the failure comes last.
		let failed = false;
		let closed = false;
		const data: DeleteWithTransactionsDialogData = {
			noun,
			name: row.name,
			count,
			destinations,
			moveWarning: options.moveWarning,
			deleteWarning: options.deleteWarning,
			delete: (choice) =>
				options.delete(row.id, choice).pipe(
					tap({
						next: () => {
							snackBar.open(outcome(choice, destinations), undefined, { duration: 3000 });
							mark(row.id);
							options.selection.forget(row.id);
							reloadDeleted();
						},
						error: (error: HttpErrorResponse) => {
							const gone = error.status === 404;
							const refused = error.status === 400;
							const reason: string | undefined = error.error?.detail;
							if (gone) showError(`A ${noun} já tinha sido excluída. Confira as transações.`);
							// The reason is about the destination, and does not say what became of the row.
							else if (refused && reason) showError(`${reason} Nada foi excluído nem movido.`);
							else showError(reason ?? deleteFailed);
							// The row or the destination no longer exists: the dialog is out of date, and trying again would fail.
							if (gone || refused) {
								reload();
								if (!closed) ref.close(true);
								return;
							}
							failed = true;
							if (closed) reload();
						},
					}),
				),
		};
		const ref = dialog.open<DeleteWithTransactionsDialog, DeleteWithTransactionsDialogData, boolean | ''>(
			DeleteWithTransactionsDialog,
			{ data, ariaDescribedBy: DELETE_WITH_TRANSACTIONS_DESCRIPTION },
		);
		ref.afterClosed().subscribe((done) => {
			closed = true;
			if (destroyRef.destroyed) return;
			if (done !== true && failed) reload();
			// The button that opened the dialog is gone with the row, or may be.
			if (done === true || failed) options.reloadButton().nativeElement.focus();
		});
	}

	function outcome(choice: TransactionsChoice, destinations: TransactionsDestination[]) {
		if ('deleteTransactions' in choice) return `${Noun} e transações excluídas.`;
		const destination = destinations.find(({ id }) => id === choice.moveTransactionsTo);
		return `${Noun} excluída. Transações movidas para ${destination?.name}.`;
	}

	return { deleting: deleting.asReadonly(), delete: remove, cancel };
}
