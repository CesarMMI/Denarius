import { HttpBackend, HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { AppSettingsData } from '../types/app-settings-data';

@Injectable({ providedIn: 'root' })
export class AppSettings {
	private readonly httpClient = new HttpClient(inject(HttpBackend));
	private _settings: AppSettingsData = { apiUrl: '' };

	get settings() {
		return this._settings;
	}

	initialize() {
		return this.httpClient.get<AppSettingsData>('app-settings.json').pipe(
			tap((settings) => {
				this._settings = settings;
			}),
			catchError((error) => {
				console.error('Failed to load app settings:', error);
				return throwError(() => new Error('Failed to load app settings', { cause: error }));
			}),
		);
	}
}
