import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

export interface ConfirmDialogData {
	title: string;
	/** Optional text under the title. */
	message?: string;
	/** Optional notice under the message (FR-039). */
	warning?: string;
	/** The label of the action that gives up: "Cancelar" when none is given. */
	cancelLabel?: string;
	/** The label of the action that confirms. */
	confirmLabel: string;
}

/** A dialog that asks to confirm an action: it closes with `true` when confirmed and with `false` when cancelled. */
@Component({
	selector: 'app-confirm-dialog',
	templateUrl: './confirm-dialog.html',
	imports: [MatButtonModule, MatDialogModule],
})
export class ConfirmDialog {
	protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
