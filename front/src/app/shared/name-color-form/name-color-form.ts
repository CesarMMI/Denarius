import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';
import { ColorsService } from '../colors/colors.service';

/** What a person gives to an account or to a category. */
export interface NameColor {
	name: string;
	color: string;
}

export interface NameColorFormData {
	/** What the title calls it. */
	noun: 'conta' | 'categoria';
	/** The one being edited; without it, a new one is created. */
	item?: NameColor;
	/** Sends the name and the color to the API; the dialog closes only once it succeeds. */
	save: (input: NameColor) => Observable<unknown>;
}

/**
 * The dialog of an account or of a category. It saves what was typed through `save` and closes with it, or closes with
 * nothing when cancelled.
 */
@Component({
	selector: 'app-name-color-form',
	templateUrl: './name-color-form.html',
	styleUrl: './name-color-form.scss',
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
export class NameColorForm {
	private readonly data = inject<NameColorFormData>(MAT_DIALOG_DATA);
	private readonly item = this.data.item;
	protected readonly title = `${this.item ? 'Editar' : 'Nova'} ${this.data.noun}`;
	private readonly dialogRef = inject<MatDialogRef<NameColorForm, NameColor>>(MatDialogRef);
	private readonly colorsService = inject(ColorsService);

	protected readonly nameMaxLength = 100;

	/** True from "Salvar" until the API answers: the dialog can't be saved again, cancelled or closed meanwhile. */
	protected readonly saving = signal(false);

	protected readonly colors = this.colorsService.colors;

	protected readonly form = new FormGroup({
		name: new FormControl(this.item?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
		color: new FormControl(this.item?.color ?? '#000000', { nonNullable: true }),
	});

	constructor() {
		// A new one starts with the first color of the palette.
		effect(() => {
			const [first] = this.colors();
			if (first && !this.item) this.form.controls.color.setValue(first);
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
