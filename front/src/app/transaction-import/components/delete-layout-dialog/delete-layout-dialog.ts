import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';

export interface DeleteLayoutDialogData {
	/** The name of the layout. */
	name: string;
	/** Sends the deletion to the API; the dialog closes only once it succeeds. */
	delete: () => Observable<unknown>;
}

/**
 * Asks to confirm the deletion of a layout without the column of the description, which the API would not take back, and
 * sends it through `delete` (FR-064). It closes with `true` once the API accepts, and with no success when cancelled.
 */
@Component({
	selector: 'app-delete-layout-dialog',
	templateUrl: './delete-layout-dialog.html',
	imports: [MatButtonModule, MatDialogModule, MatProgressSpinnerModule],
})
export class DeleteLayoutDialog {
	protected readonly data = inject<DeleteLayoutDialogData>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<DeleteLayoutDialog, boolean>>(MatDialogRef);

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
}
