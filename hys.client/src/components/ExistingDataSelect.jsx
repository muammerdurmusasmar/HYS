import React from 'react';

export default function ExistingDataSelect({ value, onChange, options, emptyLabel = 'Tümü' }) {
    return (
        <select value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
            <option value="">{emptyLabel}</option>
            {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    );
}
