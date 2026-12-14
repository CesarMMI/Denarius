import { Component, computed, effect, input, model } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
	ColumnRole,
	initialReadingDraft,
	ReadingDraft,
	ReadingDraftField,
	SeparatorOption,
	setColumn,
	validateReadingDraft,
} from '../../reading/reading-draft';
import { DateFormat, ValueFormat } from '../../types/import-layout';

/** The value of "Nenhuma" in the description select, which cannot hold `null`. */
const NO_COLUMN = 0;

const MAX_COLUMNS = 100;

const COLUMN_OF: Record<ColumnRole, 'dateColumn' | 'valueColumn' | 'descriptionColumn'> = {
	date: 'dateColumn',
	value: 'valueColumn',
	description: 'descriptionColumn',
};

const DRAFT_KEYS = Object.keys(initialReadingDraft()) as (keyof ReadingDraft)[];

const FIELDS: ReadingDraftField[] = [
	'otherSeparator',
	'skippedLines',
	'columnCount',
	'dateColumn',
	'valueColumn',
	'descriptionColumn',
];

/**
 * The fields of the reading definition (FR-027). The draft comes by `model` and is the only truth: the form writes into it
 * as the person types, and the errors come from `validateReadingDraft`, shown in the field itself (FR-028).
 */
@Component({
	selector: 'app-reading-form',
	templateUrl: './reading-form.html',
	styleUrl: './reading-form.scss',
	imports: [ReactiveFormsModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule],
})
export class ReadingForm {
	readonly draft = model.required<ReadingDraft>();
	/** Locks every field. */
	readonly disabled = input(false);

	protected readonly noColumn = NO_COLUMN;

	protected readonly form = new FormGroup({
		separator: new FormControl<SeparatorOption>('semicolon', { nonNullable: true }),
		otherSeparator: new FormControl('', { nonNullable: true }),
		skippedLines: new FormControl<number | null>(null),
		hasHeader: new FormControl(false, { nonNullable: true }),
		columnCount: new FormControl<number | null>(null),
		dateColumn: new FormControl<number | null>(null),
		dateFormat: new FormControl<DateFormat>('dayMonthYear', { nonNullable: true }),
		valueColumn: new FormControl<number | null>(null),
		valueFormat: new FormControl<ValueFormat>('commaDecimal', { nonNullable: true }),
		descriptionColumn: new FormControl(NO_COLUMN, { nonNullable: true }),
		invertSign: new FormControl(false, { nonNullable: true }),
	});

	protected readonly errors = computed(() => validateReadingDraft(this.draft()));

	/** Shows the error of a field while the draft has one, with no need to touch the field first. */
	protected readonly matchers = Object.fromEntries(
		FIELDS.map((field) => [field, { isErrorState: () => !!this.errors()[field] }]),
	) as unknown as Record<ReadingDraftField, ErrorStateMatcher>;

	/** The columns the selects offer: up to the number of columns, or to the largest one while it is not valid. */
	protected readonly columns = computed(() => {
		const count = this.errors().columnCount ? MAX_COLUMNS : (this.draft().columnCount as number);
		return Array.from({ length: count }, (_, index) => index + 1);
	});

	constructor() {
		this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.read());

		// A draft that comes from outside (a layout chosen, the changes discarded) fills the fields.
		effect(() => {
			const draft = this.draft();
			if (!sameDraft(draft, this.draftOf())) this.write(draft);
		});

		effect(() => {
			if (this.disabled()) this.form.disable({ emitEvent: false });
			else this.form.enable({ emitEvent: false });
		});
	}

	/** The draft as the fields hold it now. */
	private draftOf(): ReadingDraft {
		const value = this.form.getRawValue();
		return { ...value, descriptionColumn: value.descriptionColumn === NO_COLUMN ? null : value.descriptionColumn };
	}

	private write(draft: ReadingDraft) {
		this.form.setValue({ ...draft, descriptionColumn: draft.descriptionColumn ?? NO_COLUMN }, { emitEvent: false });
	}

	/** The person changed a field: the draft follows, and a column given to a role is taken from the role that had it. */
	private read() {
		const previous = this.draft();
		let result = this.draftOf();
		for (const role of Object.keys(COLUMN_OF) as ColumnRole[]) {
			const key = COLUMN_OF[role];
			if (result[key] !== previous[key]) result = setColumn(result, role, result[key]);
		}
		if (!sameDraft(result, this.draftOf())) this.write(result);
		this.draft.set(result);
	}
}

function sameDraft(a: ReadingDraft, b: ReadingDraft) {
	return DRAFT_KEYS.every((key) => a[key] === b[key]);
}
