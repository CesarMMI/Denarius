import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';
import { ColorsService } from '../../../shared/colors/colors.service';
import { Category, CategoryInput } from '../../../shared/categories/category';

export interface CategoryFormData {
	category?: Category;
	/** Sends the category to the API; the dialog closes only once it succeeds. */
	save: (input: CategoryInput) => Observable<unknown>;
}

/** A dialog that saves the category through `save` and closes with it, or closes with nothing when cancelled. */
@Component({
	selector: 'app-category-form',
	templateUrl: './category-form.html',
	styleUrl: './category-form.scss',
	imports: [
		ReactiveFormsModule,
		MatButtonModule,
		MatDialogModule,
		MatFormFieldModule,
		MatIconModule,
		MatInputModule,
		MatProgressSpinnerModule,
	],
})
export class CategoryForm {
	private readonly data = inject<CategoryFormData>(MAT_DIALOG_DATA);
	protected readonly category = this.data.category;
	private readonly dialogRef = inject<MatDialogRef<CategoryForm, CategoryInput>>(MatDialogRef);
	private readonly colorsService = inject(ColorsService);

	protected readonly nameMaxLength = 100;

	/** True from "Salvar" until the API answers: the dialog can't be saved again, cancelled or closed meanwhile. */
	protected readonly saving = signal(false);

	protected readonly colors = this.colorsService.colors;

	protected readonly form = new FormGroup({
		name: new FormControl(this.category?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
		color: new FormControl(this.category?.color ?? '#000000', { nonNullable: true }),
	});

	constructor() {
		// A new category starts with the first color of the palette.
		effect(() => {
			const [first] = this.colors();
			if (first && !this.category) this.form.controls.color.setValue(first);
		});
	}

	protected submit() {
		if (this.form.invalid || this.saving()) return;
		const input = this.form.getRawValue();
		this.saving.set(true);
		this.dialogRef.disableClose = true;
		// The page shows the outcome; a refusal leaves the dialog open with what was typed.
		this.data.save(input).subscribe({
			next: () => this.dialogRef.close(input),
			error: () => {
				this.saving.set(false);
				this.dialogRef.disableClose = false;
			},
		});
	}
}
