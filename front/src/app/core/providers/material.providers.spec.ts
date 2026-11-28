import { TestBed } from '@angular/core/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';
import { provideMaterial } from './material.providers';

describe('provideMaterial', () => {
	beforeEach(() => TestBed.configureTestingModule({ providers: [provideMaterial()] }));

	it('should outline the form fields and size their hints to the content', () => {
		expect(TestBed.inject(MAT_FORM_FIELD_DEFAULT_OPTIONS)).toEqual({ appearance: 'outline', subscriptSizing: 'dynamic' });
	});

	it('should show the tooltips after 500 ms and hide them after 200 ms', () => {
		expect(TestBed.inject(MAT_TOOLTIP_DEFAULT_OPTIONS)).toEqual({ showDelay: 500, hideDelay: 200 });
	});
});
