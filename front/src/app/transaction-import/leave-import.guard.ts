import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { map } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from './components/confirm-dialog/confirm-dialog';
import { ImportPage } from './pages/import-page/import-page';

/** Leaving the import with a preview on screen asks to discard it, unless the batch was already registered. */
export const leaveImportGuard: CanDeactivateFn<ImportPage> = (page) => {
	if (!page.hasPendingImport()) return true;
	const data: ConfirmDialogData = { title: 'Descartar a importação?', confirmLabel: 'Descartar' };
	return inject(MatDialog)
		.open(ConfirmDialog, { data })
		.afterClosed()
		.pipe(map((discard) => discard === true));
};
