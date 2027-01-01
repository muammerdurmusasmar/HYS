import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('material picker is layered above its movement editor', async () => {
    const [page, styles] = await Promise.all([
        readFile(new URL('./ItemMovementsPage.jsx', import.meta.url), 'utf8'),
        readFile(new URL('../index.css', import.meta.url), 'utf8'),
    ]);

    assert.match(page, /hys-full-page-editor hys-full-page-editor--topmost/);
    assert.match(styles, /\.hys-full-page-editor--topmost\s*\{[^}]*z-index:\s*2100\s*!important;/s);
});

test('material movement list uses a page filter view with movement and balance filters', async () => {
    const page = await readFile(new URL('./ItemMovementsPage.jsx', import.meta.url), 'utf8');

    assert.match(page, /Başlangıç Tarihi/);
    assert.match(page, /Bitiş Tarihi/);
    assert.match(page, /Çıkış Ambarı/);
    assert.match(page, /Giriş Ambarı/);
    assert.match(page, /getExistingDataOptions\(INVENTORY_OPERATION_TYPE_OPTIONS/);
    assert.match(page, /Hareket Türü/);
    assert.match(page, /Malzeme Hareket Detayı/);
    assert.match(page, /cancelLabel=\{`Vazgeç \(\$\{shortcutMap\.CLOSE_MODAL\}\)`\}/);
    assert.match(page, /pageSize: 50/);
    assert.match(page, /PageFilterView title=\{viewMode === 'movements' \? 'Stok Hareketleri' : 'Canlı Stok Bakiyesi'\}/);
    assert.match(page, /onClear=\{clearFilters\}/);
    assert.match(page, /setAppliedMovementFilters/);
    assert.match(page, /movementLines\.map/);
    assert.match(page, /Satır Ekle/);
    assert.match(page, /MOVEMENTS_URL\}\/batch/);
    assert.match(page, /Malzeme Listesi/);
    assert.match(page, /itemTotalPages/);
});
