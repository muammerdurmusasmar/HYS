import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('definition screens expose the shared Excel template and upload workflow', async () => {
    const component = await readFile(new URL('./DefinitionExcelTransfer.jsx', import.meta.url), 'utf8');
    const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
    const pageRegistrations = [
        ['warehouses', '../pages/WarehousesPage.jsx'],
        ['items', '../pages/ItemsPage.jsx'],
        ['material-scopes', '../pages/MaterialScopesPage.jsx'],
        ['material-groups', '../pages/MaterialGroupsPage.jsx'],
        ['material-subgroups', '../pages/MaterialSubgroupsPage.jsx'],
        ['material-types', '../pages/MaterialTypesPage.jsx'],
        ['material-recipes', '../pages/MaterialRecipesPage.jsx'],
        ['asset-cards', '../pages/FixedAssetsPage.jsx'],
        ['current-definitions', '../pages/CurrentDefinitionsPage.jsx'],
        ['finance-status-definitions', '../pages/FinanceStatusDefinitionsPage.jsx'],
        ['contracts', '../pages/SalesContractsPage.jsx'],
        ['integration-params', '../pages/ExternalConnectionsPage.jsx'],
    ];

    for (const screenId of [
        'work-order-statuses',
        'work-order-priorities',
        'work-order-types',
        'work-order-work-types',
        'work-order-waiting-reasons',
    ]) {
        assert.match(component, new RegExp(`['"]${screenId}['"]`));
    }
    for (const [screenId, path] of pageRegistrations) {
        const page = await readFile(new URL(path, import.meta.url), 'utf8');
        assert.match(page, new RegExp(`<DefinitionExcelTransfer screenId="${screenId}"`));
        assert.doesNotMatch(page, /ExcelExportButton/);
    }
    assert.match(app, /definitionScreenId=\{screen\.id\}/);
    assert.match(await readFile(new URL('../pages/WorkOrderDefinitionsPage.jsx', import.meta.url), 'utf8'), /screenId=\{definitionScreenId\}/);

    assert.match(component, /Şablon indir/);
    assert.match(component, /Tanım Türü \(type\/category\/payment-method\/payment-term\/activity\/city\/district\)/);
    assert.match(component, /Excel'e aktar/);
    assert.match(component, /Excel yükle/);
    assert.match(component, /field\.required/);
    assert.match(component, /seen\.has\(key\)/);
});

test('material unit definitions use only the shared ID, code, name, and status fields', async () => {
    const component = await readFile(new URL('./DefinitionExcelTransfer.jsx', import.meta.url), 'utf8');
    const page = await readFile(new URL('../pages/MaterialCatalogPage.jsx', import.meta.url), 'utf8');
    const unitConfig = page.split("'material-units': {")[1]?.split("'currency-units': {")[0];
    const excelUnitConfig = component.split("'material-units': {")[1]?.split("'currency-units': {")[0];

    assert.ok(unitConfig);
    assert.match(unitConfig, /key: 'id', label: 'ID'/);
    assert.match(unitConfig, /key: 'code', label: 'Kodu'/);
    assert.match(unitConfig, /key: 'name', label: 'Tanımı'/);
    assert.match(unitConfig, /key: 'isActive', label: 'Aktif'/);
    assert.doesNotMatch(unitConfig, /symbol|decimalPlaces/);
    assert.match(page, /ID\s*<input readOnly value=\{editingId \?\? 'Kaydedince atanır'\}/);
    assert.match(excelUnitConfig, /fields: fields\(\['code', 'Kodu', true\], \['name', 'Tanımı', true\], \['isActive', 'Aktif/);
    assert.doesNotMatch(excelUnitConfig, /symbol|decimalPlaces/);
});
