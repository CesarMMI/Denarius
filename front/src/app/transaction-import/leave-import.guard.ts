import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { map, takeUntil, tap } from 'rxjs';
import { askToLeave } from '../shared/confirm-dialog/ask-to-leave';
import { ConfirmDialogData } from '../shared/confirm-dialog/confirm-dialog';
import { closeOpenForm, openForm } from '../shared/unsaved-changes/unsaved-changes';
import { ImportPage } from './pages/import-page/import-page';

const DISCARD: ConfirmDialogData = {
	title: 'Descartar a importação?',
	stayLabel: 'Continuar importando',
	confirmLabel: 'Descartar',
};

const LEAVE_WHILE_SENDING: ConfirmDialogData = {
	title: 'Sair da importação?',
	message: 'As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.',
	stayLabel: 'Ficar',
	confirmLabel: 'Sair',
};

/**
 * Leaving the import with a file chosen asks to discard it, unless the batch was already registered. What was
 * sent cannot be discarded: until the API answers, it asks whether to leave without waiting (FR-068).
 */
export const leaveImportGuard: CanDeactivateFn<ImportPage> = (page) => {
	if (!page.hasPendingImport()) return true;
	const dialog = inject(MatDialog);
	const dialogRef = askToLeave({
		// Staying goes back to the field of the layout, even after a second "Voltar".
		...openForm(dialog)?.componentInstance.unsaved.question(),
		data: page.importing() ? LEAVE_WHILE_SENDING : DISCARD,
	});
	const answer = dialogRef.afterClosed();
	// The answer of the API ends the question: registered, the person goes where they chose; refused, they stay.
	// It wins over a button pressed while the dialog closes: staying on a page already registered would be a dead end.
	page.importEnded.pipe(takeUntil(answer)).subscribe((registered) => dialogRef.close(registered));
	return answer.pipe(
		map((leave) => leave === true),
		// A layout being saved goes with the import: one question is enough for both.
		tap((leave) => leave && closeOpenForm(dialog)),
	);
};
