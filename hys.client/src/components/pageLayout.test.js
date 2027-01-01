import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('list and filter controls use browser-style tabs', async () => {
    const tabs = await readFile(new URL('./PageViewTabs.jsx', import.meta.url), 'utf8');
    const styles = await readFile(new URL('../index.css', import.meta.url), 'utf8');
    const filterView = await readFile(new URL('./PageFilterView.jsx', import.meta.url), 'utf8');

    assert.match(tabs, /role="tablist"/);
    assert.match(tabs, /aria-selected=\{activeView === 'list'\}/);
    assert.match(tabs, /Filtre\s*<\/button>/);
    assert.match(styles, /\.hys-page-view-tabs button\.is-active\s*\{[^}]*border-bottom-color:\s*#fff/s);
    assert.match(styles, /\.hys-page-filter-view__header\s*\{[^}]*flex-direction:\s*column;[^}]*align-items:\s*flex-start/s);
    assert.ok(
        filterView.indexOf('className="hys-page-filter-view__actions"') < filterView.indexOf('className="hys-page-filter-view__fields"'),
        'filter actions must appear above filter fields on every shared filter page'
    );
    assert.match(filterView, /Filtreleri Temizle/);
    assert.match(filterView, />\s*Uygula\s*</);
    assert.match(styles, /\.hys-page-filter-view__actions\s*\{[^}]*padding:\s*12px 0 0/s);
    assert.doesNotMatch(styles, /\.hys-page-filter-view__actions\s*\{[^}]*margin-top:\s*auto/s);
});

test('list management actions appear above their data tables', async () => {
    const groupedPages = [
        'AssetCustodiesPage.jsx',
        'CurrentDefinitionsPage.jsx',
        'CurrentsPage.jsx',
        'FinanceMovementsPage.jsx',
        'FixedAssetsPage.jsx',
        'ItemMovementsPage.jsx',
        'ItemsPage.jsx',
        'ProgressBillingsPage.jsx',
        'SalesContractsPage.jsx',
        'WarehousesPage.jsx',
        'WarehouseTransfersPage.jsx',
        'WorkOrderDefinitionsPage.jsx',
        'WorkOrdersPage.jsx',
    ];
    const pages = [
        'AssetCustodiesPage.jsx',
        'CurrentDefinitionsPage.jsx',
        'CurrentsPage.jsx',
        'FinanceMovementsPage.jsx',
        'FixedAssetsPage.jsx',
        'ItemMovementsPage.jsx',
        'ItemsPage.jsx',
        'ProgressBillingsPage.jsx',
        'SalesContractsPage.jsx',
        'WarehousesPage.jsx',
        'WarehouseTransfersPage.jsx',
        'WorkOrderDefinitionsPage.jsx',
        'WorkOrdersPage.jsx',
    ];

    for (const name of pages) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');
        const groupingIndex = groupedPages.includes(name) && name !== 'ItemMovementsPage.jsx'
            ? page.indexOf('<ColumnGroupingBar')
            : -1;
        const actionsIndex = page.indexOf('className="hys-table-actions"');
        const tableIndex = page.indexOf('<table', actionsIndex);

        assert.ok(actionsIndex >= 0 && tableIndex > actionsIndex, `${name} must render table actions before its table`);
        if (groupingIndex >= 0) {
            assert.ok(groupingIndex > actionsIndex && tableIndex > groupingIndex, `${name} must render the grouping area between table actions and the table`);
        }
        if (name === 'ItemMovementsPage.jsx') {
            const movementGroupingIndex = page.indexOf('<ColumnGroupingBar columns={MOVEMENT_COLUMNS}');
            const movementActionsIndex = page.lastIndexOf('{renderTableActions()}', movementGroupingIndex);
            assert.ok(movementGroupingIndex >= 0 && movementActionsIndex >= 0, 'Movement actions must precede the grouping area');
        }
    }
});

