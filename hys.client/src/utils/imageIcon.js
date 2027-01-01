const IMAGE_FILE_PATTERN = /\.(png|jpe?g|gif|webp)$/i;
const ICON_SIZE = 128;

export async function createImageIconFile(file) {
    const isImage = file.type.toLowerCase().startsWith('image/') || IMAGE_FILE_PATTERN.test(file.name);
    if (!isImage) return file;

    const bitmap = await createImageBitmap(file);
    try {
        const canvas = document.createElement('canvas');
        canvas.width = ICON_SIZE;
        canvas.height = ICON_SIZE;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Görsel simgesi oluşturulamadı.');

        const scale = Math.max(ICON_SIZE / bitmap.width, ICON_SIZE / bitmap.height);
        const width = bitmap.width * scale;
        const height = bitmap.height * scale;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
        context.drawImage(bitmap, (ICON_SIZE - width) / 2, (ICON_SIZE - height) / 2, width, height);

        const blob = await new Promise((resolve, reject) => {
            canvas.toBlob(
                (result) => result ? resolve(result) : reject(new Error('Görsel simgesi JPEG olarak kaydedilemedi.')),
                'image/jpeg',
                0.85,
            );
        });
        const baseName = (file.name.replace(/\.[^/.]+$/, '') || 'image').slice(0, 246);
        return new File([blob], `${baseName}-icon.jpg`, {
            type: 'image/jpeg',
            lastModified: file.lastModified,
        });
    } finally {
        bitmap.close?.();
    }
}
