import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';
import { dialogSaving } from '../dialog-saving/dialog-saving';
import { FormDialog, unsavedChanges } from '../unsaved-changes/unsaved-changes';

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
export class NameColorForm implements FormDialog {
	private readonly data = inject<NameColorFormData>(MAT_DIALOG_DATA);
	private readonly item = this.data.item;
	protected readonly title = `${this.item ? 'Editar' : 'Nova'} ${this.data.noun}`;

	protected readonly nameMaxLength = 100;

	protected readonly colors = DEFAULT_COLORS;

	protected readonly form = new FormGroup({
		name: new FormControl(this.item?.name ?? '', {
			nonNullable: true,
			// `required` takes spaces for a name; the API doesn't.
			validators: [Validators.required, Validators.pattern(/\S/)],
		}),
		color: new FormControl(this.item?.color ?? DEFAULT_COLORS[0], { nonNullable: true }),
	});

	private readonly dialogSaving = dialogSaving<NameColor>(this.form);
	protected readonly saving = this.dialogSaving.saving;
	readonly unsaved = unsavedChanges(() => this.form.getRawValue());

	/** The custom color picker gives the code in lower case. */
	protected isPicked(color: string) {
		return this.form.controls.color.value.toUpperCase() === color;
	}

	protected submit() {
		if (this.form.invalid || this.saving()) return;
		const input = this.form.getRawValue();
		this.dialogSaving.save(this.data.save(input), input);
	}
}
