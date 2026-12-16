import { Injectable } from '@angular/core';
import { MatStepperIntl } from '@angular/material/stepper';

/** The labels that name the state of a step to screen readers, in Portuguese. */
@Injectable()
export class PtBrStepperIntl extends MatStepperIntl {
	override completedLabel = 'Concluído';
	override editableLabel = 'Editável';
	override optionalLabel = 'Opcional';
}
