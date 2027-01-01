import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Material card editing exposes recipe lines for mamul categories', async () => {
    const page = await readFile(new URL('./ItemsPage.jsx', import.meta.url), 'utf8');

    assert.match(page, /<option value="Yarı Mamül">Yarı Mamül<\/option>/);
    assert.match(page, /<option value="Mamül">Mamül<\/option>/);
    assert.match(page, /api\/material-recipes\/by-item/);
    assert.match(page, /Malzeme Satırı Ekle/);
    assert.match(page, /item\.isActive && \(editingId === null \|\| Number\(item\.id\) !== Number\(editingId\)\)/);
});

test('material editor separates details, recipe, and attachments while keeping list and filter views', async () => {
    const page = await readFile(new URL('./ItemsPage.jsx', import.meta.url), 'utf8');

    assert.match(page, /<PageViewTabs activeView="list" onChange=\{\(view\) => setIsFilterView\(view === 'filters'\)\} \/>/);
    assert.match(page, /aria-label="Malzeme düzenleme sekmeleri"/);
    for (const [tab, label] of [['details', 'Malzeme Bilgileri'], ['recipe', 'Reçete'], ['attachments', 'Dosyalar']]) {
        assert.match(page, new RegExp(`\\['${tab}', '${label}'\\]`));
        assert.match(page, new RegExp(`id="item-editor-panel-${tab}"`));
    }
    assert.match(page, /Dosya eklemek için önce malzeme kartını kaydedin/);
});

test('expanded material details show movement and available recipe tabs', async () => {
    const page = await readFile(new URL('./ItemsPage.jsx', import.meta.url), 'utf8');

    assert.match(page, /MOVEMENTS_BY_ITEM_URL/);
    assert.match(page, /RECIPES_BY_ITEM_URL/);
    assert.match(page, /aria-label=\{`\$\{item\.code\} malzeme detayları`\}/);
    assert.match(page, /aria-selected=\{detailTab === 'movements'\}[\s\S]*Hareketler/);
    assert.match(page, /detailRecipeLoading \|\| detailRecipeError \|\| detailRecipe/);
    assert.match(page, /aria-selected=\{detailTab === 'recipe'\}[\s\S]*Reçete/);
    assert.match(page, /detailRecipe\.lines\.map/);
    assert.match(page, /detailError \?[\s\S]*role="alert"/);
});

test('expanded movement and recipe tables persist resizable column widths', async () => {
    const [page, headers] = await Promise.all([
        readFile(new URL('./ItemsPage.jsx', import.meta.url), 'utf8'),
        readFile(new URL('../components/PaginationBar.jsx', import.meta.url), 'utf8'),
    ]);

    assert.match(page, /useTablePreferences\('item-detail-movements'/);
    assert.match(page, /useTablePreferences\('item-detail-recipes'/);
    assert.match(page, /data-column-resize-container="true"/);
    assert.match(page, /scrollContainer\.scrollLeft - startScrollLeft/);
    assert.match(page, /onResizeStart=\{\(event\) => resizeColumn\(event, column\.key, detailMovementColumnWidths, setDetailMovementColumnWidths\)\}/);
    assert.match(page, /onResizeStart=\{\(event\) => resizeColumn\(event, column\.key, detailRecipeColumnWidths, setDetailRecipeColumnWidths\)\}/);
    assert.match(headers, /export function ResizableTh[\s\S]*onMouseDown=\{onResizeStart\}/);
});
