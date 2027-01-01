import usePageIconSize from '../hooks/usePageIconSize';

export default function DefaultAttachmentIcon({ src, alt = 'Varsayılan görsel', pageId }) {
    const size = usePageIconSize(pageId);
    if (!src) return null;

    return (
        <img
            src={src}
            alt={alt}
            title={alt}
            loading="lazy"
            style={{
                display: 'block',
                width: `${size.widthCm}cm`,
                height: `${size.heightCm}cm`,
                objectFit: 'cover',
                borderRadius: '2px',
            }}
        />
    );
}
