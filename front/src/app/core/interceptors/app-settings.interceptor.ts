import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { delay } from 'rxjs';
import { AppSettings } from '../injectables/app-settings';

/**
 * Sends the relative URLs the services request to `apiUrl`, which must end with `/`
 * (`new URL('categories', 'http://host/api')` drops `api`). Absolute URLs go as they are.
 * The files of the app itself (`public/`) must be requested without the interceptors, through `HttpBackend`.
 * `apiDelay` (ms) holds each response, to see the loading states while developing.
 */
export const appSettingsInterceptor: HttpInterceptorFn = (req, next) => {
	const { apiUrl, apiDelay } = inject(AppSettings).settings;
	if (!apiUrl) return next(req);

	const response = next(req.clone({ url: new URL(req.url, apiUrl).toString() }));
	return apiDelay ? response.pipe(delay(apiDelay)) : response;
};
