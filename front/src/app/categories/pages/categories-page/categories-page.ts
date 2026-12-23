import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize, Observable, tap } from 'rxjs';
import { PageHeader } from '../../../shared/page-header/page-header';
import { infiniteList } from '../../../shared/paging/infinite-list';
import { ListCounter } from '../../../shared/paging/list-counter/list-counter';
import { ListMore } from '../../../shared/paging/list-more/list-more';
import { listSelection } from '../../../shared/paging/list-selection';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { CategoriesFilters } from '../../components/categories-filters/categories-filters';
import { CategoriesTable } from '../../components/categories-table/categories-table';
import { CategoryForm, CategoryFormData } from '../../components/category-form/category-form';
import { CategoriesService } from '../../services/categories.service';
import { Category } from '../../../shared/categories/category';
import { CategoryFilters } from '../../types/category-filters';

@Component({
	selector: 'app-categories-page',
	templateUrl: './categories-page.html',
	styleUrl: './categories-page.scss',
	imports: [
		MatButtonModule,
		MatCardModule,
		MatIconModule,
		MatProgressBarModule,
		MatTooltipModule,
		PageHeader,
		CategoriesFilters,
		CategoriesTable,
		ListCounter,
		ListMore,
	],
})
export class CategoriesPage {
	private readonly categoriesService = inject(CategoriesService);
	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);

	/** The filters and the sort only notify, and reload the list, when their content changes. */
	protected readonly filters = signal<CategoryFilters>(
		{ name: '', withTransaction: '', month: null },
		{ equal: shallowEqual },
	);

	protected readonly sort = signal<Sort>({ active: 'name', direction: 'asc' }, { equal: shallowEqual });

	/** The selected rows; a change of the filters or of the sort clears them. */
	protected readonly selection = listSelection(() => [this.filters(), this.sort()]);
	/** The categories in batches: a change of the filters or of the sort starts over, and a reload keeps what is loaded. */
	protected readonly categories = infiniteList({
		query: () => ({ filters: this.filters(), sort: this.sort() }),
		fetch: ({ filters, sort }, page) => this.categoriesService.list(filters, sort, page),
		onLoaded: (loaded, whole) =>
			this.selection.keep(
				loaded.map((category) => category.id),
				whole,
			),
	});

	/** The ids of the loaded rows, which the counter looks at. */
	protected readonly loadedIds = computed(() => this.categories.items().map((category) => category.id));

	/** The ids of the categories being deleted, from the click until they leave the list or the API refuses. */
	protected readonly deleting = signal<ReadonlySet<string>>(new Set());
	/** How many undone deletions are being restored; they may overlap. */
	protected readonly restoring = signal(0);

	protected openForm(category?: Category) {
		const data: CategoryFormData = {
			category,
			save: (input) =>
				category
					? this.save(this.categoriesService.update(category.id, input), 'Categoria salva.')
					: this.save(this.categoriesService.create(input), 'Categoria criada.'),
		};
		this.dialog.open(CategoryForm, { data });
	}

	/** The API refuses to delete a category with transactions, and its error says so. */
	protected delete({ id, name, color }: Category) {
		// Another request for the same row would be refused, and its error would replace the offer to undo.
		if (this.deleting().has(id)) return;
		this.deleting.update((ids) => new Set(ids).add(id));
		this.categoriesService.delete(id).subscribe({
			// The id stays in `deleting`, so the row stays blocked until it leaves the list: ids are never reused.
			next: () => {
				this.selection.forget(id);
				this.categories.reload();
				// The API has no undelete, so undoing creates the category again.
				this.snackBar
					.open('Categoria excluída.', 'Desfazer', { duration: 5000 })
					.onAction()
					.subscribe(() => this.restore(this.categoriesService.create({ name, color })));
			},
			error: (error: HttpErrorResponse) => {
				this.deleting.update((ids) => new Set([...ids].filter((other) => other !== id)));
				this.showError(error, 'Não foi possível excluir a categoria.');
			},
		});
	}

	private restore(request: Observable<unknown>) {
		this.restoring.update((count) => count + 1);
		this.save(request.pipe(finalize(() => this.restoring.update((count) => count - 1))), 'Categoria restaurada.')
			// save() already showed the error.
			.subscribe({ error: () => undefined });
	}

	/** The request, showing the outcome: on success the message and a reload, on refusal the error. */
	private save(request: Observable<unknown>, message: string) {
		return request.pipe(
			tap({
				next: () => {
					this.snackBar.open(message, undefined, { duration: 3000 });
					this.categories.reload();
				},
				error: (error: HttpErrorResponse) => this.showError(error, 'Não foi possível salvar a categoria.'),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
