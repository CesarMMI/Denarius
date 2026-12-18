import { PtBrStepperIntl } from './pt-br-stepper-intl';

describe('PtBrStepperIntl', () => {
	it('should name the states of a step in Portuguese', () => {
		const intl = new PtBrStepperIntl();

		expect(intl.completedLabel).toBe('Concluído');
		expect(intl.editableLabel).toBe('Editável');
		expect(intl.optionalLabel).toBe('Opcional');
	});
});
