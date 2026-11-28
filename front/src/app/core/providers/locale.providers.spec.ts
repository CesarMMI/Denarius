import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { PtBrDateAdapter } from '../injectables/pt-br-date-adapter';
import { provideLocale } from './locale.providers';

describe('provideLocale', () => {
	beforeEach(() => TestBed.configureTestingModule({ providers: [provideLocale()] }));

	it('should use pt-BR as the app locale and the date locale', () => {
		expect(TestBed.inject(LOCALE_ID)).toBe('pt-BR');
		expect(TestBed.inject(MAT_DATE_LOCALE)).toBe('pt-BR');
	});

	it('should read and show dates with the pt-BR adapter and the native formats', () => {
		expect(TestBed.inject(DateAdapter)).toBeInstanceOf(PtBrDateAdapter);
		expect(TestBed.inject(MAT_DATE_FORMATS)).toBe(MAT_NATIVE_DATE_FORMATS);
	});
});
