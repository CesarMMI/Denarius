import { Component, effect, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ColorsService } from '../../../shared/colors/colors.service';
import { Account, AccountInput } from '../../types/account';

/** A dialog that closes with the account to save, or with nothing when cancelled. */
@Component({
	selector: 'app-account-form',
	templateUrl: './account-form.html',
	styleUrl: './account-form.scss',
	imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
})
export class AccountForm {
	protected readonly account = inject<Account | undefined>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<AccountForm, AccountInput>>(MatDialogRef);
	private readonly colorsService = inject(ColorsService);

	protected readonly nameMaxLength = 100;

	protected readonly colors = this.colorsService.colors;

	protected readonly form = new FormGroup({
		name: new FormControl(this.account?.name ?? '', { nonNullable: true, validators: [Validators.required] }),
		color: new FormControl(this.account?.color ?? '#000000', { nonNullable: true }),
	});

	constructor() {
		// A new account starts with the first color of the palette.
		effect(() => {
			const [first] = this.colors();
			if (first && !this.account) this.form.controls.color.setValue(first);
		});
	}

	protected submit() {
		if (this.form.valid) this.dialogRef.close(this.form.getRawValue());
	}
}
