import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { keepInAddress, readFlag, readSort, writeFlag, writeSort } from '../../../shared/address/keep-in-address';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { rowDeletion } from '../../../shared/delete-with-transactions/row-deletion';
import { reloadOnLateChange } from '../../../shared/late-changes/late-changes';
import { NameColorForm, NameColorFormData } from '../../../shared/name-color-form/name-color-form';
import { PageHeader } from '../../../shared/page-header/page-header';
import { infiniteList } from '../../../shared/paging/infinite-list';
import { ListCounter } from '../../../shared/paging/list-counter/list-counter';
import { ListMore } from '../../../shared/paging/list-more/list-more';
import { listSelection } from '../../../shared/paging/list-selection';
import { quotedName } from '../../../shared/quoted-name/quoted-name';
import { rowSaving } from '../../../shared/row-saving/row-saving';
import { shallowEqual } from '../../../shared/shallow-equal/shallow-equal';
import { CategoriesFilters } from '../../components/categories-filters/categories-filters';
import { CategoriesTable } from '../../components/categories-table/categories-table';
import { CategoriesService } from '../../services/categories.service';
import { Category } from '../../../shared/categories/category';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { CategoryFilters } from '../../types/category-filters';

const DEFAULT_SORT: Sort = { active: 'name', direction: 'asc' };
const SORT_COLUMNS = ['name', 'transactionCount', 'balance'];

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

	/** The filters and the sort only notify, and reload the list, when their content changes. */
	protected readonly filters = signal<CategoryFilters>(
		{ name: '', withTransaction: '', month: null },
		{ equal: shallowEqual },
	);

	protected readonly sort = signal<Sort>(DEFAULT_SORT, { equal: shallowEqual });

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

	protected readonly saving = rowSaving({
		reload: () => this.reload(),
		failed: 'Não foi possível salvar a categoria.',
	});

	private readonly reloadButton = viewChild.required('reloadButton', { read: ElementRef });
	/** "Excluir" of a row: at once, or through a dialog when it has transactions. */
	protected readonly deletion = rowDeletion<Category>({
		list: this.categories,
		selection: this.selection,
		reloadButton: this.reloadButton,
		delete: (id, choice) => this.categoriesService.delete(id, choice),
		countTransactions: (id) => this.categoriesService.countTransactions(id),
		listAll: () => this.categoryListService.listAll(),
		restore: ({ name, color }) =>
			this.saving.restore(
				this.categoriesService.create({ name, color }),
				`Categoria ${quotedName(name)} restaurada.`,
				`Não foi possível restaurar a categoria ${quotedName(name)}.`,
			),
		noun: 'categoria',
		moveWarning: 'Os gastos por categoria dos relatórios mudam, também os de meses passados.',
		deleteWarning: 'Os saldos das contas e os relatórios mudam, também os de meses passados.',
	});

	constructor() {
		// The name stays out of the address, which the browser keeps in its history.
		keepInAddress({
			read: (params) => {
				this.filters.set({
					name: '',
					withTransaction: readFlag(params.get('withTransaction')),
					month: DateUtils.fromMonthKey(params.get('month')),
				});
				this.sort.set(readSort(params, SORT_COLUMNS, DEFAULT_SORT));
			},
			write: () => {
				const { withTransaction, month } = this.filters();
				return {
					withTransaction: writeFlag(withTransaction),
					month: month ? DateUtils.toMonthKey(month) : null,
					...writeSort(this.sort(), DEFAULT_SORT),
				};
			},
		});
		reloadOnLateChange(() => this.reload());
	}

	protected reload() {
		this.deletion.cancel();
		this.categories.reload();
	}

	protected openForm(category?: Category) {
		this.deletion.cancel();
		const data: NameColorFormData = {
			noun: 'categoria',
			item: category,
			save: (input) =>
				category
					? this.saving.save(this.categoriesService.update(category.id, input), 'Categoria salva.')
					: this.saving.save(this.categoriesService.create(input), 'Categoria criada.'),
		};
		this.dialog.open(NameColorForm, { ...FORM_DIALOG, data });
	}
}
