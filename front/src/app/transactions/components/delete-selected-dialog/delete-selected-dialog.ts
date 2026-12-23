import { formatNumber } from '@angular/common';
import { Component, inject, LOCALE_ID, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';

export interface DeleteSelectedDialogData {
	/** How many transactions will be asked to be deleted. */
	count: number;
	/** How many the button showed when it was clicked. */
	clickedCount: number;
	/** Sends the deletion to the API; the dialog closes only once it succeeds. */
	delete: () => Observable<unknown>;
}

/**
 * Asks to confirm the deletion of the selected transactions and sends it through `delete`. It closes with `true` once
 * the API accepts, and with no success when cancelled.
 */
@Component({
	selector: 'app-delete-selected-dialog',
	templateUrl: './delete-selected-dialog.html',
	imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
})
export class DeleteSelectedDialog {
	private readonly data = inject<DeleteSelectedDialogData>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<DeleteSelectedDialog, boolean>>(MatDialogRef);
	private readonly locale = inject(LOCALE_ID);

	protected readonly title =
		this.data.count === 1 ? 'Excluir 1 transação?' : `Excluir ${this.format(this.data.count)} transações?`;

	/** Told only when what will be deleted isn't what the button showed; empty otherwise. */
	protected readonly warning = this.changeWarning();

	/** True from "Excluir" until the API answers: the dialog can't be confirmed again, cancelled or closed meanwhile. */
	protected readonly deleting = signal(false);

	protected confirm() {
		if (this.deleting()) return;
		this.deleting.set(true);
		this.dialogRef.disableClose = true;
		// The page shows the outcome; a refusal leaves the dialog open, ready to try again.
		this.data.delete().subscribe({
			next: () => this.dialogRef.close(true),
			error: () => {
				this.deleting.set(false);
				this.dialogRef.disableClose = false;
			},
		});
	}

	private changeWarning() {
		const { count, clickedCount } = this.data;
		if (count === clickedCount) return '';
		return clickedCount === 1
			? 'A lista mudou: era 1 selecionada.'
			: `A lista mudou: eram ${this.format(clickedCount)} selecionadas.`;
	}

	private format(value: number) {
		return formatNumber(value, this.locale);
	}
}
