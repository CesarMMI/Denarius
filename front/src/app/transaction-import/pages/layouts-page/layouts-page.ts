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
import { take } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { lastLoaded } from '../../../shared/dialog-choices/dialog-choices';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ListPaginator } from '../../../shared/paging/list-paginator/list-paginator';
import { PagedList } from '../../../shared/paging/paged-list';
import { urlPaging } from '../../../shared/paging/url-paging';
import { quotedName } from '../../../shared/quoted-name/quoted-name';
import { reloadWhenIdle } from '../../../shared/reload-when-idle/reload-when-idle';
import { rowSaving } from '../../../shared/row-saving/row-saving';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import { LayoutsTable } from '../../components/layouts-table/layouts-table';
import { ImportLayoutsService } from '../../services/import-layouts.service';
import { ImportLayout } from '../../types/import-layout';

/** The saved layouts: they are edited and deleted here, and created only when importing a file (FR-041 to FR-043). */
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
	protected readonly saving = rowSaving({
		reload: this.reloadLayouts,
		failed: 'Não foi possível salvar o layout.',
		missing: () => this.reload(),
	});
	/** What the dialog offers, which changes when a refusal says that something no longer exists. */
	private readonly dialogAccounts = lastLoaded(this.accounts);
	private readonly dialogCategories = lastLoaded(this.categories);

	constructor() {
		this.paging.watch(this.layouts);
	}

	/** The three lists: a default created since would be missing from the other two. */
	protected reload() {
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
			accounts: this.dialogAccounts,
			categories: this.dialogCategories,
			save: (input) => this.saving.save(this.layoutsService.update(layout.id, input), 'Layout salvo.'),
		};
		this.dialog.open(LayoutDialog, { ...FORM_DIALOG, data });
	}

	protected delete({ id, name, defaultAccountId, defaultCategoryId, reading }: ImportLayout) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(id)) return;
		this.deleting.update((ids) => new Set(ids).add(id));
		this.layoutsService.delete(id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				this.reloadLayouts();
				// The API has no undelete, so undoing creates the layout again.
				this.snackBar
					.open(`Layout ${quotedName(name)} excluído.`, 'Desfazer', { duration: 10000 })
					.onAction()
					.pipe(take(1))
					.subscribe(() =>
						this.saving.restore(
							this.layoutsService.create({ name, defaultAccountId, defaultCategoryId, reading }),
							`Layout ${quotedName(name)} restaurado.`,
							`Não foi possível restaurar o layout ${quotedName(name)}.`,
						),
					);
			},
			error: (error: HttpErrorResponse) => {
				this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
				this.saving.showError(error, 'Não foi possível excluir o layout.');
			},
		});
	}
}