test('grouping areas stay separate from the table action toolbar', async () => {
    const groupingBar = await readFile(new URL('./ColumnGroupingBar.jsx', import.meta.url), 'utf8');
    const styles = await readFile(new URL('../index.css', import.meta.url), 'utf8');

    assert.match(groupingBar, /className="hys-column-grouping-bar"/);
    assert.match(groupingBar, /Gruplama:/);
    assert.match(groupingBar, /Sütun başlığını buraya bırak/);
    assert.match(styles, /\.hys-column-grouping-bar\s*\{/);
});

test('list controls move into the action toolbar and page titles stay hidden', async () => {
    const portal = await readFile(new URL('./ListToolbarPortal.jsx', import.meta.url), 'utf8');
    const count = await readFile(new URL('./ListToolbarCount.jsx', import.meta.url), 'utf8');
    const styles = await readFile(new URL('../index.css', import.meta.url), 'utf8');
    const countPages = [
        'AssetCustodiesPage.jsx',
        'CurrentDefinitionsPage.jsx',
        'CurrentsPage.jsx',
        'FinanceMovementsPage.jsx',
        'FixedAssetsPage.jsx',
        'ItemMovementsPage.jsx',
        'ItemsPage.jsx',
        'MaterialGroupsPage.jsx',
        'MaterialScopesPage.jsx',
        'MaterialSubgroupsPage.jsx',
        'MaterialTypesPage.jsx',
        'ProgressBillingsPage.jsx',
        'SalesContractsPage.jsx',
        'WarehousesPage.jsx',
        'WarehouseTransfersPage.jsx',
        'WorkOrderDefinitionsPage.jsx',
        'WorkOrdersPage.jsx',
    ];

    assert.match(portal, /querySelector\('\.hys-table-actions'\)/);
    assert.match(portal, /new MutationObserver/);
    assert.match(count, /hys-table-count/);
    assert.match(styles, /\.hys-table-count\s*\{[^}]*flex:\s*0 0 100%/s);
    assert.match(styles, /\.hys-screen-frame:has\(\.hys-table-actions\)/);
    assert.match(styles, /\.hys-screen-frame:has\(\.hys-definition-excel-transfer\)/);

    for (const name of countPages) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');
        assert.match(page, /<ListToolbarCount/, `${name} must move its row count below the toolbar actions`);
    }

    for (const name of ['CurrentDefinitionsPage.jsx', 'ExternalConnectionsPage.jsx', 'FinanceStatusDefinitionsPage.jsx', 'FixedAssetsPage.jsx', 'ItemsPage.jsx', 'MaterialGroupsPage.jsx', 'MaterialRecipesPage.jsx', 'MaterialScopesPage.jsx', 'MaterialSubgroupsPage.jsx', 'MaterialTypesPage.jsx', 'SalesContractsPage.jsx', 'WarehousesPage.jsx', 'WorkOrderDefinitionsPage.jsx']) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');
        assert.match(page, /<DefinitionExcelTransfer/, `${name} must participate in the shared definition page layout`);
        assert.match(page, /className="hys-table-actions"/, `${name} must provide the shared actions toolbar`);
    }
});

test('work-order definition tools stay visible beside edit actions', async () => {
    const page = await readFile(new URL('../pages/WorkOrderDefinitionsPage.jsx', import.meta.url), 'utf8');
    const toolbarIndex = page.indexOf('className="hys-table-actions"');
    const editActionIndex = page.indexOf('<ActionButton action="edit"');
    const excelIndex = page.indexOf('<DefinitionExcelTransfer');
    const columnsIndex = page.indexOf('<ColumnVisibilityMenu');
    const groupingIndex = page.indexOf('<ColumnGroupingBar');

    assert.ok(toolbarIndex >= 0 && editActionIndex > toolbarIndex);
    assert.ok(excelIndex > editActionIndex && columnsIndex > excelIndex);
    assert.ok(groupingIndex > columnsIndex, 'Excel and column visibility controls must precede grouping and the table');
});

