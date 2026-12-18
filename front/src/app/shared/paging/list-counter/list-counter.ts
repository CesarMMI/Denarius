import { formatNumber } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';

/** "120 transações · 3 selecionadas": the total of a list and how many rows are selected; nothing without a total. */
@Component({
	selector: 'app-list-counter',
	// The live region is always there, so assistive technologies announce what it comes to say.
	template: `<p role="status">{{ text() }}</p>`,
	styles: `
		p {
			margin: 0;
			padding: 8px 16px;
			color: var(--mat-sys-on-surface-variant);
			font: var(--mat-sys-body-medium);
		}

		p:empty {
			padding: 0;
		}
	`,
})
export class ListCounter {
	/** How many rows the list has, across every batch. */
	readonly total = input.required<number>();
	/** How many rows are selected. */
	readonly selected = input(0);
	/** The name of one item: "transação". */
	readonly singular = input.required<string>();
	/** The name of several items: "transações". */
	readonly plural = input.required<string>();

	private readonly locale = inject(LOCALE_ID);

	protected readonly text = computed(() => {
		const total = this.total();
		if (total <= 0) return '';
		const number = (value: number) => formatNumber(value, this.locale);
		const items = `${number(total)} ${total === 1 ? this.singular() : this.plural()}`;
		const selected = this.selected();
		return selected > 0 ? `${items} · ${number(selected)} ${selected === 1 ? 'selecionada' : 'selecionadas'}` : items;
	});
}
