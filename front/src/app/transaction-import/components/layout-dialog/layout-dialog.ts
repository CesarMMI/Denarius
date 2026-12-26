import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { draftToReading, readingToDraft } from '../../reading/reading-draft';
import { ImportLayoutInput, ImportReading } from '../../types/import-layout';
import { ReadingForm } from '../reading-form/reading-form';

/** "Novo layout" and "Salvar layout" come from the import and keep the reading as it is; "Editar layout" edits it too. */
export type LayoutDialogMode = 'new' | 'save' | 'edit';

export interface LayoutDialogData {
	mode: LayoutDialogMode;
	/** The name to start with: empty for a new layout, the name of the layout otherwise. */
	name: string;
	/** The default account and category to start with; one that is not in the lists starts as "Nenhuma". */
	accountId: string | null;
	categoryId: string | null;
	/** The reading the layout is saved with; in "edit" mode, the one shown in the form. */
	reading: ImportReading;
	accounts: Account[];
	categories: Category[];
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
export class LayoutDialog {
	protected readonly data = inject<LayoutDialogData>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<LayoutDialog, ImportLayoutInput>>(MatDialogRef);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly injector = inject(Injector);

	protected readonly title = TITLES[this.data.mode];
	protected readonly nameMaxLength = 100;
	protected readonly none = NONE;

	/** True from "Salvar" until the API answers: the dialog can't be saved again, cancelled or closed meanwhile. */
	protected readonly saving = signal(false);

	/** The definition being edited; only the "edit" mode shows it. */
	protected readonly draft = signal(readingToDraft(this.data.reading));

	protected readonly form = new FormGroup({
		name: new FormControl(this.data.name, { nonNullable: true, validators: [Validators.required] }),
		accountId: new FormControl(this.known(this.data.accountId, this.data.accounts), { nonNullable: true }),
		categoryId: new FormControl(this.known(this.data.categoryId, this.data.categories), { nonNullable: true }),
	});

	/** A default that is not in the list (deleted since) starts as "Nenhuma". */
	private known(id: string | null, list: { id: string }[]) {
		return id !== null && list.some((item) => item.id === id) ? id : NONE;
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
		this.saving.set(true);
		this.dialogRef.disableClose = true;
		this.form.disable({ emitEvent: false });
		// The page shows the outcome; a refusal leaves the dialog open with what was typed.
		this.data.save(input).subscribe({
			next: () => this.dialogRef.close(input),
			error: () => {
				this.saving.set(false);
				this.dialogRef.disableClose = false;
				this.form.enable({ emitEvent: false });
			},
		});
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
