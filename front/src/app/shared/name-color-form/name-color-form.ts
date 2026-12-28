import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';

/** The colors the dialog offers; a new item starts with the first one. */
const DEFAULT_COLORS = [
	'#F4511E',
	'#F6BF26',
	'#43A047',
	'#8E24AA',
	'#1E88E5',
	'#D81B60',
	'#00897B',
	'#FB8C00',
	'#C0CA33',
	'#78909C',
	'#E53935',
];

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

	protected readonly nameMaxLength = 100;

	/** True from "Salvar" until the API answers: the dialog can't be saved again, cancelled or closed meanwhile. */
	protected readonly saving = signal(false);

	protected readonly colors = DEFAULT_COLORS;

	protected readonly form = new FormGroup({
		name: new FormControl(this.item?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
		color: new FormControl(this.item?.color ?? DEFAULT_COLORS[0], { nonNullable: true }),
	});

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
