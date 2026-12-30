import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn, Route, Router } from '@angular/router';
import { map, of, tap } from 'rxjs';
import { askToLeave } from '../confirm-dialog/ask-to-leave';
import { closeOpenForm, openChanges, openForm } from './unsaved-changes';

/** "Voltar" and "Avançar" of the browser with a form open ask before losing what was typed, and close it on leaving. */
const leaveFormGuard: CanDeactivateFn<unknown> = () => {
	const dialog = inject(MatDialog);
	const changes = openChanges(dialog);
	const leave$ = changes
		? askToLeave(changes.question())
				.afterClosed()
				.pipe(map((leave) => leave === true))
		: of(true);
	return leave$.pipe(tap((leave) => leave && closeOpenForm(dialog)));
};

/** What the route of a page with forms takes, for them to be lost only after asking. */
export const LEAVE_FORM = {
	canDeactivate: [leaveFormGuard],
	// "Voltar" may stay on the page and only change its filters: it closes the form just the same. The page also corrects
	// its own address, which takes the person nowhere, and the answer of a form being saved arrives here.
	runGuardsAndResolvers: () =>
		inject(Router).currentNavigation()?.trigger === 'popstate' && !openForm(inject(MatDialog))?.disableClose,
} satisfies Route;
