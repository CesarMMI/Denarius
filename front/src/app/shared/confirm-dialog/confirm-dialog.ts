import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { Button } from '../button/button';

export interface ConfirmDialogData {
	title: string;
	/** Optional text under the title. */
	message?: string;
	/** Optional notice under the message (FR-039). */
	warning?: string;
	/** In a question before leaving, the answer that stays: it takes the place of "Cancelar", as the main one. */
	stayLabel?: string;
	/** The label of the action that confirms. */
	confirmLabel: string;
}

/** A dialog that asks to confirm an action: it closes with `true` when confirmed and with `false` when cancelled. */
@Component({
	selector: 'app-confirm-dialog',
	templateUrl: './confirm-dialog.html',
	imports: [Button, MatDialogModule],
})
export class ConfirmDialog {
	protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
