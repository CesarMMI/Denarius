import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, output, Resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { PagedList } from '../../../shared/paging/paged-list';
import { Category } from '../../../shared/categories/category';

@Component({
	selector: 'app-categories-table',
	templateUrl: './categories-table.html',
	styleUrl: './categories-table.scss',
	imports: [
		CurrencyPipe,
		RouterLink,
		MatButtonModule,
		MatChipsModule,
		MatIconModule,
		MatProgressSpinnerModule,
		MatTableModule,
		MatTooltipModule,
		MatChipColor,
	],
})
export class CategoriesTable {
	/** A page of the list. */
	readonly categories = input.required<Resource<PagedList<Category> | undefined>>();
	/** The ids of the categories being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<Category>();
	readonly delete = output<Category>();

	protected readonly columns = ['name', 'transactionCount', 'balance', 'actions'];

	/** `value()` throws while the resource is in error, `hasValue()` does not. */
	protected readonly rows = computed(() => {
		const categories = this.categories();
		return categories.hasValue() ? categories.value().items : [];
	});
}
