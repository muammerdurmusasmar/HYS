const ICON_PATHS = {
    cancel: (
        <>
            <path d="M18 6 6 18M6 6l12 12" />
        </>
    ),
    add: (
        <>
            <path d="M12 5v14M5 12h14" />
        </>
    ),
    edit: (
        <>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </>
    ),
    detail: (
        <>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
        </>
    ),
    star: (
        <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" />
    ),
    image: (
        <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
        </>
    ),
    delete: (
        <>
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6" />
        </>
    ),
    refresh: (
        <>
            <path d="M20 11a8 8 0 1 0-2.3 5.7" />
            <path d="M20 4v7h-7" />
        </>
    ),
    download: (
        <>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5M12 15V3" />
        </>
    ),
    save: (
        <>
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
            <path d="M17 21v-8H7v8M7 3v5h8" />
        </>
    ),
};

export default function ActionButton({
    action,
    variant = 'primary',
    type = 'button',
    children,
    icon,
    iconOnly = false,
    className = '',
    ...props
}) {
    const iconName = icon || action;
    const label = typeof children === 'string' ? children : undefined;

    return (
        <button
            type={type}
            className={`hys-action-button hys-action-button--${variant}${iconOnly ? ' hys-action-button--icon-only' : ''}${className ? ` ${className}` : ''}`}
            data-new-record={action === 'add' ? 'true' : undefined}
            data-popup-close={action === 'cancel' ? 'true' : undefined}
            {...props}
            aria-label={props['aria-label'] || label}
            title={props.title || label}
        >
            {iconName && ICON_PATHS[iconName] ? (
                <svg
                    className="hys-action-button__icon"
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    {ICON_PATHS[iconName]}
                </svg>
            ) : null}
            <span className="hys-action-button__label">{children}</span>
        </button>
    );
}
