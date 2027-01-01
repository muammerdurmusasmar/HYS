import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
    INVENTORY_OPERATION_TYPE_OPTIONS,
    MATERIAL_DEFINITION_SCREENS,
    MATERIAL_REPORT_SCREENS,
    CURRENT_DEFINITION_SCREENS,
    FINANCE_DEFINITION_SCREENS,
    FIXED_ASSET_DEFINITION_SCREENS,
    MENU_TREE,
    getMenuScreens,
    resolveMenuLayout,
} from './menuRegistry.js';

test('Malzeme menu exposes the screenshot navigation labels', () => {
    const malzeme = MENU_TREE.find((group) => group.key === 'malzeme');
    assert.ok(malzeme);

    assert.deepEqual(
        malzeme.children
            .filter((child) => child.id)
            .map((child) => child.label),
        ['Malzeme Listesi', 'Malzeme Hareket Listesi', '06 ÖzelKod Tanımları']
    );

    const specialCodesIndex = malzeme.children.findIndex((child) => child.id === 'material-special-codes');
    const definitionsIndex = malzeme.children.findIndex((child) => child.key === 'malzeme-tanimlar');
    assert.ok(specialCodesIndex < definitionsIndex);

    const definitions = malzeme.children.find((child) => child.key === 'malzeme-tanimlar');
    assert.deepEqual(definitions.screens.map((screen) => screen.label), [
        '01 Ambar Listesi',
        '03 Kapsam Listesi',
        '04 Grup Listesi',
        '05 Alt Grup Listesi',
        '07 Reçete Listesi',
        '08 Malzeme Türü Listesi',
        '09 Kategori Listesi',
        '10 Birim Listesi',
        '11 Para Birim Listesi',
        '12 KDV Listesi',
        '13 Malzeme Birim Fiyat Listesi',
    ]);
});

test('Inventory operation types include the existing warehouse transfer route', () => {
    assert.deepEqual(INVENTORY_OPERATION_TYPE_OPTIONS, [
        { key: 'stock-in', value: 1, label: '+ Stok Girişi' },
        { key: 'stock-out', value: 2, label: '- Stok Çıkışı' },
        { key: 'warehouse-transfer', value: 'warehouse-transfer', label: 'Depo Transferi' },
    ]);
});

test('Menu layout preference resolves top and side modes', () => {
    assert.equal(resolveMenuLayout({ menuLayout: 'top' }), 'top');
    assert.equal(resolveMenuLayout({ menuLayout: 'side' }), 'side');
    assert.equal(resolveMenuLayout(null), 'top');
});

test('Main menu modules follow the requested order', () => {
    assert.deepEqual(
        MENU_TREE.slice(0, 6).map((group) => group.label),
        [
            'Malzeme Yönetimi',
            'Bakım Yönetimi',
            'Varlık Yönetimi',
            'Finans Yönetimi',
            'Demirbaş & Zimmet',
            'Personel Yönetimi',
        ]
    );
});

test('Malzeme definitions expose implemented list screens and keep reports planned', () => {
    const malzeme = MENU_TREE.find((group) => group.key === 'malzeme');
    const reports = malzeme.children.find((child) => child.key === 'malzeme-raporlar');

    assert.deepEqual(reports.screens.map((screen) => screen.label), ['Malzeme Raporları']);
    assert.deepEqual(MATERIAL_REPORT_SCREENS.map((screen) => screen.ready), [false]);

    const warehouse = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'warehouses');
    assert.equal(warehouse.ready, true);
    const materialTypes = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-types');
    assert.equal(materialTypes.ready, true);
    const materialCategories = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-categories');
    assert.equal(materialCategories.ready, true);
    const materialScopes = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-scopes');
    assert.equal(materialScopes.ready, true);
    const materialGroups = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-groups');
    assert.equal(materialGroups.ready, true);
    const materialSubgroups = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-subgroups');
    assert.equal(materialSubgroups.ready, true);
    const materialRecipes = MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === 'material-recipes');
    assert.equal(materialRecipes.ready, true);
    for (const screenId of ['material-special-codes', 'material-units', 'currency-units', 'material-vat-definitions', 'material-unit-prices']) {
        assert.equal(MATERIAL_DEFINITION_SCREENS.find((screen) => screen.id === screenId)?.ready, true);
    }
    assert.equal(MATERIAL_DEFINITION_SCREENS.filter((screen) => screen.ready).length, 12);
    assert.equal(reports.screens[0].ready, false);
});

