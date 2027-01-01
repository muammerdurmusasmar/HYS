import ActionButton from './ActionButton';

export default function ActiveCancelActions({
    checked,
    onChange,
    onCancel,
    submitAction,
    cancelLabel = 'İptal',
    activeLabel = 'Aktif',
    disabled = false,
    activeDisabled = false,
    style = {},
    children,
}) {
    return (
        <div style={{ display: 'flex', gridColumn: '1 / -1', alignItems: 'center', flexWrap: 'wrap', gap: '12px', margin: '14px 0', ...style }}>
            {submitAction}
            <ActionButton action="cancel" variant="secondary" onClick={onCancel} disabled={disabled}>{cancelLabel}</ActionButton>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, fontSize: '13px', fontWeight: 600 }}>
                <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled || activeDisabled} />
                {activeLabel}
            </label>
            {children}
        </div>
    );
}
