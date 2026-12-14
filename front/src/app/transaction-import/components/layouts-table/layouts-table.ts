import { Component, computed, input, output, Resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { PagedList } from '../../../shared/paging/paged-list';
import { ImportLayout } from '../../types/import-layout';

@Component({
	selector: 'app-layouts-table',
	templateUrl: './layouts-table.html',
	styleUrl: './layouts-table.scss',
	imports: [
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
export class LayoutsTable {
	/** A page of the list. */
	readonly layouts = input.required<Resource<PagedList<ImportLayout> | undefined>>();
	/** Every account and every category: they give the default of each layout its name and color. */
	readonly accounts = input.required<Resource<Account[] | undefined>>();
	readonly categories = input.required<Resource<Category[] | undefined>>();
	/** The ids of the layouts being deleted: their actions are disabled, and "Excluir" shows a spinner. */
	readonly deleting = input<ReadonlySet<string>>(new Set());
	readonly edit = output<ImportLayout>();
	readonly delete = output<ImportLayout>();
	/** "Tentar de novo", shown when any of the three lists fails to load. */
	readonly retry = output<void>();

	protected readonly columns = ['name', 'account', 'category', 'actions'];

	/** Waits for every list. `value()` throws while a resource is in error, `hasValue()` does not. */
	protected readonly rows = computed(() => {
		const layouts = this.layouts();
		return layouts.hasValue() && this.accounts().hasValue() && this.categories().hasValue() ? layouts.value().items : [];
	});

	protected readonly accountById = computed(() => {
		const accounts = this.accounts();
		return new Map((accounts.hasValue() ? accounts.value() : []).map((a) => [a.id, a]));
	});

	protected readonly categoryById = computed(() => {
		const categories = this.categories();
		return new Map((categories.hasValue() ? categories.value() : []).map((c) => [c.id, c]));
	});
}
