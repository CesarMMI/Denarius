import { formatNumber } from '@angular/common';
import { computed, inject, LOCALE_ID, linkedSignal } from '@angular/core';
import { shallowEqual } from '../shallow-equal/shallow-equal';

/** What the checkbox of the header shows and what its next click does. */
export interface SelectionHeader {
	checked: boolean;
	indeterminate: boolean;
	/** There are no rows to select. */
	disabled: boolean;
	/** The name and the tooltip of the checkbox: what the next click does. */
	label: string;
}

/** The rows a list has selected, with the checkbox of the header. */
export interface ListSelection {
	isSelected(id: string): boolean;
	toggle(id: string): void;
	/** How many rows are selected, in a list of `total` rows. */
	count(total: number): number;
	/** The checkbox of the header, for the ids of the loaded rows in a list of `total` rows. */
	header(loadedIds: readonly string[], total: number): SelectionHeader;
	/** The click on the checkbox of the header: unselects all, selects all of the list or selects the loaded rows. */
	toggleAll(loadedIds: readonly string[], total: number): void;
	/** After a reload: forgets the rows that are not among `ids`, which are the ones that came back. */
	keep(ids: readonly string[]): void;
}

/**
 * Either the rows that are selected (`some`) or, once all of the list was selected through the header, the rows that
 * were unselected since (`all`). The second needs no ids of rows that were not loaded, and the rows that arrive later
 * come selected, as they are not exceptions.
 */
type State = { mode: 'some'; ids: ReadonlySet<string> } | { mode: 'all'; except: ReadonlySet<string> };

const NOTHING: State = { mode: 'some', ids: new Set() };

/**
 * The selection of the rows of a list. `resetOn` reads the filters and the sort: when it changes, the selection goes
 * back to empty, in the same update. Must be called in an injection context.
 */
export function listSelection(resetOn: () => unknown): ListSelection {
	const locale = inject(LOCALE_ID);
	const reset = computed(resetOn, { equal: shallowEqual });
	const state = linkedSignal<unknown, State>({ source: reset, computation: () => NOTHING });

	const isSelected = (id: string) => {
		const current = state();
		return current.mode === 'some' ? current.ids.has(id) : !current.except.has(id);
	};
	const count = (total: number) => {
		const current = state();
		return current.mode === 'some' ? current.ids.size : Math.max(0, total - current.except.size);
	};

	/** Where the next click on the header goes: 'none' unselects, 'list' selects all of the list, 'loaded' the loaded rows. */
	function nextClick(loadedIds: readonly string[], total: number) {
		if (total > 0 && count(total) >= total) return 'none';
		const loadedAllSelected = loadedIds.length > 0 && loadedIds.every(isSelected);
		return loadedAllSelected || loadedIds.length >= total ? 'list' : 'loaded';
	}

	return {
		isSelected,
		count,
		toggle: (id) =>
			state.update((current): State => {
				const ids = new Set(current.mode === 'some' ? current.ids : current.except);
				if (!ids.delete(id)) ids.add(id);
				return current.mode === 'some' ? { mode: 'some', ids } : { mode: 'all', except: ids };
			}),
		header: (loadedIds, total) => {
			const next = nextClick(loadedIds, total);
			const selected = count(total);
			return {
				checked: next === 'none',
				indeterminate: next !== 'none' && selected > 0,
				disabled: loadedIds.length === 0,
				label:
					loadedIds.length === 0
						? 'Selecionar todas'
						: next === 'none'
							? 'Desmarcar todas'
							: next === 'list'
								? `Selecionar todas as ${formatNumber(total, locale)}`
								: `Selecionar as ${formatNumber(loadedIds.length, locale)} carregadas`,
			};
		},
		toggleAll: (loadedIds, total) => {
			const next = nextClick(loadedIds, total);
			if (next === 'none') state.set(NOTHING);
			else if (next === 'list') state.set({ mode: 'all', except: new Set() });
			else state.set({ mode: 'some', ids: new Set(loadedIds) });
		},
		keep: (ids) => {
			const back = new Set(ids);
			state.update((current) =>
				current.mode === 'some'
					? { mode: 'some', ids: new Set([...current.ids].filter((id) => back.has(id))) }
					: { mode: 'all', except: new Set([...current.except].filter((id) => back.has(id))) },
			);
		},
	};
}
