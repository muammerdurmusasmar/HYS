import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const pageFiles = [
    ['ItemsPage.jsx', 'items'],
    ['WarehousesPage.jsx', 'warehouses'],
    ['CurrentsPage.jsx', 'currents'],
    ['FixedAssetsPage.jsx', 'assets'],
    ['PersonnelPage.jsx', 'personnel'],
];

test('record attachments are managed inside each edit form and viewed from the list toolbar', async () => {
    for (const [fileName, entityType] of pageFiles) {
        const page = await readFile(new URL(`../pages/${fileName}`, import.meta.url), 'utf8');
        assert.match(
            page,
            new RegExp(`<EntityAttachments entityType="${entityType}" entityId=\\{editingId\\} permissionModule="[^"]+" embedded onSaveRef=\\{attachmentSaveRef\\} \\/>`),
            `${fileName} should put file management in its edit form`
        );
        assert.match(
            page,
            new RegExp(`<EntityAttachments entityType="${entityType}" entityId=\\{[^}]+\\} permissionModule="[^"]+" \\/>`),
            `${fileName} should expose default-file viewing from the selected list row`
        );
    }

    const component = await readFile(new URL('./EntityAttachments.jsx', import.meta.url), 'utf8');
    assert.match(component, /iconOnly\s+title="Varsayılan dosyayı görüntüle"/);
    assert.match(component, /title="Dosyayı görüntüle"\s+aria-label=\{`Dosyayı görüntüle: \$\{attachment\.fileName\}`\}\s+onClick=\{\(\) => viewAttachment\(attachment\)\}/);
    assert.match(component, /const togglePendingDelete = \(attachmentId\) =>/);
    assert.match(component, /Kaydedince silinecek/);
    assert.match(component, /Kaydedince eklenecek/);
    assert.match(component, /onSaveRef\.current = commitPendingChanges/);
    assert.match(component, /hasDuplicateName\(file\.name\)/);
    assert.match(component, /const normalizedName = fileName\.trim\(\)\.toLowerCase\(\)/);
    assert.match(component, /Bu dosya zaten eklenmiş/);
    assert.match(component, /const formatFileSize = \(bytes\) =>/);
    assert.match(component, /formatFileSize\(attachment\.fileSize\)/);
    assert.match(component, /formatFileSize\(upload\.file\.size\)/);
    assert.match(component, /Ana listede ikon olarak kullan/);
    assert.match(component, /Varsayılan ikon yap/);
    assert.match(component, /icon="star"[\s\S]*title=\{attachment\.isDefault \? 'Varsayılan dosya seçili' : 'Varsayılan seç'\}/);
    assert.match(component, /icon="image"[\s\S]*title=\{attachment\.isDefaultIcon \? 'Ana liste simgesi seçili' : 'Varsayılan ikon yap'\}/);
    assert.match(component, /apiFetch\(`\$\{entityUrl\}\/\$\{attachmentId\}\/default-icon`, \{ method: 'PUT' \}\)/);
    assert.match(component, /body\.append\('isDefaultIcon', String\(makeDefaultIcon\)\)/);
    assert.match(component, /attachment\.isDefaultIcon && <strong/);
    assert.match(component, /Resimler kare simgeye çevrilir/);
    assert.match(component, /const downloadAttachment = async \(attachment\) =>/);
    assert.match(component, /action="download"[\s\S]*iconOnly[\s\S]*title="İndir"/);
    assert.match(component, /İndir: \$\{attachment\.fileName\}/);
    assert.match(component, /title="İndir"[\s\S]*onClick=\{\(\) => startDownload\(preview\.url, preview\.fileName\)\}/);
    assert.match(component, /Bu dosyanın içeriği tarayıcıda önizlenemiyor/);
    assert.doesNotMatch(component, />Dosyayı indir</);
    assert.match(component, /apiFetch\(`\$\{entityUrl\}\/\$\{attachmentId\}`,\s*\{\s*method:\s*'DELETE'\s*\}\)/);
    assert.match(component, /<section style=\{\{ display: 'grid', gap: '10px'/);
    assert.doesNotMatch(component, /window\.open/);
    for (const kind of ['image', 'pdf', 'spreadsheet', 'word', 'text']) {
        assert.match(component, new RegExp(`kind: '${kind}'`));
    }
    assert.match(component, /isCompoundDocument/);
    assert.match(component, /isZipDocument/);
    assert.match(component, /extension === 'doc' && isCompoundDocument/);
    assert.match(component, /\(extension === 'docx' \|\| \(extension === 'doc' && isZipDocument\)\)/);
    assert.doesNotMatch(component, /Bu Word dosyası tarayıcı içi önizlemeyi desteklemiyor/);
    assert.match(component, /role="dialog" aria-modal="true"/);

    const saveChecks = [
        ['ItemsPage.jsx', 'if (isEdit) await attachmentSaveRef.current?.();', 'setIsModalOpen(false);'],
        ['WarehousesPage.jsx', 'if (isEdit) await attachmentSaveRef.current?.();', 'setIsModalOpen(false);'],
        ['CurrentsPage.jsx', 'if (editingId !== null) await attachmentSaveRef.current?.();', 'setModalOpen(false);'],
        ['FixedAssetsPage.jsx', 'if (editingId !== null) await attachmentSaveRef.current?.();', 'setModalOpen(false);'],
        ['PersonnelPage.jsx', 'if (isEdit) await attachmentSaveRef.current?.();', 'setIsEditorOpen(false);'],
    ];
    for (const [fileName, commitCall, closeCall] of saveChecks) {
        const page = await readFile(new URL(`../pages/${fileName}`, import.meta.url), 'utf8');
        const commitIndex = page.indexOf(commitCall);
        const closeIndex = page.indexOf(closeCall, commitIndex);
        assert.ok(commitIndex >= 0 && closeIndex > commitIndex, `${fileName} must commit attachment changes only after the record save succeeds`);
        assert.match(page, /onSaveRef=\{attachmentSaveRef\}/);
    }
});
