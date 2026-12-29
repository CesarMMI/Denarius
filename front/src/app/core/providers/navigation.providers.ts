import { makeEnvironmentProviders } from '@angular/core';
import { provideRouter, Routes, TitleStrategy, withRouterConfig } from '@angular/router';
import { PageTitle } from '../injectables/page-title';

export const provideNavigation = (routes: Routes) =>
	makeEnvironmentProviders([
		// After a guard refuses the browser's "Voltar", the history goes back to the entry of the page in use. The default
		// rewrites the entry it had gone to instead, and the next "Voltar" skips a page.
		provideRouter(routes, withRouterConfig({ canceledNavigationResolution: 'computed' })),
		{
			provide: TitleStrategy,
			useClass: PageTitle,
		},
	]);
