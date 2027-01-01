export function getExistingDataOptions(records, getValue, getLabel = (_, value) => value) {
    const options = new Map();
    for (const record of records || []) {
        const selectedValues = getValue(record);
        for (const rawValue of Array.isArray(selectedValues) ? selectedValues : [selectedValues]) {
            if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') continue;
            const value = String(rawValue);
            if (!options.has(value)) options.set(value, String(getLabel(record, rawValue)));
        }
    }

    return [...options].map(([value, label]) => ({ value, label }))
        .sort((left, right) => left.label.localeCompare(right.label, 'tr', { numeric: true, sensitivity: 'base' }));
}

export function mergeExistingDataOptions(...groups) {
    const options = new Map();
    for (const option of groups.flat()) {
        if (!options.has(option.value)) options.set(option.value, option.label);
    }

    return [...options].map(([value, label]) => ({ value, label }))
        .sort((left, right) => left.label.localeCompare(right.label, 'tr', { numeric: true, sensitivity: 'base' }));
}