test('Finance and Sistem remain registered with their submenu entries', () => {
    const finance = MENU_TREE.find((group) => group.key === 'finance');
    const sistem = MENU_TREE.find((group) => group.key === 'sistem');
    const varlik = MENU_TREE.find((group) => group.key === 'varlik');

    assert.ok(varlik);
    assert.equal(varlik.label, 'Varlık Yönetimi');
    assert.equal(varlik.children.find((child) => child.id === 'asset-cards')?.label, 'Varlık Listesi');
    const assetDefinitions = varlik.children.find((child) => child.key === 'varlik-tanimlar');
    assert.deepEqual(assetDefinitions.screens.map((screen) => screen.kind), [
        'status',
        'type',
        'group',
        'section',
        'usage-place',
        'operation',
        'project',
        'brand',
        'model',
    ]);
    assert.deepEqual(
        FIXED_ASSET_DEFINITION_SCREENS.map((screen) => getMenuScreens().find((item) => item.id === screen.id)?.label),
        assetDefinitions.screens.map((screen) => screen.label)
    );
    assert.ok(!MENU_TREE.find((group) => group.key === 'demirbas')?.children.some((child) => child.id === 'asset-cards' || child.screens?.some((screen) => screen.id === 'asset-cards')));
    assert.ok(finance);
    assert.equal(finance.children.find((child) => child.id === 'finance-movements')?.label, 'Finans Hareketleri');
    assert.equal(finance.children.find((child) => child.id === 'currents')?.label, 'Cari Kartları');
    const financeDefinitions = finance.children.find((child) => child.key === 'finance-definitions');
    const currentDefinitions = financeDefinitions.children.find((child) => child.key === 'current-definitions');
    const financeLists = financeDefinitions.children.find((child) => child.key === 'finance-definition-lists');
    assert.equal(currentDefinitions.label, 'Cari Tanımlar');
    assert.deepEqual(currentDefinitions.screens.map((screen) => screen.label), [
        'Cari Tipi',
        'Cari Kategori',
        'Ödeme Şekli',
        'Ödeme Vadeleri',
        'Faaliyet Listesi',
        'Şehir Listesi',
        'İlçe Listesi',
    ]);
    assert.deepEqual(currentDefinitions.screens.map((screen) => screen.kind), ['type', 'category', 'payment-method', 'payment-term', 'activity', 'city', 'district']);
    assert.deepEqual(
        CURRENT_DEFINITION_SCREENS.map((screen) => getMenuScreens().find((item) => item.id === screen.id)?.label),
        currentDefinitions.screens.map((screen) => screen.label)
    );
    assert.deepEqual(financeLists.screens.map((screen) => screen.label), [
        'Banka Listesi',
        'Ülke Listesi',
        'Kart Listesi',
        'Döviz Cinsi',
        'Evrak Tipi',
        'Kur Listesi',
    ]);
    assert.deepEqual(
        FINANCE_DEFINITION_SCREENS.map((screen) => getMenuScreens().find((item) => item.id === screen.id)?.label),
        financeLists.screens.map((screen) => screen.label)
    );
    assert.ok(sistem);
    assert.ok(sistem.children.some((child) => child.id === 'user-admin'));
    assert.ok(sistem.children.some((child) => child.key === 'sistem-tanimlar'));
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    assert.match(appSource, /topModuleNestedSubOpen === nested\.key/);
    assert.match(appSource, /const isNestedOpen = !!expandedSubGroups\[nested\.key\]/);
});

