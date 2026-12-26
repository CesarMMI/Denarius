import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { finalize, Observable, take, tap } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ListPaginator } from '../../../shared/paging/list-paginator/list-paginator';
import { PagedList } from '../../../shared/paging/paged-list';
import { urlPaging } from '../../../shared/paging/url-paging';
import { reloadWhenIdle } from '../../../shared/reload-when-idle/reload-when-idle';
import { DeleteLayoutDialog, DeleteLayoutDialogData } from '../../components/delete-layout-dialog/delete-layout-dialog';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import { LayoutsTable } from '../../components/layouts-table/layouts-table';
import { hasDescription } from '../../reading/reading-draft';
import { ImportLayoutsService } from '../../services/import-layouts.service';
import { ImportLayout } from '../../types/import-layout';

/** The saved layouts: they are edited and deleted here, and created only when importing a file (FR-040 to FR-043). */
@Component({
	selector: 'app-layouts-page',
	templateUrl: './layouts-page.html',
	styleUrl: './layouts-page.scss',
	imports: [
		MatButtonModule,
		MatCardModule,
		MatIconModule,
		MatProgressBarModule,
		MatTooltipModule,
		RouterLink,
		PageHeader,
		LayoutsTable,
		ListPaginator,
	],
})
export class LayoutsPage {
	private readonly layoutsService = inject(ImportLayoutsService);
	private readonly accountListService = inject(AccountListService);
	private readonly categoryListService = inject(CategoryListService);
	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);

	/** The page in use, in the address. */
	protected readonly paging = urlPaging(() => null);
	protected readonly layouts = httpResource<PagedList<ImportLayout>>(() =>
		this.layoutsService.list(this.paging.request()),
	);
	/** Every account and category, for the name and color of the defaults and for the dialog. */
	protected readonly accounts = rxResource({ stream: () => this.accountListService.listAll() });
	protected readonly categories = rxResource({ stream: () => this.categoryListService.listAll() });
	/** Reloads after a change the API accepted, even while the list is already loading. */
	private readonly reloadLayouts = reloadWhenIdle(this.layouts);

	/** The ids of the layouts being deleted, from the click until they leave the list or the API refuses. */
	protected readonly deleting = signal<ReadonlySet<string>>(new Set());
	/** How many undone deletions are being restored; they may overlap. */
	protected readonly restoring = signal(0);

	constructor() {
		this.paging.watch(this.layouts);
	}

	protected retry() {
		this.layouts.reload();
		this.accounts.reload();
		this.categories.reload();
	}

	/** Only reached from a row, which the table shows once the three lists are loaded. */
	protected openEdit(layout: ImportLayout) {
		if (!this.accounts.hasValue() || !this.categories.hasValue()) return;
		const data: LayoutDialogData = {
			mode: 'edit',
			name: layout.name,
			accountId: layout.defaultAccountId,
			categoryId: layout.defaultCategoryId,
			reading: layout.reading,
			accounts: this.accounts.value(),
			categories: this.categories.value(),
			save: (input) =>
				this.save(this.layoutsService.update(layout.id, input), 'Layout salvo.', 'Não foi possível salvar o layout.'),
		};
		this.dialog.open(LayoutDialog, { data });
	}

	protected delete(layout: ImportLayout) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(layout.id)) return;
		if (hasDescription(layout.reading)) this.deleteWithUndo(layout);
		else this.confirmDelete(layout);
	}

	private deleteWithUndo({ id, name, defaultAccountId, defaultCategoryId, reading }: ImportLayout) {
		this.requestDelete(id).subscribe({
			next: () =>
				// The API has no undelete, so undoing creates the layout again.
				this.snackBar
					.open('Layout excluído.', 'Desfazer', { duration: 5000 })
					.onAction()
					.pipe(take(1))
					.subscribe(() => this.restore(this.layoutsService.create({ name, defaultAccountId, defaultCategoryId, reading }))),
			// requestDelete() already showed the error.
			error: () => undefined,
		});
	}

	/** The API would refuse to create it again without the column of the description, so it asks before deleting (FR-064). */
	private confirmDelete({ id, name }: ImportLayout) {
		const data: DeleteLayoutDialogData = {
			name,
			delete: () =>
				this.requestDelete(id).pipe(tap(() => this.snackBar.open('Layout excluído.', undefined, { duration: 3000 }))),
		};
		this.dialog.open(DeleteLayoutDialog, { data });
	}

	/** The deletion, with the row blocked from now until it leaves the list or the API refuses, which it shows. */
	private requestDelete(id: string): Observable<unknown> {
		this.deleting.update((ids) => new Set(ids).add(id));
		return this.layoutsService.delete(id).pipe(
			tap({
				// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
				next: () => this.reloadLayouts(),
				error: (error: HttpErrorResponse) => {
					this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
					this.showError(error, 'Não foi possível excluir o layout.');
				},
			}),
		);
	}

	private restore(request: Observable<unknown>) {
		this.restoring.update((count) => count + 1);
		this.save(
			request.pipe(finalize(() => this.restoring.update((count) => count - 1))),
			'Layout restaurado.',
			'Não foi possível restaurar o layout.',
		)
			// save() already showed the error.
			.subscribe({ error: () => undefined });
	}

	/** The request, showing the outcome: on success the message and a reload, on refusal the error. */
	private save(request: Observable<unknown>, message: string, fallback: string) {
		return request.pipe(
			tap({
				next: () => {
					this.snackBar.open(message, undefined, { duration: 3000 });
					this.reloadLayouts();
				},
				error: (error: HttpErrorResponse) => this.showError(error, fallback),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
