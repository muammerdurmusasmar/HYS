import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('work-order details expose materials, services, and personnel', () => {
    const source = fs.readFileSync(new URL('./WorkOrdersPage.jsx', import.meta.url), 'utf8');
    assert.match(source, /Malzemeler/);
    assert.match(source, /Hizmetler/);
    assert.match(source, /Personel/);
    assert.match(source, /services/);
});

test('work-order editor puts main data before materials, services, and personnel tabs', () => {
    const source = fs.readFileSync(new URL('./WorkOrdersPage.jsx', import.meta.url), 'utf8');
    const tabList = source.slice(source.indexOf('aria-label="İş emri düzenleme sekmeleri"'));
    const tabPositions = [
        "['main', 'Ana Veriler']",
        "['materials', 'Malzemeler']",
        "['services', 'Hizmetler']",
        "['personnel', 'Personel']",
    ].map((tab) => tabList.indexOf(tab));

    assert.ok(tabPositions.every((position) => position >= 0));
    assert.deepEqual(tabPositions, [...tabPositions].sort((left, right) => left - right));
    assert.match(source, /detailTab === 'services' \? \(/);
    assert.match(source, /id=\{`work-order-editor-panel-\$\{detailTab\}`\}/);
    assert.doesNotMatch(source, /Yeni iş emirlerinde stok düşümü/);
    assert.doesNotMatch(source, /window\.print\(\)|action="print"/);

    const permissionCatalog = fs.readFileSync(new URL('../../../HYS/PermissionCatalog.cs', import.meta.url), 'utf8');
    assert.match(permissionCatalog, /work-orders\.material-issue-policy\.manage/);
});

test('new work-order form defaults to the first active status', () => {
    const source = fs.readFileSync(new URL('./WorkOrdersPage.jsx', import.meta.url), 'utf8');
    assert.match(source, /const\s+defaultStatus\s*=\s*statuses\.find\(\(status\)\s*=>\s*status\.isActive\s*&&\s*status\.isDefault\)/);
});
