import { formatNumber } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
import { TransactionsChoice } from './transactions-choice';

/** What is deleted, as the texts name it. They count on both nouns being feminine. */
export type DeletableNoun = 'conta' | 'categoria';

/** Where the transactions may go. */
export interface TransactionsDestination {
	id: string;
	name: string;
}

export interface DeleteWithTransactionsDialogData {
	noun: DeletableNoun;
	/** The name of what is deleted. */
	name: string;
	/** How many transactions it has, of every month. */
	count: number;
	/** The others of its kind, by name; with none, the only option is to delete the transactions. */
	destinations: readonly TransactionsDestination[];
	/** What moving the transactions changes, if it is worth a notice. */
	moveWarning?: string;
	/** What deleting the transactions changes. */
	deleteWarning: string;
	/** Sends the deletion to the API; the dialog closes only once it succeeds. */
	delete: (choice: TransactionsChoice) => Observable<unknown>;
}

/** The id of the text that describes the dialog, for whoever opens it to give as `ariaDescribedBy`. */
export const DELETE_WITH_TRANSACTIONS_DESCRIPTION = 'delete-with-transactions-description';

/**
 * Asks what to do with the transactions of an account or of a category before deleting it, and sends the choice through
 * `delete`. It closes with `true` once the API accepts, and with no success when cancelled.
 */
@Component({
	selector: 'app-delete-with-transactions-dialog',
	templateUrl: './delete-with-transactions-dialog.html',
	styleUrl: './delete-with-transactions-dialog.scss',
	imports: [
		ReactiveFormsModule,
		MatButtonModule,
		MatDialogModule,
		MatFormFieldModule,
		MatProgressSpinnerModule,
		MatRadioModule,
		MatSelectModule,
	],
})
export class DeleteWithTransactionsDialog {
	protected readonly data = inject<DeleteWithTransactionsDialogData>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<DeleteWithTransactionsDialog, boolean>>(MatDialogRef);
	private readonly locale = inject(LOCALE_ID);
	private readonly select = viewChild(MatSelect);

	protected readonly descriptionId = DELETE_WITH_TRANSACTIONS_DESCRIPTION;
	protected readonly count =
		this.data.count === 1 ? '1 transação' : `${formatNumber(this.data.count, this.locale)} transações`;

	/** Moving, which keeps the transactions, comes chosen; the destination never does, so that nothing moves by accident. */
	protected readonly action = signal<'move' | 'delete'>(this.data.destinations.length ? 'move' : 'delete');
	protected readonly destination = new FormControl('', { nonNullable: true, validators: [Validators.required] });
	protected readonly warning = computed(() =>
		this.action() === 'move' ? (this.data.moveWarning ?? '') : this.data.deleteWarning,
	);

	/** True from the confirmation until the API answers: nothing in the dialog can be used, nor can it be closed. */
	protected readonly deleting = signal(false);

	protected setAction(action: 'move' | 'delete') {
		this.action.set(action);
		// The error of a destination left empty belongs to the attempt that was given up.
		this.destination.markAsUntouched();
	}

	protected confirm() {
		if (this.deleting()) return;
		const choice = this.choice();
		if (!choice) {
			this.destination.markAsTouched();
			this.select()?.focus();
			return;
		}
		this.setDeleting(true);
		// The page shows the outcome; a failure leaves the dialog open, ready to try again.
		this.data.delete(choice).subscribe({
			next: () => this.dialogRef.close(true),
			error: () => {
				// The page may have closed it, when trying again makes no sense.
				if (this.dialogRef.getState() === MatDialogState.OPEN) this.setDeleting(false);
			},
		});
	}

	/** Nothing while the destination is missing. */
	private choice(): TransactionsChoice | undefined {
		if (this.action() === 'delete') return { deleteTransactions: true };
		return this.destination.value ? { moveTransactionsTo: this.destination.value } : undefined;
	}

	private setDeleting(deleting: boolean) {
		this.deleting.set(deleting);
		this.dialogRef.disableClose = deleting;
		if (deleting) this.destination.disable();
		else this.destination.enable();
	}
}
