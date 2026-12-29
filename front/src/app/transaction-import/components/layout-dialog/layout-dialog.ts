import { afterNextRender, Component, effect, ElementRef, inject, Injector, Signal, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { dropMissingChoice } from '../../../shared/dialog-choices/dialog-choices';
import { dialogSaving } from '../../../shared/dialog-saving/dialog-saving';
import { FormDialog, unsavedChanges } from '../../../shared/unsaved-changes/unsaved-changes';
import { quotedName } from '../../../shared/quoted-name/quoted-name';
import { comparableReading, draftToReading, readingToDraft } from '../../reading/reading-draft';
import { ImportLayoutInput, ImportReading } from '../../types/import-layout';
import { ReadingForm } from '../reading-form/reading-form';

/** "Novo layout" and "Salvar layout" come from the import and keep the reading as it is; "Editar layout" edits it too. */
export type LayoutDialogMode = 'new' | 'save' | 'edit';

export interface LayoutDialogData {
	mode: LayoutDialogMode;
	/** The name to start with: empty for a new layout, the name of the layout otherwise. */
	name: string;
	/** The default account and category to start with; one that is not in the lists is kept, for the API to judge. */
	accountId: string | null;
	categoryId: string | null;
	/** The reading the layout is saved with; in "edit" mode, the one shown in the form. */
	reading: ImportReading;
	accounts: Signal<Account[]>;
	categories: Signal<Category[]>;
	/** Sends the layout to the API; the dialog closes only once it succeeds. */
	save: (input: ImportLayoutInput) => Observable<unknown>;
}

/** The value of "Nenhuma" in the selects, which cannot hold `null`. */
const NONE = '';

const TITLES: Record<LayoutDialogMode, string> = {
	new: 'Novo layout',
	save: 'Salvar layout',
	edit: 'Editar layout',
};

/** A dialog that saves the layout through `save` and closes with it, or closes with nothing when cancelled (FR-035, FR-036, FR-038, FR-042). */
@Component({
	selector: 'app-layout-dialog',
	templateUrl: './layout-dialog.html',
	styleUrl: './layout-dialog.scss',
	imports: [
		ReactiveFormsModule,
		MatButtonModule,
		MatDialogModule,
		MatFormFieldModule,
		MatInputModule,
		MatProgressSpinnerModule,
		MatSelectModule,
		ReadingForm,
	],
})
export class LayoutDialog implements FormDialog {
	protected readonly data = inject<LayoutDialogData>(MAT_DIALOG_DATA);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly injector = inject(Injector);

	protected readonly title = TITLES[this.data.mode];
	protected readonly nameMaxLength = 100;
	protected readonly none = NONE;

	/** The definition being edited; only the "edit" mode shows it. */
	protected readonly draft = signal(readingToDraft(this.data.reading));

	protected readonly form = new FormGroup({
		name: new FormControl(this.data.name, {
			nonNullable: true,
			// `required` takes spaces for a name; the API doesn't.
			validators: [Validators.required, Validators.pattern(/\S/)],
		}),
		accountId: new FormControl(this.data.accountId ?? NONE, { nonNullable: true }),
		categoryId: new FormControl(this.data.categoryId ?? NONE, { nonNullable: true }),
	});

	private readonly dialogSaving = dialogSaving<ImportLayoutInput>(this.form);
	protected readonly saving = this.dialogSaving.saving;
	readonly unsaved = unsavedChanges(() => [this.form.getRawValue(), comparableReading(this.draft())]);

	/** The defaults deleted since: an empty choice is "Nenhuma", which alone would not say that it changed. */
	protected readonly droppedAccount = dropMissingChoice(this.form.controls.accountId, this.data.accounts);
	protected readonly droppedCategory = dropMissingChoice(this.form.controls.categoryId, this.data.categories);
	protected readonly quotedName = quotedName;

	constructor() {
		// The defaults are at the top of the dialog, out of sight of who saves from the end of the definition.
		effect(() => {
			if (!this.droppedAccount() && !this.droppedCategory()) return;
			afterNextRender(
				() =>
					this.host.nativeElement.querySelector('.dropped')?.closest('mat-form-field')?.scrollIntoView({ block: 'nearest' }),
				{ injector: this.injector },
			);
		});
	}

	protected submit() {
		if (this.saving()) return;
		const reading = this.data.mode === 'edit' ? draftToReading(this.draft()) : this.data.reading;
		// An invalid definition shows its errors in its fields.
		if (this.form.invalid || reading === null) return this.focusFirstError();
		const { name, accountId, categoryId } = this.form.getRawValue();
		const input: ImportLayoutInput = {
			name,
			defaultAccountId: accountId === NONE ? null : accountId,
			defaultCategoryId: categoryId === NONE ? null : categoryId,
			reading,
		};
		this.dialogSaving.save(this.data.save(input), input);
	}

	/** The field may be below the fold of the dialog, where a refused "Salvar" would seem to do nothing. */
	private focusFirstError() {
		const selector = '.mat-form-field-invalid input, .mat-form-field-invalid mat-select';
		// The name shows its error only once the submission is rendered.
		afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
			injector: this.injector,
		});
	}
}
