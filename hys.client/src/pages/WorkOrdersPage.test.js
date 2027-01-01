import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('work-order details expose materials, services, and personnel', () => {
    const source = fs.readFileSync(new URL('./WorkOrdersPage.jsx', import.meta.url), 'utf8');
    assert.match(source, /Malzemeler/);
    assert.match(source, /Hizmetler/);
    assert.match(source, /Personel/);
    assert.match(source, /services/);
    assert.match(source, /role="tablist" aria-label="İş emri düzenleme sekmeleri"/);
    assert.match(source, /\['main', 'Ana Veriler'\][\s\S]*\['materials', 'Malzemeler'\][\s\S]*\['services', 'Hizmetler'\][\s\S]*\['personnel', 'Personel'\]/);
    assert.doesNotMatch(source, /ActionButton action="cancel" variant="secondary" onClick=\{\(\) => setIsDetailsOpen\(false\)\}>Kapat/);
    assert.match(source, /orderMaterials\.map\(\(line\) => editingMaterialId === line\.id \?/);
    assert.match(source, /orderServices\.map\(\(line\) => editingServiceId === line\.id \?/);
    assert.match(source, /orderPersonnel\.map\(\(line\) => editingPersonnelId === line\.id \?/);
    assert.match(source, /setAddingMaterialLine\(true\)/);
    assert.match(source, /setAddingServiceLine\(true\)/);
    assert.match(source, /setAddingPersonnelLine\(true\)/);
    assert.match(source, /addingMaterialLine && \(\s*<tr key="new-material"/);
    assert.match(source, /addingServiceLine && \(\s*<tr key="new-service"/);
    assert.match(source, /addingPersonnelLine && \(\s*<tr key="new-personnel"/);
    assert.doesNotMatch(source, /form onSubmit=\{saveMaterialLine\} style=\{\{/);
    assert.doesNotMatch(source, /form onSubmit=\{saveServiceLine\} style=\{\{/);
    assert.doesNotMatch(source, /form onSubmit=\{savePersonnelLine\} style=\{\{/);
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
