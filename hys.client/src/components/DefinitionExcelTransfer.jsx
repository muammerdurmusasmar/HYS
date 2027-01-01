import { useRef, useState } from 'react';
import ListToolbarPortal from './ListToolbarPortal';
import * as XLSX from 'xlsx';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';

const API_ROOT = 'https://localhost:7027/api';

const fields = (...items) => items.map(([key, label, required = false, type = 'text', defaultValue]) => ({
    key,
    label,
    required,
    type,
    defaultValue,
}));

const CONFIGS = {
    warehouses: {
        permission: 'warehouses.create',
        title: 'Ambar tanımları',
        endpoint: `${API_ROOT}/warehouses`,
        fields: fields(['code', 'Ambar Kodu', true], ['name', 'Ambar Adı', true], ['location', 'Konum'], ['externalReferenceId', 'Dış Sistem Referans Kodu'], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    items: {
        permission: 'items.create',
        title: 'Malzeme kartları',
        endpoint: `${API_ROOT}/items`,
        fields: fields(['code', 'Malzeme Kodu', true], ['name', 'Malzeme Adı', true], ['unit', 'Birim', true], ['category', 'Tür', true], ['minimumStockLevel', 'Kritik Stok Sınırı', false, 'number'], ['externalReferenceId', 'Dış Sistem Referans Kodu'], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-scopes': {
        permission: 'items.create',
        title: 'Kapsam tanımları',
        endpoint: `${API_ROOT}/material-scopes`,
        fields: fields(['code', 'Kapsam Kodu', true], ['name', 'Kapsam Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-groups': {
        permission: 'items.create',
        title: 'Malzeme grup tanımları',
        endpoint: `${API_ROOT}/material-groups`,
        fields: fields(['scopeCode', 'Kapsam Kodu', true], ['code', 'Grup Kodu', true], ['name', 'Grup Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-subgroups': {
        permission: 'items.create',
        title: 'Malzeme alt grup tanımları',
        endpoint: `${API_ROOT}/material-subgroups`,
        fields: fields(['scopeCode', 'Kapsam Kodu', true], ['groupCode', 'Grup Kodu', true], ['code', 'Alt Grup Kodu', true], ['name', 'Alt Grup Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-types': {
        permission: 'items.create',
        title: 'Malzeme tür tanımları',
        endpoint: `${API_ROOT}/material-types`,
        fields: fields(['code', 'Tür Kodu', true], ['name', 'Tür Adı', true], ['typeCode', 'Tip Kodu', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-categories': {
        permission: 'items.create',
        title: 'Malzeme kategorileri',
        endpoint: `${API_ROOT}/material-categories`,
        fields: fields(['code', 'Kategori Kodu', true], ['name', 'Kategori Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-special-codes': {
        permission: 'items.create',
        title: 'Özel kod tanımları',
        endpoint: `${API_ROOT}/material-special-codes`,
        fields: fields(['groupCode', 'Kod Grubu', true], ['code', 'Özel Kod', true], ['name', 'Tanım', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-units': {
        permission: 'items.create',
        title: 'Malzeme birimleri',
        endpoint: `${API_ROOT}/material-units`,
        fields: fields(['code', 'Kodu', true], ['name', 'Tanımı', true], ['isActive', 'Aktif', false, 'boolean', true]),
    },
    'currency-units': {
        permission: 'items.create',
        title: 'Para birimleri',
        endpoint: `${API_ROOT}/finance-definitions`,
        fields: fields(['code', 'Para Birimi Kodu', true], ['name', 'Para Birimi Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-unit-prices': {
        permission: 'items.create',
        title: 'Malzeme birim fiyatları',
        endpoint: `${API_ROOT}/material-unit-prices`,
        fields: fields(['itemCode', 'Malzeme Kodu', true], ['unitCode', 'Birim Kodu', true], ['currencyCode', 'Para Birimi', true], ['unitPrice', 'Birim Fiyat', true, 'number'], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'material-recipes': {
        permission: 'items.create',
        title: 'Malzeme reçeteleri',
        endpoint: `${API_ROOT}/material-recipes`,
        fields: fields(['outputItemCode', 'Mamül / Yarı Mamül Kodu', true], ['name', 'Reçete Adı'], ['outputQuantity', 'Çıktı Miktarı', false, 'number'], ['isActive', 'Reçete Aktif (Evet/Hayır)', false, 'boolean', true], ['componentItemCode', 'Bileşen Malzeme Kodu', true], ['componentQuantity', 'Bileşen Miktarı', true, 'number'], ['unit', 'Birim', true]),
        instructions: 'Her satır bir bileşeni belirtir. Aynı çıktı koduna ait bileşenleri ayrı satırlara yazın.',
    },
    'asset-cards': {
        permission: 'fixed-assets.create',
        title: 'Varlık tanımları',
        endpoint: `${API_ROOT}/fixedassets`,
        fields: fields(['code', 'Varlık Kodu', true], ['name', 'Varlık Adı', true], ['category', 'Kategori', true], ['brand', 'Marka'], ['model', 'Model'], ['serialNumber', 'Seri Numarası'], ['plateNumber', 'Plaka'], ['ownerName', 'Sahip'], ['chassisNumber', 'Şase Numarası'], ['engineNumber', 'Motor Numarası'], ['color', 'Renk'], ['responsibleName', 'Sorumlu'], ['responsiblePhone', 'Sorumlu Telefonu'], ['requiresMaintenance', 'Bakım Gerektirir (Evet/Hayır)', false, 'boolean', false], ['purchaseDate', 'Alış Tarihi', false, 'date'], ['purchaseCost', 'Alış Bedeli', false, 'number'], ['description', 'Açıklama'], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'current-definitions': {
        permission: 'currents.create',
        title: 'Cari tanımları',
        endpoint: `${API_ROOT}/current-definitions`,
        fields: fields(['kind', 'Tanım Türü (type/category/payment-method/payment-term/activity/city/district)', true], ['code', 'Kod', true], ['name', 'Tanım Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
    },
    'finance-status-definitions': {
        permission: 'finance.create',
        title: 'Finans durumları',
        endpoint: `${API_ROOT}/finance-definitions`,
        fields: fields(['code', 'Durum Kodu', true], ['name', 'Durum Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true], ['isDefault', 'Varsayılan (Evet/Hayır)', false, 'boolean', false]),
    },
    contracts: {
        permission: 'contracts.create',
        title: 'Sözleşme ve birim fiyat tanımları',
        endpoint: `${API_ROOT}/sales-contracts`,
        fields: fields(['number', 'Sözleşme No', true], ['name', 'Sözleşme Adı', true], ['customerName', 'Müşteri Adı', true], ['startDate', 'Başlangıç Tarihi', true, 'date'], ['endDate', 'Bitiş Tarihi', false, 'date'], ['currencyCode', 'Para Birimi (TRY/USD/EUR)', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true], ['unitPriceCode', 'Birim Fiyat Kodu', true], ['unitPriceDescription', 'Birim Fiyat Açıklaması', true], ['unitPriceUnit', 'Birim', true], ['unitPrice', 'Birim Fiyat', true, 'number']),
        instructions: 'Her satır bir birim fiyatı belirtir. Aynı sözleşmenin başlık alanlarını her satırda aynı girin.',
    },
    'integration-params': {
        permission: 'integrations.create',
        title: 'ERP / API bağlantı tanımları',
        endpoint: `${API_ROOT}/externalconnections`,
        fields: fields(['name', 'Bağlantı Adı', true], ['type', 'Tür (SqlServer/RestApi)', true], ['server', 'SQL Server Adresi'], ['database', 'Veritabanı'], ['username', 'SQL Kullanıcı Adı'], ['password', 'SQL Parolası'], ['useIntegratedSecurity', 'Windows Kimlik Doğrulaması (Evet/Hayır)', false, 'boolean', false], ['encrypt', 'Şifreleme (Evet/Hayır)', false, 'boolean', true], ['trustServerCertificate', 'Sertifikaya Güven (Evet/Hayır)', false, 'boolean', false], ['baseUrl', 'API Adresi'], ['authType', 'API Kimlik Doğrulama (None/Bearer/ApiKey)'], ['authHeaderName', 'API Anahtar Başlığı'], ['credential', 'API Anahtarı / Token'], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
        instructions: 'Gizli parola ve token değerleri şablona yazılmaz; yalnızca yüklediğiniz dosyadaki değerler şifreli olarak saklanır.',
    },
};

const workOrderKinds = {
    'work-order-statuses': 'status',
    'work-order-priorities': 'priority',
    'work-order-types': 'type',
    'work-order-work-types': 'work-type',
    'work-order-waiting-reasons': 'waiting-reason',
};

function getConfig(screenId) {
    if (workOrderKinds[screenId]) {
        return {
            permission: 'work-orders.create',
            title: 'İş emri tanımları',
            endpoint: `${API_ROOT}/work-order-definitions/${workOrderKinds[screenId]}`,
            fields: fields(['code', 'Kod', true], ['name', 'Tanım Adı', true], ['isActive', 'Aktif (Evet/Hayır)', false, 'boolean', true]),
        };
    }
    return CONFIGS[screenId];
}

function normalizeHeader(value) {
    return String(value ?? '').replace(/^\uFEFF/, '').replace(/\s*\*$/, '').trim().toLocaleLowerCase('tr-TR');
}

function parseBoolean(value, emptyValue = true) {
    if (value === '' || value === null || value === undefined) return emptyValue;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLocaleLowerCase('tr-TR');
    if (['evet', 'e', 'yes', 'y', 'true', '1'].includes(normalized)) return true;
    if (['hayır', 'hayir', 'h', 'no', 'n', 'false', '0'].includes(normalized)) return false;
    throw new Error('Evet/Hayır değeri girilmelidir.');
}

function parseDate(value) {
    if (value === '' || value === null || value === undefined) return '';
    if (value instanceof Date && !Number.isNaN(value.valueOf())) return value.toISOString().slice(0, 10);
    if (typeof value === 'number') {
        const parsed = XLSX.SSF.parse_date_code(value);
        if (parsed) return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
    const text = String(value).trim();
    const turkishDate = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (turkishDate) return `${turkishDate[3]}-${turkishDate[2].padStart(2, '0')}-${turkishDate[1].padStart(2, '0')}`;
    const parsedDate = new Date(text);
    if (!Number.isNaN(parsedDate.valueOf())) return parsedDate.toISOString().slice(0, 10);
    throw new Error('Geçerli bir tarih girilmelidir.');
}

function parseCell(field, value) {
    if (field.type === 'boolean') return parseBoolean(value, field.defaultValue ?? true);
    if (field.type === 'number') {
        if (value === '' || value === null || value === undefined) return field.required ? Number.NaN : 0;
        const text = String(value).trim();
        const normalized = text.includes(',') && text.includes('.')
            ? text.replace(/\./g, '').replace(',', '.')
            : text.replace(',', '.');
        const parsed = Number(normalized);
        if (!Number.isFinite(parsed)) throw new Error('Sayısal değer girilmelidir.');
        return parsed;
    }
    if (field.type === 'date') return parseDate(value);
    return String(value ?? '').trim();
}

async function getJson(url, label) {
    const response = await apiFetch(url);
    const body = await readApiJson(response, `${label} alınamadı.`);
    if (!response.ok) throw new Error(getApiErrorMessage(body, `${label} alınamadı.`, response.status));
    return body;
}

async function postJson(url, payload, label, method = 'POST') {
    const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const body = await readApiJson(response, `${label} kaydedilemedi.`);
    if (!response.ok) {
        const error = new Error(getApiErrorMessage(body, `${label} kaydedilemedi.`, response.status));
        error.status = response.status;
        throw error;
    }
}

function keyOf(value) {
    return String(value ?? '').trim().toLocaleLowerCase('tr-TR');
}

function isBlankRow(row) {
    return row.every((cell) => cell === '' || cell === null || cell === undefined);
}

function groupBy(rows, getKey) {
    const groups = new Map();
    rows.forEach((row) => {
        const key = getKey(row);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    });
    return [...groups.values()];
}

function exportRows(screenId, records) {
    if (screenId === 'finance-status-definitions') {
        return records.filter((definition) => definition.kind === 'status');
    }
    if (screenId === 'currency-units') {
        return records.filter((definition) => definition.kind === 'currency');
    }
    if (screenId === 'material-recipes') {
        return records.flatMap((recipe) => recipe.lines.map((line) => ({
            outputItemCode: recipe.outputItemCode,
            name: recipe.name,
            outputQuantity: recipe.outputQuantity,
            isActive: recipe.isActive,
            componentItemCode: line.componentItemCode,
            componentQuantity: line.quantity,
            unit: line.unit,
        })));
    }
    if (screenId === 'contracts') {
        return records.flatMap((contract) => contract.unitPrices.map((price) => ({
            number: contract.number,
            name: contract.name,
            customerName: contract.customerName,
            startDate: contract.startDate,
            endDate: contract.endDate,
            currencyCode: contract.currencyCode,
            isActive: contract.isActive,
            unitPriceCode: price.code,
            unitPriceDescription: price.description,
            unitPriceUnit: price.unit,
            unitPrice: price.unitPrice,
        })));
    }
    if (screenId === 'integration-params') {
        return records.map((profile) => ({
            name: profile.name,
            type: profile.type,
            server: profile.settings?.server || '',
            database: profile.settings?.database || '',
            username: profile.settings?.username || '',
            password: '',
            useIntegratedSecurity: profile.settings?.useIntegratedSecurity ?? false,
            encrypt: profile.settings?.encrypt ?? true,
            trustServerCertificate: profile.settings?.trustServerCertificate ?? false,
            baseUrl: profile.settings?.baseUrl || '',
            authType: profile.settings?.authType || 'None',
            authHeaderName: profile.settings?.authHeaderName || 'X-API-Key',
            credential: '',
            isActive: profile.isActive,
        }));
    }
    if (screenId === 'material-unit-prices') {
        return records.map((price) => ({
            itemCode: price.itemCode,
            unitCode: price.unitCode,
            currencyCode: price.currencyCode,
            unitPrice: price.unitPrice,
            isActive: price.isActive,
        }));
    }
    return records;
}

async function importSimpleRows(config, rows, getExisting, getKey, buildPayload, resolveRow) {
    const existing = await getJson(config.endpoint, config.title);
    const seen = new Set(getExisting(existing).map(getKey));
    const result = { inserted: 0, skipped: 0, errors: [] };
    for (const row of rows) {
        try {
            const resolved = resolveRow ? await resolveRow(row) : row;
            const key = getKey(resolved);
            if (seen.has(key)) {
                result.skipped++;
                continue;
            }
            await postJson(config.endpoint, buildPayload(resolved), config.title);
            seen.add(key);
            result.inserted++;
        } catch (error) {
            if (error.status === 409) result.skipped++;
            else result.errors.push(`Satır ${row.__rowNumber}: ${error.message}`);
        }
    }
    return result;
}

async function importDefinitionRows(screenId, config, rows) {
    if (screenId === 'warehouses') {
        return importSimpleRows(config, rows, (list) => list, (row) => keyOf(row.code),
            (row) => ({ code: row.code, name: row.name, location: row.location || null, externalReferenceId: row.externalReferenceId || null, isActive: row.isActive }));
    }
    if (screenId === 'items') {
        return importSimpleRows(config, rows, (list) => list, (row) => keyOf(row.code),
            (row) => ({ code: row.code, name: row.name, unit: row.unit, category: row.category, minimumStockLevel: row.minimumStockLevel, isActive: row.isActive, externalReferenceId: row.externalReferenceId || null }));
    }
    if (screenId === 'material-scopes' || screenId === 'material-types' || screenId === 'material-categories') {
        return importSimpleRows(config, rows, (list) => list, (row) => keyOf(row.code),
            (row) => screenId === 'material-types'
                ? { code: row.code, name: row.name, typeCode: row.typeCode, isActive: row.isActive }
                : { code: row.code, name: row.name, isActive: row.isActive });
    }
    if (screenId === 'material-special-codes') {
        return importSimpleRows(config, rows, (list) => list,
            (row) => `${keyOf(row.groupCode)}|${keyOf(row.code)}`,
            (row) => ({ groupCode: row.groupCode, code: row.code, name: row.name, isActive: row.isActive }));
    }
    if (screenId === 'material-units') {
        return importSimpleRows(config, rows, (list) => list, (row) => keyOf(row.code),
            (row) => ({ code: row.code, name: row.name, isActive: row.isActive }));
    }
    if (screenId === 'currency-units') {
        return importSimpleRows(config, rows, (list) => list.filter((item) => item.kind === 'currency'),
            (row) => keyOf(row.code),
            (row) => ({ kind: 'currency', code: row.code.toUpperCase(), name: row.name, currencyCode: null, warehouseId: null, inventoryDirection: null, isActive: row.isActive, isDefault: false }));
    }
    if (screenId === 'material-unit-prices') {
        const [items, units, currencies] = await Promise.all([
            getJson(`${API_ROOT}/items`, 'Malzeme kartları'),
            getJson(`${API_ROOT}/material-units`, 'Malzeme birimleri'),
            getJson(`${API_ROOT}/finance-definitions`, 'Para birimleri'),
        ]);
        return importSimpleRows(config, rows, (list) => list,
            (row) => `${keyOf(row.itemCode)}|${keyOf(row.unitCode)}|${keyOf(row.currencyCode)}`,
            (row) => ({
                itemId: row.itemId,
                materialUnitId: row.materialUnitId,
                currencyCode: row.currencyCode,
                unitPrice: row.unitPrice,
                isActive: row.isActive,
            }),
            (row) => {
                const item = items.find((entry) => entry.isActive && keyOf(entry.code) === keyOf(row.itemCode));
                if (!item) throw new Error(`Aktif malzeme bulunamadı: ${row.itemCode}`);
                const unit = units.find((entry) => entry.isActive && keyOf(entry.code) === keyOf(row.unitCode));
                if (!unit) throw new Error(`Aktif birim bulunamadı: ${row.unitCode}`);
                const currency = currencies.find((entry) => entry.kind === 'currency' && entry.isActive && keyOf(entry.code) === keyOf(row.currencyCode));
                if (!currency) throw new Error(`Aktif para birimi bulunamadı: ${row.currencyCode}`);
                return { ...row, itemId: item.id, materialUnitId: unit.id, currencyCode: currency.code };
            });
    }
    if (screenId === 'material-groups') {
        const scopes = await getJson(`${API_ROOT}/material-scopes`, 'Kapsam tanımları');
        return importSimpleRows(config, rows, (list) => list,
            (row) => `${keyOf(row.materialScopeId)}|${keyOf(row.code)}`,
            (row) => ({ code: row.code, name: row.name, isActive: row.isActive, materialScopeId: row.materialScopeId }),
            (row) => {
                const scope = scopes.find((item) => item.isActive && keyOf(item.code) === keyOf(row.scopeCode));
                if (!scope) throw new Error(`Aktif kapsam bulunamadı: ${row.scopeCode}`);
                return { ...row, materialScopeId: scope.id };
            });
    }
    if (screenId === 'material-subgroups') {
        const groups = await getJson(`${API_ROOT}/material-groups`, 'Malzeme grupları');
        return importSimpleRows(config, rows, (list) => list,
            (row) => `${keyOf(row.materialGroupId)}|${keyOf(row.code)}`,
            (row) => ({ code: row.code, name: row.name, isActive: row.isActive, materialGroupId: row.materialGroupId }),
            (row) => {
                const group = groups.find((item) => item.isActive &&
                    keyOf(item.scopeCode) === keyOf(row.scopeCode) &&
                    keyOf(item.code) === keyOf(row.groupCode));
                if (!group) throw new Error(`Aktif grup bulunamadı: ${row.scopeCode}/${row.groupCode}`);
                return { ...row, materialGroupId: group.id };
            });
    }
    if (workOrderKinds[screenId]) {
        return importSimpleRows(config, rows, (list) => list,
            (row) => keyOf(row.code),
            (row) => ({ code: row.code, name: row.name, isActive: row.isActive }));
    }
    if (screenId === 'current-definitions') {
        const validKinds = new Set(['type', 'category', 'payment-method', 'payment-term', 'activity', 'city', 'district']);
        const invalidRows = rows.filter((row) => !validKinds.has(keyOf(row.kind)));
        const usableRows = rows.filter((row) => validKinds.has(keyOf(row.kind)));
        const result = await importSimpleRows(config, usableRows,
            (list) => list,
            (row) => `${keyOf(row.kind)}|${keyOf(row.code)}`,
            (row) => ({ kind: keyOf(row.kind), code: row.code, name: row.name, isActive: row.isActive }));
        result.errors.push(...invalidRows.map((row) => `Satır ${row.__rowNumber}: Cari tanım türü geçersiz.`));
        return result;
    }
    if (screenId === 'finance-status-definitions') {
        const defaults = rows.filter((row) => row.isDefault);
        if (defaults.length > 1) {
            return { inserted: 0, skipped: 0, errors: ['Bir Excel aktarımında en fazla bir finans durumu varsayılan seçilebilir.'] };
        }
        return importSimpleRows(config, rows, (list) => list.filter((item) => item.kind === 'status'),
            (row) => keyOf(row.code),
            (row) => ({ kind: 'status', code: row.code, name: row.name, isActive: row.isActive, isDefault: row.isDefault, currencyCode: null, warehouseId: null, inventoryDirection: null }));
    }
    if (screenId === 'asset-cards') {
        return importSimpleRows(config, rows, (list) => list, (row) => keyOf(row.code),
            (row) => ({
                code: row.code,
                name: row.name,
                category: row.category,
                brand: row.brand || null,
                model: row.model || null,
                serialNumber: row.serialNumber || null,
                plateNumber: row.plateNumber || null,
                ownerName: row.ownerName || null,
                chassisNumber: row.chassisNumber || null,
                engineNumber: row.engineNumber || null,
                color: row.color || null,
                responsibleName: row.responsibleName || null,
                responsiblePhone: row.responsiblePhone || null,
                requiresMaintenance: row.requiresMaintenance,
                purchaseDate: row.purchaseDate || null,
                purchaseCost: row.purchaseCost,
                description: row.description || null,
                isActive: row.isActive,
            }));
    }
    if (screenId === 'contracts') return importContracts(config, rows);
    if (screenId === 'material-recipes') return importRecipes(config, rows);
    if (screenId === 'integration-params') return importConnections(config, rows);
    return { inserted: 0, skipped: 0, errors: ['Bu tanım ekranında Excel aktarımı henüz yapılandırılmadı.'] };
}

async function importContracts(config, rows) {
    const existing = await getJson(config.endpoint, config.title);
    const seen = new Set(existing.map((item) => keyOf(item.number)));
    const result = { inserted: 0, skipped: 0, errors: [] };
    for (const group of groupBy(rows, (row) => keyOf(row.number))) {
        const first = group[0];
        if (seen.has(keyOf(first.number))) {
            result.skipped++;
            continue;
        }
        const header = ['name', 'customerName', 'startDate', 'endDate', 'currencyCode', 'isActive'];
        if (group.some((row) => header.some((key) => String(row[key] ?? '') !== String(first[key] ?? '')))) {
            result.errors.push(`Satır ${first.__rowNumber}: Aynı sözleşme numarasındaki başlık alanları tutarlı olmalıdır.`);
            continue;
        }
        try {
            const unitPrices = group.map((row) => ({
                code: row.unitPriceCode,
                description: row.unitPriceDescription,
                unit: row.unitPriceUnit,
                unitPrice: row.unitPrice,
            }));
            await postJson(config.endpoint, {
                number: first.number,
                name: first.name,
                customerName: first.customerName,
                startDate: `${first.startDate}T00:00:00`,
                endDate: first.endDate ? `${first.endDate}T00:00:00` : null,
                currencyCode: first.currencyCode.toUpperCase(),
                isActive: first.isActive,
                unitPrices,
            }, config.title);
            seen.add(keyOf(first.number));
            result.inserted++;
        } catch (error) {
            if (error.status === 409) result.skipped++;
            else result.errors.push(`Satır ${first.__rowNumber}: ${error.message}`);
        }
    }
    return result;
}

async function importRecipes(config, rows) {
    const [items, existingRecipes] = await Promise.all([
        getJson(`${API_ROOT}/items`, 'Malzeme kartları'),
        getJson(config.endpoint, config.title),
    ]);
    const itemByCode = new Map(items.filter((item) => item.isActive).map((item) => [keyOf(item.code), item]));
    const seen = new Set(existingRecipes.map((recipe) => recipe.outputItemId));
    const result = { inserted: 0, skipped: 0, errors: [] };
    for (const group of groupBy(rows, (row) => keyOf(row.outputItemCode))) {
        const first = group[0];
        const output = itemByCode.get(keyOf(first.outputItemCode));
        if (!output) {
            result.errors.push(`Satır ${first.__rowNumber}: Aktif çıktı malzemesi bulunamadı: ${first.outputItemCode}`);
            continue;
        }
        if (seen.has(output.id)) {
            result.skipped++;
            continue;
        }
        try {
            if (group.some((row) =>
                keyOf(row.name) !== keyOf(first.name) ||
                row.outputQuantity !== first.outputQuantity ||
                row.isActive !== first.isActive))
                throw new Error('Aynı reçetenin adı, çıktı miktarı ve aktif durumu satırlar arasında aynı olmalıdır.');
            const componentIds = group.map((row) => itemByCode.get(keyOf(row.componentItemCode))?.id);
            if (componentIds.some((id) => !id)) throw new Error('Aktif bileşen malzemesi bulunamadı.');
            if (componentIds.includes(output.id)) throw new Error('Bir malzeme kendi reçetesinde kullanılamaz.');
            if (new Set(componentIds).size !== componentIds.length) throw new Error('Aynı bileşen reçetede birden fazla satırda kullanılamaz.');
            await postJson(`${config.endpoint}/by-item/${output.id}`, {
                name: first.name || output.name,
                outputQuantity: first.outputQuantity || 1,
                isActive: first.isActive,
                lines: group.map((row, index) => ({
                    componentItemId: componentIds[index],
                    quantity: row.componentQuantity,
                    unit: row.unit,
                })),
            }, config.title, 'PUT');
            seen.add(output.id);
            result.inserted++;
        } catch (error) {
            if (error.status === 409) result.skipped++;
            else result.errors.push(`Satır ${first.__rowNumber}: ${error.message}`);
        }
    }
    return result;
}

async function importConnections(config, rows) {
    const existing = await getJson(config.endpoint, config.title);
    const seen = new Set(existing.map((item) => keyOf(item.name)));
    const result = { inserted: 0, skipped: 0, errors: [] };
    for (const row of rows) {
        if (seen.has(keyOf(row.name))) {
            result.skipped++;
            continue;
        }
        try {
            const sqlServer = keyOf(row.type) === 'sqlserver';
            const isIntegrated = row.useIntegratedSecurity;
            const authType = ({ none: 'None', bearer: 'Bearer', apikey: 'ApiKey' })[keyOf(row.authType)] || 'None';
            if (!sqlServer && keyOf(row.type) !== 'restapi') throw new Error('Tür SqlServer veya RestApi olmalıdır.');
            if (sqlServer && (!row.server || !row.database || (!isIntegrated && (!row.username || !row.password))))
                throw new Error('SQL Server/Veritabanı ve kimlik doğrulamaya göre kullanıcı/parola zorunludur.');
            if (!sqlServer && (!row.baseUrl || !['none', 'bearer', 'apikey'].includes(keyOf(row.authType || 'None')) ||
                (authType !== 'None' && !row.credential) ||
                (authType === 'ApiKey' && !row.authHeaderName)))
                throw new Error('API adresi geçerli olmalı; kimlik doğrulama türüne göre anahtar ve başlık doldurulmalıdır.');
            await postJson(config.endpoint, {
                name: row.name,
                type: sqlServer ? 'SqlServer' : 'RestApi',
                isActive: row.isActive,
                settings: sqlServer
                    ? {
                        server: row.server,
                        database: row.database,
                        username: row.username,
                        password: row.password,
                        useIntegratedSecurity: isIntegrated,
                        encrypt: row.encrypt,
                        trustServerCertificate: row.trustServerCertificate,
                    }
                    : {
                        baseUrl: row.baseUrl,
                        authType,
                        authHeaderName: row.authHeaderName || 'X-API-Key',
                        credential: row.credential,
                    },
            }, config.title);
            seen.add(keyOf(row.name));
            result.inserted++;
        } catch (error) {
            if (error.status === 409) result.skipped++;
            else result.errors.push(`Satır ${row.__rowNumber}: ${error.message}`);
        }
    }
    return result;
}

export default function DefinitionExcelTransfer({ screenId }) {
    const config = getConfig(screenId);
    const fileInputRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [report, setReport] = useState(null);
    const [error, setError] = useState('');
    if (!config) return null;

    const downloadTemplate = () => {
        const sheet = XLSX.utils.aoa_to_sheet([config.fields.map((field) => `${field.label}${field.required ? ' *' : ''}`)]);
        sheet['!cols'] = config.fields.map((field) => ({ wch: Math.max(16, field.label.length + 3) }));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, 'Şablon');
        XLSX.writeFile(workbook, `${screenId}-sablon.xlsx`);
        setMenuOpen(false);
    };

    const exportData = async () => {
        setLoading(true);
        setError('');
        setReport(null);
        try {
            const records = await getJson(config.endpoint, config.title);
            const rows = exportRows(screenId, records);
            const sheet = XLSX.utils.aoa_to_sheet([
                config.fields.map((field) => field.label),
                ...rows.map((row) => config.fields.map((field) => row[field.key] ?? '')),
            ]);
            sheet['!cols'] = config.fields.map((field) => ({ wch: Math.max(16, field.label.length + 3) }));
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, sheet, 'Veriler');
            XLSX.writeFile(workbook, `${screenId}-veriler.xlsx`);
        } catch (exportError) {
            setError(exportError.message);
        } finally {
            setLoading(false);
            setMenuOpen(false);
        }
    };

    const handleFile = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setLoading(true);
        setError('');
        setReport(null);
        try {
            const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
            const firstSheetName = workbook.SheetNames[0];
            if (!firstSheetName) throw new Error('Excel dosyasında çalışma sayfası bulunamadı.');
            const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], { header: 1, defval: '', raw: true });
            if (!matrix.length) throw new Error('Excel dosyası boş.');
            const headerIndexes = new Map(matrix[0].map((header, index) => [normalizeHeader(header), index]));
            const missingHeaders = config.fields.filter((field) => field.required && !headerIndexes.has(normalizeHeader(field.label)));
            if (missingHeaders.length) throw new Error(`Şablonda zorunlu sütunlar bulunamadı: ${missingHeaders.map((field) => field.label).join(', ')}`);

            const rows = [];
            const errors = [];
            matrix.slice(1).forEach((sourceRow, index) => {
                if (isBlankRow(sourceRow)) return;
                const row = { __rowNumber: index + 2 };
                for (const field of config.fields) {
                    const value = sourceRow[headerIndexes.get(normalizeHeader(field.label))] ?? '';
                    if (field.required && String(value).trim() === '') {
                        errors.push(`Satır ${index + 2}: ${field.label} zorunludur.`);
                        continue;
                    }
                    try {
                        row[field.key] = parseCell(field, value);
                    } catch (parseError) {
                        errors.push(`Satır ${index + 2}: ${field.label}: ${parseError.message}`);
                    }
                }
                if (!errors.some((message) => message.startsWith(`Satır ${index + 2}:`))) rows.push(row);
            });
            if (!rows.length && !errors.length) throw new Error('Excel dosyasında aktarılacak satır bulunamadı.');
            const result = rows.length ? await importDefinitionRows(screenId, config, rows) : { inserted: 0, skipped: 0, errors: [] };
            setReport({ ...result, errors: [...errors, ...result.errors] });
        } catch (uploadError) {
            setError(uploadError.message);
        } finally {
            setLoading(false);
            setMenuOpen(false);
        }
    };

    return (
        <ListToolbarPortal>
        <span className="hys-definition-excel-transfer" style={{ display: 'inline-flex', justifyContent: 'flex-end', position: 'relative', padding: 0 }}>
            <div style={{ position: 'relative' }}>
                <button
                    type="button"
                    aria-label="Excel veri aktarımı"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                    disabled={loading}
                    style={{ border: '1px solid #15803d', borderRadius: '6px', background: '#f0fdf4', color: '#166534', padding: '7px 12px', fontWeight: 700, cursor: loading ? 'wait' : 'pointer' }}
                >
                    📊 Excel ▾
                </button>
                {menuOpen && (
                    <div role="menu" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 30, minWidth: '190px', padding: '4px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', boxShadow: '0 8px 24px #0f172a22' }}>
                        <button type="button" role="menuitem" onClick={downloadTemplate} style={menuItemStyle}>Şablon indir</button>
                        <button type="button" role="menuitem" onClick={exportData} style={menuItemStyle}>Excel'e aktar</button>
                        <button
                            type="button"
                            role="menuitem"
                            disabled={!hasPermission(config.permission)}
                            title={!hasPermission(config.permission) ? 'Aktarım için ekleme yetkisi gerekir.' : undefined}
                            onClick={() => fileInputRef.current?.click()}
                            style={{ ...menuItemStyle, opacity: hasPermission(config.permission) ? 1 : 0.5 }}
                        >
                            Excel yükle
                        </button>
                    </div>
                )}
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFile} style={{ display: 'none' }} />
            </div>
            {(error || report) && (
                <div role={error || report?.errors.length ? 'alert' : 'status'} style={{ position: 'absolute', right: '16px', top: '44px', zIndex: 29, width: 'min(560px, 90vw)', maxHeight: '240px', overflowY: 'auto', padding: '10px 12px', borderRadius: '6px', border: `1px solid ${error || report?.errors.length ? '#fecaca' : '#86efac'}`, background: error || report?.errors.length ? '#fff1f2' : '#f0fdf4', color: error || report?.errors.length ? '#991b1b' : '#166534', boxShadow: '0 6px 20px #0f172a1a', fontSize: '13px' }}>
                    {error && <div>{error}</div>}
                    {report && (
                        <>
                            <strong>{config.title}: {report.inserted} eklendi, {report.skipped} mevcut kayıt atlandı, {report.errors.length} satır hatalı.</strong>
                            {report.errors.length > 0 && <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>{report.errors.slice(0, 20).map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}</ul>}
                            {report.inserted > 0 && <button type="button" onClick={() => window.location.reload()} style={{ ...menuItemStyle, marginTop: '6px', color: '#166534', fontWeight: 700 }}>Listeyi yenile</button>}
                        </>
                    )}
                </div>
            )}
        </span>
        </ListToolbarPortal>
    );
}

const menuItemStyle = {
    display: 'block',
    width: '100%',
    padding: '8px 10px',
    border: 0,
    borderRadius: '4px',
    background: '#fff',
    color: '#0f172a',
    textAlign: 'left',
    cursor: 'pointer',
};
