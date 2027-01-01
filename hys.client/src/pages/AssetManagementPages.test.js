import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const readSource = (fileName) => fs.readFileSync(new URL(fileName, import.meta.url), 'utf8');

test('Asset cards expose the screenshot fields and use definition catalogs', () => {
    const source = readSource('./FixedAssetsPage.jsx');

    for (const label of [
        'Varlık Kodu',
        'KODU',
        'TANIMI',
        'Varlık Durumu',
        'Varlık Türü',
        'Sarf Yeri',
        'Bağlı Olduğu Varlık Kodu',
        'Cari',
        'Gider Merkezi',
        'Barkod Kodu',
        'Kayıt Kullanımda',
    ]) {
        assert.ok(source.includes(label), `${label} should be available on the asset form`);
    }
    assert.match(source, /api\/fixed-asset-definitions/);
    assert.match(source, /definitions\.filter\(\(definition\) => definition\.kind === kind\)/);
    assert.match(source, /Number\(definition\.categoryDefinitionId\) === Number\(form\.typeDefinitionId\)/);
    assert.match(source, /Number\(definition\.brandDefinitionId\) === Number\(form\.brandId\)/);
});

test('Each asset definition screen uses the standard fields without internal tabs', () => {
    const source = readSource('./FixedAssetDefinitionsPage.jsx');

    assert.match(source, /function FixedAssetDefinitionsPage\(\{ kind =/);
    assert.match(source, /<h2[^>]*>\{pageTitle\}<\/h2>/);
    assert.match(source, /<th[^>]*>Kod<\/th>/);
    assert.match(source, /<th[^>]*>Tanım<\/th>/);
    assert.match(source, /<th[^>]*>Durum<\/th>/);
    assert.doesNotMatch(source, /role="tablist"/);
    assert.match(source, /body: JSON\.stringify\(\{/);
    assert.match(source, /kind,\s+projectId:/);
    assert.match(source, /const showProjectColumn = kind === 'section'/);
    assert.match(source, /definition\.kind === 'project' && definition\.isActive/);
    assert.match(source, /Proje seçilmedi/);
    assert.match(source, /const showCategoryColumn = kind === 'brand'/);
    assert.match(source, /const showBrandColumn = kind === 'model'/);
    assert.match(source, /categoryDefinitionId: showCategoryColumn/);
    assert.match(source, /brandDefinitionId: showBrandColumn/);
});

test('Current cards expose the requested fields and submit country IDs as numbers', () => {
    const source = readSource('./CurrentsPage.jsx');

    for (const label of [
        'ID',
        'KODU',
        'TANIMI',
        'Cari Tip',
        'Telefon No',
        'Telefon No2',
        'Fax',
        'Mail Adresi',
        'İlçe',
        'Şehir',
        'Ülke',
        'Ödeme Şekli',
        'Ödeme Vadesi',
        'Aracı',
        'Vergi No',
        'Vergi Dairesi',
        'Adres',
        'Yetki Tip',
    ]) {
        assert.ok(source.includes(label), `${label} should be available on current cards`);
    }
    assert.match(source, /countryId: form\.countryId \? Number\(form\.countryId\) : null/);
    assert.match(source, /setNameSelect\('district', 'İlçe', 'district'\)/);
    assert.match(source, /setNameSelect\('city', 'Şehir', 'city'\)/);
    assert.match(source, /financeDefinitions\.find\(\(definition\) =>/);
    assert.doesNotMatch(source, /ÜlkeID|setInput\('section'/);
});

test('Fixed asset cards expose the requested legacy fields and ID/name pairs', () => {
    const source = readSource('./FixedAssetsPage.jsx');

    for (const label of [
        'ID',
        'KODU',
        'TANIMI',
        'Kapı No',
        'Araç Sahibi',
        'Sahip ID',
        'Şase No',
        'Motor No',
        'Proje',
        'KategoriID',
        'Kategori',
        'MarkaID',
        'Marka',
        'ModelID',
        'Model',
        'RenkID',
        'Renk',
        'Sorumlu',
        'Telefon',
    ]) {
        assert.ok(source.includes(label), `${label} should be available on fixed asset cards`);
    }
    assert.match(source, /brandId: form\.brandId \? Number\(form\.brandId\) : null/);
    assert.match(source, /modelId: form\.modelId \? Number\(form\.modelId\) : null/);
    assert.match(source, /colorId: form\.colorId \? Number\(form\.colorId\) : null/);
});

test('Current cards expose separate bank and attachment tabs and activity selection', () => {
    const source = readSource('./CurrentsPage.jsx');
    const detailsPanel = source.slice(
        source.indexOf('id="current-editor-panel-details"'),
        source.indexOf('id="current-editor-panel-banks"')
    );

    for (const label of ['Faaliyet', 'Banka Bilgileri', 'Dosyalar', 'Vergi No', 'Vergi Dairesi', 'IBAN', 'Varsayılan']) {
        assert.ok(source.includes(label), `${label} should be available on current cards`);
    }
    assert.match(detailsPanel, /setSelect\('paymentMethodId', 'Ödeme Şekli'/);
    assert.match(detailsPanel, /setSelect\('paymentTermId', 'Ödeme Vadesi'/);
    assert.doesNotMatch(detailsPanel, /Ödeme Şekli Kodu|Ödeme Vadesi Kodu/);
    assert.match(source, /bankAccounts: bankAccountsToSave\.map/);
    assert.match(source, /EntityAttachments entityType="currents"[^>]+embedded/);
    assert.match(source, /FINANCE_DEFINITIONS_URL/);
});

test('Finance definition and rate lists expose their requested linked fields', () => {
    const definitionsSource = readSource('./FinanceDefinitionListsPage.jsx');
    const ratesSource = readSource('./FinanceRatesPage.jsx');

    for (const label of ['Banka Listesi', 'Kart Listesi', 'Döviz Cinsi', 'Evrak Tipi', 'Sorumlu Personel', 'Gelir', 'Gider', 'Bakiye']) {
        assert.ok(definitionsSource.includes(label), `${label} should be available on finance definition lists`);
    }
    for (const label of ['Kaynak Döviz', 'Hedef Döviz', 'Alış Kur', 'Satış Kur', 'Kur Tarihi']) {
        assert.ok(ratesSource.includes(label), `${label} should be available on the rate list`);
    }
    assert.match(ratesSource, /finance-rates/);
});

test('Material KDV list uses standard material definition fields', () => {
    const source = readSource('./MaterialCatalogPage.jsx');
    assert.match(source, /'material-vat-definitions'/);
    assert.match(source, /\/material-vat-definitions/);
    assert.match(source, /label: 'KDV Kodu'/);
    assert.match(source, /label: 'KDV Tanımı'/);
});

test('Custody workflows select personnel, transfer between people, and return to a location', () => {
    const source = readSource('./AssetCustodiesPage.jsx');

    assert.match(source, /Teslim alan personel<select required/);
    assert.match(source, /\/transfer/);
    assert.match(source, /warehouseId:/);
    assert.match(source, /<option value="department">Departman<\/option>/);
    assert.match(source, /İade hedefi<select required/);
});
