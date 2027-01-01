import assert from 'node:assert/strict';
import test from 'node:test';
import { createImageIconFile } from './imageIcon.js';

test('image attachments are center-cropped to square 128px JPEG icons', async () => {
    const originalCreateImageBitmap = globalThis.createImageBitmap;
    const originalDocument = globalThis.document;
    let canvasSize;
    let drawArguments;
    let outputType;

    globalThis.createImageBitmap = async () => ({
        width: 400,
        height: 200,
        close() {},
    });
    globalThis.document = {
        createElement: () => ({
            set width(value) { canvasSize = { ...canvasSize, width: value }; },
            set height(value) { canvasSize = { ...canvasSize, height: value }; },
            getContext: () => ({
                fillRect() {},
                drawImage(...args) { drawArguments = args; },
                set fillStyle(value) { assert.equal(value, '#ffffff'); },
            }),
            toBlob(callback, type) {
                outputType = type;
                callback(new Blob(['icon'], { type }));
            },
        }),
    };

    try {
        const source = new File(['source'], 'product.png', { type: 'image/png' });
        const result = await createImageIconFile(source);

        assert.deepEqual(canvasSize, { width: 128, height: 128 });
        assert.deepEqual(drawArguments.slice(1), [-64, 0, 256, 128]);
        assert.equal(result.name, 'product-icon.jpg');
        assert.equal(result.type, 'image/jpeg');
        assert.equal(outputType, 'image/jpeg');
        assert.equal(result.size, 4);

        const document = new File(['document'], 'specification.pdf', { type: 'application/pdf' });
        assert.equal(await createImageIconFile(document), document);
    } finally {
        if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
        else globalThis.createImageBitmap = originalCreateImageBitmap;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }
});
