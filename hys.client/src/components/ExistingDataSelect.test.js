import assert from 'node:assert/strict';
import { getExistingDataOptions, mergeExistingDataOptions } from './existingDataOptions.js';
import test from 'node:test';

test('existing-data filter options use distinct non-empty values and readable labels', () => {
    const options = getExistingDataOptions(
        [{ code: 'B2', name: 'Parça' }, { code: 'A1', name: 'Gövde' }, { code: 'B2', name: 'Parça 2' }, { code: '', name: 'Boş' }],
        (record) => record.code,
        (record) => `${record.code} - ${record.name}`,
    );

    assert.deepEqual(options, [
        { value: 'A1', label: 'A1 - Gövde' },
        { value: 'B2', label: 'B2 - Parça' },
    ]);
});

test('existing-data filter options can combine fields without duplicate values', () => {
    const combined = mergeExistingDataOptions(
        getExistingDataOptions([{ code: 'A1' }], (record) => record.code),
        getExistingDataOptions([{ name: 'A1' }, { name: 'Gövde' }], (record) => record.name),
    );

    assert.deepEqual(combined, [
        { value: 'A1', label: 'A1' },
        { value: 'Gövde', label: 'Gövde' },
    ]);
});
