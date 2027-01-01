import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('global action button exposes consistent icons and visible labels', async () => {
    const component = await readFile(new URL('./ActionButton.jsx', import.meta.url), 'utf8');

    for (const action of ['add', 'edit', 'delete', 'refresh', 'cancel', 'save']) {
        assert.match(component, new RegExp(`${action}: \\(`), `missing ${action} icon`);
    }
    assert.match(component, /<span className="hys-action-button__label">\{children\}<\/span>/);
    assert.match(component, /aria-label=\{props\['aria-label'\] \|\| label\}/);
    assert.match(component, /hys-action-button--\$\{variant\}/);
});

test('API response reader safely handles JSON and plain-text errors', async () => {
    const { getApiErrorMessage, readApiJson } = await import('../apiClient.js');

    const json = await readApiJson({
        text: async () => JSON.stringify({ message: 'USD için geçerli alış kuru bulunamadı.' }),
    }, 'Finans hareketi kaydedilemedi.');
    assert.deepEqual(json, { message: 'USD için geçerli alış kuru bulunamadı.' });

    await assert.rejects(
        readApiJson({
            text: async () => 'System.InvalidOperationException: USD için geçerli alış kuru bulunamadı.',
        }, 'Finans hareketi kaydedilemedi.'),
        /USD için geçerli alış kuru bulunamadı/
    );
    assert.equal(
        getApiErrorMessage({ title: 'One or more validation errors occurred.', errors: { Lines: ['Satır 1: etkin bir para birimi seçilmelidir.'] } }, 'Finans hareketi kaydedilemedi.'),
        'Lines: Satır 1: etkin bir para birimi seçilmelidir.'
    );
    assert.match(
        getApiErrorMessage({ traceId: 'test-trace' }, 'Finans hareketi kaydedilemedi.', 500),
        /HTTP 500.*test-trace/
    );
    assert.equal(
        getApiErrorMessage({ message: 'Cari hesabı bulunamadı.' }, 'Finans hareketi kaydedilemedi.', 400),
        'Cari hesabı bulunamadı. (HTTP 400)'
    );
    assert.equal(
        getApiErrorMessage({ detail: 'SqlException: INSERT failed.', traceId: 'finance-trace' }, 'Finans hareketi kaydedilemedi.', 500),
        'SqlException: INSERT failed. (HTTP 500, izleme kodu: finance-trace)'
    );
});

test('usage guide contains the global action button UX rule', async () => {
    const guide = await readFile(new URL('../data/userGuide.json', import.meta.url), 'utf8');
    const parsed = JSON.parse(guide);
    const entry = parsed.find((item) => item.id === 'action-buttons');

    assert.ok(entry);
    assert.equal(
        entry.steps[0],
        'Ekle, Düzenle, Sil, Yenile gibi işlem butonları ikonla birlikte görünür etiket taşımalı; VAZGEÇ yanındaki dahil, etiketsiz/icon-only işlem butonu bırakılmamalı.'
    );
    assert.equal(entry.category, 'Kurallar');
});

test('finance movement and line footers use labeled global action buttons', async () => {
    const page = await readFile(new URL('../pages/FinanceMovementsPage.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(page, /<button[^>]*className="finance-primary"/);
    assert.doesNotMatch(page, /<button[^>]*onClick=\{\(\) => openLineEditor\(\)\}/);
    assert.doesNotMatch(page, /<button[^>]*onClick=\{\(\) => removeLine\(index\)\}/);
    assert.match(page, /<ActiveCancelActions checked=\{form\.isActive\}[\s\S]*onCancel=\{closeEditor\}[\s\S]*cancelLabel="Vazgeç"/);
    const movementFooters = [...page.matchAll(/<footer className="finance-modal-footer">[\s\S]*?<\/footer>/g)];
    assert.ok(movementFooters.length > 0);
    for (const footer of movementFooters) {
        assert.doesNotMatch(footer[0], /<ActionButton action="cancel" variant="secondary" onClick=\{closeEditor\}/);
    }
    assert.match(page, /<div className="finance-lines-header">[\s\S]*?<ActionButton action="add" variant="secondary" onClick=\{\(\) => openLineEditor\(\)\}>Satır Ekle/);
    assert.match(page, /<ActionButton action="save" variant="secondary" type="submit"/);
    assert.match(page, /<ActionButton action=\{editingLineIndex === null \? 'add' : 'edit'\} variant="secondary" type="submit">/);
    assert.match(page, /\{editingLineIndex === null \? 'Satırı ekle' : 'Satırı güncelle'\}/);
});

test('all client JSX files avoid legacy target action buttons and icon-only symbols', async () => {
    const { readdir, readFile: read } = await import('node:fs/promises');
    const srcUrl = new URL('../', import.meta.url);
    const srcPath = srcUrl.pathname.replace(/^\/([A-Z]:)/, '$1');

    const walk = async (directory) => {
        const entries = await readdir(directory, { withFileTypes: true });
        const files = [];
        for (const entry of entries) {
            const path = `${directory}/${entry.name}`;
            if (entry.isDirectory()) files.push(...await walk(path));
            else if (entry.name.endsWith('.jsx')) files.push(path);
        }
        return files;
    };

    const files = await walk(srcPath);
    for (const file of files) {
        const content = await read(file, 'utf8');
        assert.doesNotMatch(
            content,
            /<button(?![^>]*role="menuitem")[^>]*>[^<]*(Ekle|Düzenle|Sil|Yenile|Vazgeç|İptal)[^<]*<\/button>/,
            `${file} contains a legacy action button`
        );
        assert.doesNotMatch(
            content,
            />\s*(×|➤|🖨)\s*<\/button>/,
            `${file} contains an icon-only action button`
        );
    }
});