test('active status is consistently labeled Aktif across definition screens', async () => {
    const pages = [
        'CurrentDefinitionsPage.jsx',
        'CurrentsPage.jsx',
        'FinanceStatusDefinitionsPage.jsx',
        'FixedAssetsPage.jsx',
        'MaterialCatalogPage.jsx',
        'MaterialGroupsPage.jsx',
        'MaterialScopesPage.jsx',
        'MaterialSubgroupsPage.jsx',
        'MaterialTypesPage.jsx',
        'SalesContractsPage.jsx',
        'WarehousesPage.jsx',
        'WorkOrderDefinitionsPage.jsx',
    ];

    for (const name of pages) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');
        assert.match(page, /key: 'isActive',[\s\S]{0,100}label: 'Aktif'/, `${name} must label the active field "Aktif"`);
    }

    const externalConnections = await readFile(new URL('../pages/ExternalConnectionsPage.jsx', import.meta.url), 'utf8');
    assert.match(externalConnections, /className="hys-page-filter-field">Aktif<ExistingDataSelect/);
    assert.match(externalConnections, /<ActiveCancelActions[\s\S]*submitAction=[\s\S]*checked=\{form\.isActive\}/);
});

test('global navigation menus stay above full-page editors', async () => {
    const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
    const styles = await readFile(new URL('../index.css', import.meta.url), 'utf8');
    const menuZIndex = Number(app.match(/const NAV_MENU_Z_INDEX = (\d+)/)?.[1]);
    const backdropZIndex = Number(app.match(/const NAV_MENU_BACKDROP_Z_INDEX = (\d+)/)?.[1]);
    const editorZIndex = Number(styles.match(/\.hys-full-page-editor\s*\{[^}]*z-index:\s*(\d+)/s)?.[1]);
    const topmostEditorZIndex = Number(styles.match(/\.hys-full-page-editor--topmost\s*\{[^}]*z-index:\s*(\d+)/s)?.[1]);

    assert.ok(menuZIndex > editorZIndex, 'navigation menu must layer above full-page editors');
    assert.ok(menuZIndex > topmostEditorZIndex, 'navigation menu must layer above nested picker overlays');
    assert.ok(backdropZIndex < menuZIndex, 'menu backdrop must remain below its menu');
    assert.match(app, /zIndex: NAV_MENU_BACKDROP_Z_INDEX/);
    assert.match(app, /zIndex: NAV_MENU_Z_INDEX/);
});

test('finance, current, and work-order lists use shared column controls', async () => {
    for (const name of ['FinanceMovementsPage.jsx', 'CurrentsPage.jsx', 'CurrentDefinitionsPage.jsx', 'WorkOrdersPage.jsx']) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');

        assert.match(page, /ColumnVisibilityMenu/, `${name} must allow columns to be hidden and restored`);
        assert.match(page, /useColumnLayout/, `${name} must use shared column ordering and visibility state`);
        assert.match(page, /useTablePreferences/, `${name} must persist column widths`);
        assert.match(page, /onResizeStart=/, `${name} must allow resizing column headers`);
    }
});

test('column visibility menu allows hiding the final visible column', async () => {
    const menu = await readFile(new URL('./ColumnVisibilityMenu.jsx', import.meta.url), 'utf8');

    assert.match(menu, /if \(!draggedColumn\) return;/);
    assert.doesNotMatch(menu, /visibleCount\s*<=\s*1/);
    assert.match(menu, /onClick=\{\(\) => setHiddenColumns\(\(current\) => current\.filter\(\(key\) => key !== column\.key\)\)\}/);
});

