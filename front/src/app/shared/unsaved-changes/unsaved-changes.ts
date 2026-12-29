import { ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { filter, fromEvent } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from '../confirm-dialog/confirm-dialog';

const DISCARD_CHANGES: ConfirmDialogData = {
	title: 'Fechar sem salvar?',
	cancelLabel: 'Continuar editando',
	confirmLabel: 'Descartar',
};

/** What closes a form without asking: "Cancelar" gives the same. Esc and a click outside give `undefined`. */
const DISCARDED = '';

export interface UnsavedChanges {
	/** Whether something is different from when the dialog opened. */
	exist(): boolean;
	/** Answers Esc and a click outside: with changes, the dialog stays open, and asks whether to discard them. */
	allowClose(): boolean;
	/** The question whether to discard them. */
	question(): MatDialogConfig<ConfirmDialogData>;
}

/** A dialog of creating and editing, opened with `FORM_DIALOG`. */
export interface FormDialog {
	readonly unsaved: UnsavedChanges;
}

/** How a dialog of creating and editing opens, so that nothing typed is lost without asking. */
export const FORM_DIALOG: MatDialogConfig = {
	// "Voltar" of the browser would close it before `leaveFormGuard` asks.
	closeOnNavigation: false,
	closePredicate: (result, _config, form) =>
		result !== undefined || (form as unknown as FormDialog).unsaved.allowClose(),
};

/** Follows what is typed in a dialog. `value` gives all of it. To be called where `inject` works, like the constructor. */
export function unsavedChanges(value: () => unknown): UnsavedChanges {
	const dialog = inject(MatDialog);
	const dialogRef = inject<MatDialogRef<unknown>>(MatDialogRef);
	const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
	const initial = JSON.stringify(value());
	let focused: HTMLElement | undefined;
	const exist = () => JSON.stringify(value()) !== initial;

	// A click outside takes the focus before the question opens, and a second "Voltar" closes the first question.
	fromEvent<FocusEvent>(host, 'focusin')
		.pipe(takeUntilDestroyed())
		.subscribe(({ target }) => (focused = target as HTMLElement));
	const question = () => ({ data: DISCARD_CHANGES, restoreFocus: focused ?? true });

	// Closing or reloading the tab gets the question of the browser itself.
	fromEvent(window, 'beforeunload')
		.pipe(filter(exist), takeUntilDestroyed())
		.subscribe((event) => event.preventDefault());

	return {
		exist,
		question,
		allowClose() {
			if (!exist()) return true;
			dialog
				.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, question())
				.afterClosed()
				.pipe(filter((discard) => discard === true))
				.subscribe(() => dialogRef.close(DISCARDED));
			return false;
		},
	};
}

/** The dialog of creating and editing that is open, if any. */
export function openForm(dialog: MatDialog) {
	return dialog.openDialogs.find(({ componentInstance }) => componentInstance && 'unsaved' in componentInstance) as
		MatDialogRef<FormDialog> | undefined;
}

/** The changes that leaving the page would lose, if any: while saving, they were already sent. */
export function openChanges(dialog: MatDialog): UnsavedChanges | undefined {
	const form = openForm(dialog);
	return form && !form.disableClose && form.componentInstance.unsaved.exist()
		? form.componentInstance.unsaved
		: undefined;
}

/** Closes the form left open, if any: `FORM_DIALOG` keeps it over the next page. */
export function closeOpenForm(dialog: MatDialog): void {
	openForm(dialog)?.close(DISCARDED);
}
