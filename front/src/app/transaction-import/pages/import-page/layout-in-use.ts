import { computed, linkedSignal, Signal, signal } from '@angular/core';
import {
	draftToReading,
	initialReadingDraft,
	ReadingDraft,
	readingToDraft,
	sameReading,
} from '../../reading/reading-draft';
import { ImportLayout } from '../../types/import-layout';

/** The value of "Nova definição" in the "Layout" field; the layouts have their ids. */
export const NEW_DEFINITION = 'new';

/** What the layouts are chosen from and what their defaults are looked for in. */
export interface LayoutLists {
	/** `null` until they load. */
	layouts: Signal<ImportLayout[] | null>;
	accounts: Signal<{ id: string }[]>;
	categories: Signal<{ id: string }[]>;
}

/**
 * The layout chosen in the import and what the screen has in its place: the definition, the account and the default
 * category, which the person may change. It says what differs from the layout. It does no HTTP and does not know the
 * file: the page reads it again when this changes.
 */
export class LayoutInUse {
	/** `NEW_DEFINITION`, the id of a layout, or `null` while none is chosen; it starts in "Nova definição" without layouts. */
	readonly choice = linkedSignal<number, string | null>({
		source: () => this.lists.layouts()?.length ?? -1,
		computation: (count, previous) => previous?.value ?? (count === 0 ? NEW_DEFINITION : null),
	});
	readonly selected = computed(() => this.lists.layouts()?.find((layout) => layout.id === this.choice()) ?? null);

	/** The definition as the screen shows it, valid or not. */
	readonly draft = signal<ReadingDraft>(initialReadingDraft());
	/** The definition as the API takes it; `null` while it is invalid. */
	readonly reading = computed(() => draftToReading(this.draft()));
	readonly accountId = signal<string | null>(null);
	readonly categoryId = signal<string | null>(null);

	/** The defaults of the layout; one that is not in the lists (deleted since) counts as none. */
	private readonly defaultAccountId = computed(() => known(this.selected()?.defaultAccountId, this.lists.accounts()));
	private readonly defaultCategoryId = computed(() =>
		known(this.selected()?.defaultCategoryId, this.lists.categories()),
	);

	/** The layout does not give what is empty, so the person knows why it is (FR-030). */
	readonly lacksAccount = computed(() => !!this.selected() && !this.accountId() && !this.defaultAccountId());
	readonly lacksCategory = computed(() => !!this.selected() && !this.categoryId() && !this.defaultCategoryId());

	/** Whether the definition is not saved: "Nova definição", or a layout whose definition was changed (FR-039). */
	readonly definitionUnsaved = computed(() => {
		if (this.choice() === NEW_DEFINITION) return true;
		const layout = this.selected();
		return !!layout && !sameReading(this.draft(), readingToDraft(layout.reading));
	});
	/** What differs between the screen and the layout, by the values (FR-036, FR-057). */
	readonly differences = computed(() => {
		const parts: string[] = [];
		if (!this.selected()) return parts;
		if (this.definitionUnsaved()) parts.push('definição');
		if (this.accountId() !== this.defaultAccountId()) parts.push('conta');
		if (this.categoryId() !== this.defaultCategoryId()) parts.push('categoria');
		return parts;
	});

	constructor(private readonly lists: LayoutLists) {}

	/** Takes the definition, the account and the category of the layout, or the initial definition (FR-030). */
	choose(choice: string) {
		this.dropDefaults();
		this.choice.set(choice);
		const layout = this.selected();
		this.draft.set(layout ? readingToDraft(layout.reading) : initialReadingDraft());
		// Without a default, what was chosen by hand stays.
		this.accountId.update((chosen) => this.defaultAccountId() ?? chosen);
		this.categoryId.update((chosen) => this.defaultCategoryId() ?? chosen);
	}

	/** The defaults of the layout being left go with it, so its account is not taken for the next bank's (FR-069). */
	private dropDefaults() {
		const layout = this.selected();
		if (!layout) return;
		if (this.accountId() === layout.defaultAccountId) this.accountId.set(null);
		if (this.categoryId() === layout.defaultCategoryId) this.categoryId.set(null);
	}

	/** Takes the definition, the account and the category back to the layout, even when it leaves them empty (FR-036). */
	restore() {
		const layout = this.selected();
		if (!layout) return;
		this.draft.set(readingToDraft(layout.reading));
		this.accountId.set(this.defaultAccountId());
		this.categoryId.set(this.defaultCategoryId());
	}
}

function known(id: string | null | undefined, list: { id: string }[]) {
	return list.find((item) => item.id === id)?.id ?? null;
}