test('Registered ready screens have route or interaction handlers outside Malzeme', () => {
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    const handledScreenIds = new Set([
        'custody',
        'asset-cards',
        ...FIXED_ASSET_DEFINITION_SCREENS.map((screen) => screen.id),
        'currents',
        'current-definitions',
        ...CURRENT_DEFINITION_SCREENS.map((screen) => screen.id),
        'finance-movements',
        'finance-status-definitions',
        ...FINANCE_DEFINITION_SCREENS.map((screen) => screen.id),
        'material-recipes',
        'material-special-codes',
        'material-categories',
        'material-units',
        'currency-units',
        'material-unit-prices',
        'work-orders',
        'personnel',
        'work-order-statuses',
        'work-order-priorities',
        'work-order-types',
        'work-order-work-types',
        'work-order-waiting-reasons',
        'progress-billing',
        'contracts',
        'user-admin',
        'favorites',
        'excel-import',
        'ai-assistant',
        'help',
        'audit-logs',
        'integration-params',
        'shortcuts',
        'startup-setting',
        'permission-catalog',
        'account-security',
        'appearance-settings',
    ]);
    const readyOutsideMalzeme = getMenuScreens().filter((screen) =>
        screen.ready === true &&
        !['items', 'stock-movements', 'warehouses', 'material-scopes', 'material-groups', 'material-subgroups',
            'material-special-codes', 'material-recipes', 'material-types', 'material-categories', 'material-units',
            'currency-units', 'material-vat-definitions', 'material-unit-prices', 'material-reports'].includes(screen.id) &&
        screen.id !== 'home'
    );

    for (const screen of readyOutsideMalzeme) {
        assert.ok(handledScreenIds.has(screen.id), `${screen.id} must be listed in the function map`);
        if (screen.permission === 'work-orders.menu' && appSource.includes('WORK_ORDER_DEFINITION_SCREENS.map')) {
            continue;
        }
        if (screen.id.startsWith('current-') && screen.id.endsWith('-definitions') && appSource.includes('CURRENT_DEFINITION_SCREENS.map')) {
            continue;
        }
        if (screen.id.startsWith('finance-') && appSource.includes('FINANCE_DEFINITION_SCREENS.map')) {
            continue;
        }
        if (screen.id.startsWith('fixed-asset-') && screen.id.endsWith('-definitions') && appSource.includes('FIXED_ASSET_DEFINITION_SCREENS.map')) {
            continue;
        }
        assert.match(
            appSource,
            new RegExp(`activePage === ['"]${screen.id}['"]|screen\\.id === ['"]${screen.id}['"]|id: ['"]${screen.id}['"]`),
            `${screen.label} (${screen.id}) must have an App route or interaction handler`
        );
    }

    const unready = getMenuScreens().filter((screen) => screen.ready === false);
    assert.ok(unready.length > 0);
    assert.ok(unready.every((screen) => screen.phase === 'Planlandı'));
});

test('Top layout renders a dropdown for every non-Malzeme module', () => {
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');

    assert.match(appSource, /topModuleMenuOpen/);
    assert.match(appSource, /role="menu"/);
    assert.match(appSource, /visibleMenuTree\.find\(\(tab\) => tab\.key === topModuleMenuOpen\)/);

    const nonMalzemeGroups = MENU_TREE.filter((group) => group.key !== 'malzeme');
    assert.ok(nonMalzemeGroups.length >= 6);
});

test('Side menu starts with every module and subgroup collapsed', () => {
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');

    assert.match(appSource, /const \[expandedGroups, setExpandedGroups\] = useState\(\{\}\);/);
    assert.match(appSource, /const \[expandedSubGroups, setExpandedSubGroups\] = useState\(\{\}\);/);
});

test('Sık Kullanılanlar header star opens add and list actions', () => {
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    const cssSource = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

    assert.match(appSource, /className="hys-favorites-button"/);
    assert.match(appSource, /className="hys-favorites-button"[\s\S]*?>\s*★\s*<\/button>/);
    assert.doesNotMatch(appSource, /hys-favorites-label|Sık Kullanılanlar<\/span>/);
    assert.match(appSource, /Sık Kullanılanlara Ekle/);
    assert.match(appSource, /Sık Kullanılanlar Listesi/);
    assert.match(appSource, /aria-haspopup="menu"/);
    assert.match(cssSource, /\.hys-favorites-button\s*\{[^}]*background:\s*#1e293b\s*!important;/);
    assert.match(cssSource, /\.hys-favorites-button\s*\{[^}]*color:\s*#facc15\s*!important;/);
    assert.match(cssSource, /\.hys-favorites-button:focus-visible/);
    assert.match(cssSource, /\.hys-favorites-button:hover/);
});

test('Sık Kullanılanlar header shortcut sits between guide and AI buttons', () => {
    const appSource = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    const sistem = MENU_TREE.find((group) => group.key === 'sistem');
    const favoritesInSistem = sistem.children.filter((child) => child.id === 'favorites');

    assert.equal(favoritesInSistem.length, 1);
    assert.match(appSource, /aria-label="Kullanım Kılavuzu"[\s\S]*?className="hys-favorites-button"[\s\S]*?aria-label="Sık Kullanılanlar"[\s\S]*?Yapay Zeka Asistanını aç/);
    assert.match(appSource, /handleQuickAddCurrentToFavorites/);
});

test('Known English fetch failures are translated into Turkish UI messages', () => {
    const authSource = fs.readFileSync(new URL('../pages/AuthPage.jsx', import.meta.url), 'utf8');
    const assistantSource = fs.readFileSync(new URL('../pages/AIAssistantPage.jsx', import.meta.url), 'utf8');

    assert.match(authSource, /HYS API bağlantısı kurulamadı/);
    assert.match(assistantSource, /HYS API bağlantısı kurulamadı/);
});
