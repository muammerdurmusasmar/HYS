import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('item form loads and persists material classifications with dependent selections', async () => {
    const page = await readFile(new URL('./ItemsPage.jsx', import.meta.url), 'utf8');
    const controller = await readFile(new URL('../../../HYS/Controllers/ItemsController.cs', import.meta.url), 'utf8');

    for (const [field, constant, path, label] of [
        ['materialScopeId', 'MATERIAL_SCOPES_URL', 'material-scopes', 'Kapsam'],
        ['materialGroupId', 'MATERIAL_GROUPS_URL', 'material-groups', 'Grup'],
        ['materialSubgroupId', 'MATERIAL_SUBGROUPS_URL', 'material-subgroups', 'Alt Grup'],
        ['materialSpecialCodeId', 'MATERIAL_SPECIAL_CODES_URL', 'material-special-codes', 'Özel Kod'],
        ['materialCategoryId', 'MATERIAL_CATEGORIES_URL', 'material-categories', 'Kategori'],
    ]) {
        assert.match(page, new RegExp(`const ${constant} = 'https:\\/\\/localhost:7027\\/api\\/${path}'`));
        assert.match(page, new RegExp(`${field}: Number\\(formData\\.${field}\\) \\|\\| null`));
        assert.match(page, new RegExp(`${field}: item\\.${field} \\? String\\(item\\.${field}\\) : ''`));
        if (field === 'materialSpecialCodeId') {
            assert.match(page, /Özel Kod\s+<select value=\{formData\.materialSpecialCodeId\}/);
        } else {
            assert.ok(page.includes(`>${label}</label>`), `${label} selection is rendered`);
        }
        assert.ok(page.includes(path));
        assert.match(page, new RegExp(`'${field.replace('Id', '')}'`));
    }

    assert.match(page, /group\.materialScopeId === Number\(formData\.materialScopeId\)/);
    assert.match(page, /subgroup\.materialGroupId === Number\(formData\.materialGroupId\)/);
    assert.match(page, /materialGroupId: '',\s+materialSubgroupId: '',/);
    assert.match(page, /materialSubgroupId: '',/);

    for (const [field, key, label] of [
        ['MaterialScope', 'materialScope', 'Kapsam'],
        ['MaterialGroup', 'materialGroup', 'Grup'],
        ['MaterialSubgroup', 'materialSubgroup', 'Alt Grup'],
        ['MaterialSpecialCode', 'materialSpecialCode', 'Özel Kod'],
    ]) {
        assert.match(controller, new RegExp(`${field} = item\\.${field} is null`));
        assert.match(page, new RegExp(`${key}: '${label}'`));
    }

    assert.match(page, /label: 'Üretici Kodu'/);
    assert.match(page, /Array\.from\(\{ length: 12 \}/);
    assert.match(page, /label: `Özel Kod \$\{index \+ 1\}`/);
    assert.match(page, /category: 'Tür'/);
    assert.match(page, /materialCategory: 'Kategori'/);
    const detailsPanel = page.slice(page.indexOf('id="item-editor-panel-details"'), page.indexOf('id="item-editor-panel-recipe"'));
    assert.doesNotMatch(detailsPanel, /Varsayılan Malzeme|ActiveCancelActions/);
    const specialCodePosition = detailsPanel.indexOf('value={formData.materialSpecialCodeId}');
    const formPosition = page.indexOf('<form ref={formRef} noValidate onSubmit={handleSave}');
    const activeRowPosition = page.indexOf('<ActiveCancelActions', formPosition);
    assert.ok(activeRowPosition > formPosition && activeRowPosition < page.indexOf('id="item-editor-panel-details"'));
    assert.match(page.slice(activeRowPosition), /checked=\{formData\.isActive\}/);
    assert.ok(specialCodePosition > detailsPanel.indexOf('Dış Sistem Referans Kodu'));
    assert.ok(specialCodePosition < detailsPanel.indexOf('SPECIAL_CODE_FIELDS.slice(0, 4)'));
    assert.ok(detailsPanel.indexOf('SPECIAL_CODE_FIELDS.slice(0, 4)') < detailsPanel.indexOf('SPECIAL_CODE_FIELDS.slice(4, 8)'));
    assert.ok(detailsPanel.indexOf('SPECIAL_CODE_FIELDS.slice(4, 8)') < detailsPanel.indexOf('SPECIAL_CODE_FIELDS.slice(8, 12)'));
    assert.match(detailsPanel, /gridTemplateColumns: 'repeat\(4, minmax\(0, 1fr\)\)'/);
    assert.match(page, /maxLength=\{100\}/);
    assert.match(page, />Malzeme Kodu \*<\/label>[\s\S]*>Üretici Kodu<\/label>[\s\S]*>Malzeme Adı \*<\/label>[\s\S]*>Birim \*<\/label>/);
    assert.match(page, /\.\.\.CUSTOM_ITEM_CODE_FIELDS\.map\(\(\{ key \}\) => key\)/);
    for (const field of ['ManufacturerCode', ...Array.from({ length: 12 }, (_, index) => `SpecialCode${index + 1}`)]) {
        assert.match(controller, new RegExp(`item\\.${field}`));
        assert.match(controller, new RegExp(`existing\\.${field} = updatedItem\\.${field}`));
    }
});

test('default attachment image icons are shared across definition lists', async () => {
    const component = await readFile(new URL('../components/DefaultAttachmentIcon.jsx', import.meta.url), 'utf8');
    assert.match(component, /width: `\$\{size\.widthCm\}cm`/);
    assert.match(component, /height: `\$\{size\.heightCm\}cm`/);

    for (const [pageName, ownerType, pageId] of [
        ['ItemsPage.jsx', 'item', 'items'],
        ['WarehousesPage.jsx', 'w', 'warehouses'],
        ['CurrentsPage.jsx', 'current', 'currents'],
        ['FixedAssetsPage.jsx', 'asset', 'fixed-assets'],
        ['PersonnelPage.jsx', 'person', 'personnel'],
    ]) {
        const page = await readFile(new URL(`./${pageName}`, import.meta.url), 'utf8');
        assert.match(page, /import DefaultAttachmentIcon from '\.\.\/components\/DefaultAttachmentIcon'/);
        assert.ok(page.includes(`${ownerType}.defaultImageDataUrl`), `${pageName} renders its default image`);
        assert.ok(page.includes(`pageId="${pageId}"`), `${pageName} uses its page-specific icon size`);
    }
});
