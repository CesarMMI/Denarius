import { LOCALE_ID, makeEnvironmentProviders } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_NATIVE_DATE_FORMATS } from '@angular/material/core';
import { PtBrDateAdapter } from '../injectables/pt-br-date-adapter';

/**
 * The app in pt-BR: the locale of the pipes and of the datepickers, which also follow `LOCALE_ID`.
 * The Material labels (`PtBrDatepickerIntl`, `PtBrPaginatorIntl`) are provided by the components that use them,
 * since providing them here would pull the datepicker and the paginator into the initial bundle.
 */
export const provideLocale = () => makeEnvironmentProviders([
    {
        provide: LOCALE_ID,
        useValue: 'pt-BR'
    },
    {
        provide: DateAdapter,
        useClass: PtBrDateAdapter
    },
    {
        provide: MAT_DATE_FORMATS,
        useValue: MAT_NATIVE_DATE_FORMATS
    },
]);
