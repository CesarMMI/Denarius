import { formatNumber } from '@angular/common';
import { computed, inject, LOCALE_ID, linkedSignal, Signal } from '@angular/core';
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
	/**
	 * How many rows are selected, in a list of `total` rows. Once all of the list was selected, never fewer than the
	 * marked rows among the loaded ones.
	 */
	count(total: number, loadedIds?: readonly string[]): number;
	/** All of the list was selected through the header. */
	isAll(): boolean;
	/** Changes only when the selection does. */
	readonly changes: Signal<unknown>;
	/** The checkbox of the header, for the ids of the loaded rows in a list of `total` rows. */
	header(loadedIds: readonly string[], total: number): SelectionHeader;
	/** The click on the checkbox of the header: unselects all, selects all of the list or selects the loaded rows. */
	toggleAll(loadedIds: readonly string[], total: number): void;
	/**
	 * After a load: of the rows selected one by one, keeps those among `ids`, the loaded ones. In the mode of all, an
	 * unselected row that is not among them is only forgotten when `ids` are the `whole` list, as it may still be in it.
	 */
	keep(ids: readonly string[], whole?: boolean): void;
	/** Takes a row that was deleted out of the selection. */
	forget(id: string): void;
	/** Unselects everything. */
	clear(): void;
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
	const count = (total: number, loadedIds: readonly string[] = []) => {
		const current = state();
		if (current.mode === 'some') return current.ids.size;
		return Math.max(loadedIds.filter(isSelected).length, total - current.except.size);
	};

	/** Keeps the ids that pass `stays`; the state stays the same object when all of them do. */
	const retain = (stays: (id: string) => boolean) =>
		state.update((current): State => {
			const before = current.mode === 'some' ? current.ids : current.except;
			const after = new Set([...before].filter(stays));
			if (after.size === before.size) return current;
			return current.mode === 'some' ? { mode: 'some', ids: after } : { mode: 'all', except: after };
		});

	/** Where the next click on the header goes: 'none' unselects, 'list' selects all of the list, 'loaded' the loaded rows. */
	function nextClick(loadedIds: readonly string[], total: number) {
		if (total > 0 && count(total, loadedIds) >= total) return 'none';
		const loadedAllSelected = loadedIds.length > 0 && loadedIds.every(isSelected);
		return loadedAllSelected || loadedIds.length >= total ? 'list' : 'loaded';
	}

	return {
		isSelected,
		count,
		isAll: () => state().mode === 'all',
		changes: state.asReadonly(),
		toggle: (id) =>
			state.update((current): State => {
				const ids = new Set(current.mode === 'some' ? current.ids : current.except);
				if (!ids.delete(id)) ids.add(id);
				return current.mode === 'some' ? { mode: 'some', ids } : { mode: 'all', except: ids };
			}),
		header: (loadedIds, total) => {
			const next = nextClick(loadedIds, total);
			const selected = count(total, loadedIds);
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
		keep: (ids, whole = false) => {
			if (state().mode === 'all' && !whole) return;
			const loaded = new Set(ids);
			retain((id) => loaded.has(id));
		},
		forget: (id) => retain((other) => other !== id),
		clear: () => state.set(NOTHING),
	};
}
