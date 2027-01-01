export default function DefaultAttachmentIcon({ src, alt = 'Varsayılan görsel' }) {
    if (!src) return null;

    return (
        <img
            src={src}
            alt={alt}
            title={alt}
            loading="lazy"
            style={{
                display: 'block',
                width: '1cm',
                height: '1cm',
                objectFit: 'cover',
                borderRadius: '2px',
            }}
        />
    );
}
