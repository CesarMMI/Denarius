import { withoutRepeats } from './paged-list';

describe('withoutRepeats', () => {
	const items = (...ids: string[]) => ids.map((id) => ({ id }));

	it('should add the batch after the current items, in order', () => {
		expect(withoutRepeats(items('b', 'a'), items('d', 'c'))).toEqual(items('b', 'a', 'd', 'c'));
	});

	it('should leave out the items of the batch that are already there, keeping the current ones', () => {
		const current = [{ id: 'a', name: 'current' }];

		expect(
			withoutRepeats(current, [
				{ id: 'a', name: 'batch' },
				{ id: 'b', name: 'batch' },
			]),
		).toEqual([
			{ id: 'a', name: 'current' },
			{ id: 'b', name: 'batch' },
		]);
	});

	it('should leave out the items repeated inside the batch', () => {
		expect(withoutRepeats([], items('a', 'b', 'a'))).toEqual(items('a', 'b'));
	});
});
