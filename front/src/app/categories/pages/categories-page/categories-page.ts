import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { finalize, Observable, tap } from 'rxjs';
import { rowDeletion } from '../../../shared/delete-with-transactions/row-deletion';
import { reloadOnLateChange } from '../../../shared/late-changes/late-changes';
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
import { CategoryListService } from '../../../shared/categories/category-list.service';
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
	private readonly categoryListService = inject(CategoryListService);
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

	/** How many undone deletions are being restored; they may overlap. */
	protected readonly restoring = signal(0);

	private readonly reloadButton = viewChild.required('reloadButton', { read: ElementRef });
	/** "Excluir" of a row: at once, or through a dialog when it has transactions. */
	protected readonly deletion = rowDeletion<Category>({
		list: this.categories,
		selection: this.selection,
		reloadButton: this.reloadButton,
		delete: (id, choice) => this.categoriesService.delete(id, choice),
		countTransactions: (id) => this.categoriesService.countTransactions(id),
		listAll: () => this.categoryListService.listAll(),
		restore: ({ name, color }) => this.restore(this.categoriesService.create({ name, color })),
		noun: 'categoria',
		moveWarning: 'Os gastos por categoria dos relatórios mudam, também os de meses passados.',
		deleteWarning: 'Os saldos das contas e os relatórios mudam, também os de meses passados.',
	});

	constructor() {
		reloadOnLateChange(() => this.reload());
	}

	protected reload() {
		this.deletion.cancel();
		this.categories.reload();
	}

	protected openForm(category?: Category) {
		this.deletion.cancel();
		const data: CategoryFormData = {
			category,
			save: (input) =>
				category
					? this.save(this.categoriesService.update(category.id, input), 'Categoria salva.')
					: this.save(this.categoriesService.create(input), 'Categoria criada.'),
		};
		this.dialog.open(CategoryForm, { data });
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
					this.reload();
				},
				error: (error: HttpErrorResponse) => this.showError(error, 'Não foi possível salvar a categoria.'),
			}),
		);
	}

	private showError(error: HttpErrorResponse, fallback: string) {
		this.snackBar.open(error.error?.detail ?? fallback, 'Fechar', { duration: 5000 });
	}
}