test('edit forms place submit, cancel, and active controls in a shared top row', async () => {
    const actions = await readFile(new URL('./ActiveCancelActions.jsx', import.meta.url), 'utf8');
    const styles = await readFile(new URL('../index.css', import.meta.url), 'utf8');
    assert.match(actions, /className="hys-editor-actions"/);
    assert.match(actions, /className="hys-editor-action-buttons"/);
    assert.match(actions, /\{submitAction\}[\s\S]*ActionButton action="cancel"[\s\S]*checked !== undefined && onChange/);
    assert.match(styles, /\.hys-editor-action-buttons > button\s*\{[^}]*width: 148px !important;[^}]*height: 40px !important;/s);

    const pages = [
        'AssetCustodiesPage.jsx',
        'CurrentDefinitionsPage.jsx',
        'CurrentsPage.jsx',
        'ExternalConnectionsPage.jsx',
        'FinanceDefinitionListsPage.jsx',
        'FinanceRatesPage.jsx',
        'FinanceStatusDefinitionsPage.jsx',
        'FinanceMovementsPage.jsx',
        'FixedAssetDefinitionsPage.jsx',
        'FixedAssetsPage.jsx',
        'MaterialCatalogPage.jsx',
        'MaterialGroupsPage.jsx',
        'MaterialRecipesPage.jsx',
        'MaterialScopesPage.jsx',
        'MaterialSubgroupsPage.jsx',
        'MaterialTypesPage.jsx',
        'ItemsPage.jsx',
        'ItemMovementsPage.jsx',
        'PersonnelPage.jsx',
        'ProgressBillingsPage.jsx',
        'SalesContractsPage.jsx',
        'WarehousesPage.jsx',
        'WarehouseTransfersPage.jsx',
        'WorkOrderDefinitionsPage.jsx',
        'WorkOrdersPage.jsx',
    ];

    for (const name of pages) {
        const page = await readFile(new URL(`../pages/${name}`, import.meta.url), 'utf8');
        assert.match(page, /ActiveCancelActions/, `${name} must use the shared cancel/active row`);
        assert.match(page, /submitAction=/, `${name} must place its submit action in the shared top row`);
    }

    const items = await readFile(new URL('../pages/ItemsPage.jsx', import.meta.url), 'utf8');
    assert.ok(items.indexOf('submitAction={<button') < items.indexOf('Malzeme Kodu *'));
    assert.match(items, /submitAction=\{<button[^>]*>[\s\S]*?Tamam \(/);
});

test('default save and cancel shortcuts target every shared editor form', async () => {
    const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');

    assert.match(app, /SAVE_RECORD: 'Ctrl\+S'/);
    assert.match(app, /CLOSE_MODAL: 'Escape'/);
    assert.match(app, /pressedCombo === closeCombo/);
    assert.match(app, /shortcutMap\.CLOSE_MODAL \|\| 'Escape'/);
    assert.match(app, /form\.querySelector\('\.hys-editor-actions'\)/);
    assert.match(app, /shortcutMap\.CLOSE_MODAL\]\)/);
});

test('main-list icon sizes are configurable per page in centimeters', async () => {
    const sizes = await readFile(new URL('../data/pageIconSizes.js', import.meta.url), 'utf8');
    const icon = await readFile(new URL('./DefaultAttachmentIcon.jsx', import.meta.url), 'utf8');
    const pageIconSizes = await import('../data/pageIconSizes.js');
    const settings = await readFile(new URL('../pages/AppearanceSettingsPage.jsx', import.meta.url), 'utf8');
    const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
    const guide = JSON.parse(await readFile(new URL('../data/userGuide.json', import.meta.url), 'utf8'));

    for (const pageId of ['currents', 'items', 'fixed-assets', 'personnel', 'warehouses']) {
        assert.match(sizes, new RegExp(`['"]?${pageId}['"]?: \\{ widthCm: 1, heightCm: 1 \\}`));
    }

    assert.match(icon, /width: `\$\{size\.widthCm\}cm`/);
    assert.match(icon, /height: `\$\{size\.heightCm\}cm`/);
    assert.match(settings, /PAGE_ICON_SIZE_PAGES\.map/);
    assert.match(settings, /PAGE_ICON_SIZES_API_URL/);
    assert.match(settings, /İkon boyutlarını kaydet/);
    assert.match(settings, /readApiJson\(response,/);
    assert.match(settings, /verificationResponse/);
    assert.doesNotMatch(app, /pageIconSizesError/);
    assert.match(app, /catch\s*\{\s*if \(!cancelled\) setPageIconSizes\(DEFAULT_PAGE_ICON_SIZES\);/);
    assert.ok(guide.find((entry) => entry.id === 'appearance-settings').steps.some((step) => step.includes('ana liste ikonlarının genişlik')));
    assert.equal(pageIconSizes.getPageIconColumnMinWidth({ widthCm: 2 }), 84);

    const desiredSizes = Object.fromEntries(pageIconSizes.PAGE_ICON_SIZE_PAGES.map(({ id }) => [id, { widthCm: 2, heightCm: 2 }]));
    assert.equal(pageIconSizes.matchesPageIconSizes(desiredSizes, desiredSizes), true);
    assert.equal(pageIconSizes.matchesPageIconSizes(null, desiredSizes), false);
    assert.equal(pageIconSizes.matchesPageIconSizes({ ...desiredSizes, items: { widthCm: 2, heightCm: 1 } }, desiredSizes), false);
});
