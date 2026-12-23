import { formatNumber } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MAX_DELETE } from '../../types/transaction-batch-delete';

/** "Excluir <N>" for the selected transactions, with why it can't delete them or that it is working. */
@Component({
	selector: 'app-delete-selected-button',
	templateUrl: './delete-selected-button.html',
	styleUrl: './delete-selected-button.scss',
	imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
})
export class DeleteSelectedButton {
	/** How many transactions are selected. */
	readonly count = input.required<number>();
	/** True while the page finds out which transactions are selected. */
	readonly busy = input(false);
	/** True while the list is loaded again. */
	readonly reloading = input(false);
	/** Asks to delete the selected transactions; never while the button is disabled. */
	readonly deleteSelected = output<void>();

	private readonly locale = inject(LOCALE_ID);

	protected readonly number = computed(() => formatNumber(this.count(), this.locale));
	protected readonly overLimit = computed(() => this.count() > MAX_DELETE);
	protected readonly disabled = computed(() => this.busy() || this.reloading() || this.overLimit());
	protected readonly limitReason = `Selecione até ${formatNumber(MAX_DELETE, this.locale)} para excluir.`;
}
