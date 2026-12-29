import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn, NavigationCancel, Router } from '@angular/router';
import { filter, map, takeUntil } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from './components/confirm-dialog/confirm-dialog';
import { ImportPage } from './pages/import-page/import-page';

const DISCARD: ConfirmDialogData = { title: 'Descartar a importação?', confirmLabel: 'Descartar' };

const LEAVE_WHILE_SENDING: ConfirmDialogData = {
	title: 'Sair da importação?',
	message: 'As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.',
	cancelLabel: 'Ficar',
	confirmLabel: 'Sair',
};

/**
 * Leaving the import with a file chosen asks to discard it, unless the batch was already registered. What was
 * sent cannot be discarded: until the API answers, it asks whether to leave without waiting (FR-068).
 */
export const leaveImportGuard: CanDeactivateFn<ImportPage> = (page) => {
	if (!page.hasPendingImport()) return true;
	const dialogRef = inject(MatDialog).open(ConfirmDialog, {
		data: page.importing() ? LEAVE_WHILE_SENDING : DISCARD,
		// A change of the address would close it as a refusal, and undo the "Voltar" that changed it.
		closeOnNavigation: false,
	});
	const answer = dialogRef.afterClosed();
	// The answer of the API ends the question: registered, the person goes where they chose; refused, they stay.
	// It wins over a button pressed while the dialog closes: staying on a page already registered would be a dead end.
	page.importEnded.pipe(takeUntil(answer)).subscribe((registered) => dialogRef.close(registered));
	// Another navigation took the place of this one, such as a second "Voltar", which brings its own question.
	inject(Router)
		.events.pipe(
			filter((event) => event instanceof NavigationCancel),
			takeUntil(answer),
		)
		.subscribe(() => dialogRef.close());
	return answer.pipe(map((leave) => leave === true));
};
