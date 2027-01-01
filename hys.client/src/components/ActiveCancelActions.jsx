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
        <div className="hys-editor-actions" style={{ gridColumn: '1 / -1', ...style }}>
            <div className="hys-editor-action-buttons">
                {submitAction}
                <ActionButton action="cancel" variant="secondary" onClick={onCancel} disabled={disabled}>{cancelLabel}</ActionButton>
            </div>
            {checked !== undefined && onChange && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, fontSize: '13px', fontWeight: 600 }}>
                    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled || activeDisabled} />
                    {activeLabel}
                </label>
            )}
            {children}
        </div>
    );
}
