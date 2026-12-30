import { effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Sort } from '@angular/material/sort';
import { ActivatedRoute, NavigationSkipped, NavigationSkippedCode, ParamMap, Router } from '@angular/router';
import { filter } from 'rxjs';
import { DateUtils } from '../date/utils/date-utils';

export interface AddressState {
	/** Takes what the address says; what is missing or invalid goes back to its default. */
	read: (params: ParamMap) => void;
	/** What the address must say: `null`, which leaves the parameter out, for a default. Reads the signals behind it. */
	write: () => Record<string, string | null>;
}

/** Marks the navigations that only write the address, as the page already shows what they bring. */
const WRITING = Symbol('keepInAddress');

/**
 * Keeps the filters of a page in the address, so that "Voltar", a reload and a favorite bring them back. The address
 * comes first when the page opens and whenever it changes by other means: the menu, a link or the history. A change on
 * the page replaces the address, without a new entry in the history. Must be called in an injection context, once the
 * signals that `read` sets exist.
 */
export function keepInAddress({ read, write }: AddressState) {
	const route = inject(ActivatedRoute);
	const router = inject(Router);

	route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
		if (router.currentNavigation()?.extras.info !== WRITING) read(params);
	});
	// The menu item of the open page asks for the address it already has when only a filter kept out of it is in use. The
	// history also comes back to the same address, after the user refuses to leave, and then nothing must change.
	router.events
		.pipe(
			filter((event) => event instanceof NavigationSkipped),
			filter(({ code }) => code === NavigationSkippedCode.IgnoredSameUrlNavigation),
			filter(() => router.currentNavigation()?.trigger === 'imperative'),
			takeUntilDestroyed(),
		)
		.subscribe(() => read(route.snapshot.queryParamMap));

	effect(() => {
		const wanted = write();
		// Writing now would cancel the way to another page. It runs again when the navigation ends, if this page is still open.
		if (router.currentNavigation()) return;
		const current = route.snapshot.queryParamMap;
		if (Object.entries(wanted).every(([name, value]) => current.get(name) === value)) return;
		untracked(() =>
			router.navigate([], {
				relativeTo: route,
				queryParams: wanted,
				queryParamsHandling: 'merge',
				replaceUrl: true,
				info: WRITING,
			}),
		);
	});
}

/** The value of a parameter when it is one of `values`; empty, for no filter, otherwise. */
export function oneOf<const T extends string>(value: string | null, values: readonly T[]): T | '' {
	return values.find((other) => other === value) ?? '';
}

/** The sort of the address, by one of `columns`; `byDefault` when it has none or it is invalid. */
export function readSort(params: ParamMap, columns: readonly string[], byDefault: Sort): Sort {
	const active = params.get('orderBy');
	const asc = oneOf(params.get('asc'), ['true', 'false']);
	if (!active || !columns.includes(active) || !asc) return byDefault;
	return { active, direction: asc === 'true' ? 'asc' : 'desc' };
}

export function writeSort({ active, direction }: Sort, byDefault: Sort) {
	const isDefault = active === byDefault.active && direction === byDefault.direction;
	return { orderBy: isDefault ? null : active, asc: isDefault ? null : String(direction === 'asc') };
}

/** A filter of two choices, or empty for neither. */
export function readFlag(value: string | null): boolean | '' {
	return value === 'true' ? true : value === 'false' ? false : '';
}

export function writeFlag(value: boolean | '' | undefined) {
	return typeof value === 'boolean' ? String(value) : null;
}

/** The month of a page that always has one: the current month is its default. */
export function writeMonth(month: Date | null | undefined) {
	const key = month ? DateUtils.toMonthKey(month) : null;
	return key === DateUtils.toMonthKey(DateUtils.currentMonth()) ? null : key;
}
