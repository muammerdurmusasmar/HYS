import { apiFetch, localizeApiMessage } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useTableGrouping from '../hooks/useTableGrouping';
import usePageIconSize from '../hooks/usePageIconSize';
import { getPageIconColumnMinWidth } from '../data/pageIconSizes';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import EntityAttachments from '../components/EntityAttachments';
import DefaultAttachmentIcon from '../components/DefaultAttachmentIcon';

const API_URL = 'https://localhost:7027/api/fixedassets';
const CURRENTS_URL = 'https://localhost:7027/api/currents/lookups';
const DEFINITIONS_URL = 'https://localhost:7027/api/fixed-asset-definitions';
const CURRENCIES = ['TL', 'USD', 'EUR'];
const ASSET_DEFINITION_FIELDS = [
    { key: 'statusDefinitionId', kind: 'status', label: 'Varlık Durumu' },
    { key: 'typeDefinitionId', kind: 'type', label: 'Varlık Türü' },
    { key: 'groupDefinitionId', kind: 'group', label: 'Grup' },
    { key: 'sectionDefinitionId', kind: 'section', label: 'Kısım' },
    { key: 'usagePlaceDefinitionId', kind: 'usage-place', label: 'Sarf Yeri' },
    { key: 'operationDefinitionId', kind: 'operation', label: 'İşletme' },
    { key: 'projectDefinitionId', kind: 'project', label: 'Proje', required: false },
];
const KEYS = [
    'id', 'image', 'code', 'name', 'categoryId', 'category', 'statusName', 'typeName', 'groupName', 'sectionName',
    'usagePlaceName', 'operationName', 'projectName', 'parentAssetCode', 'ownerName', 'ownerId', 'address', 'brandId',
    'brand', 'modelId', 'model', 'expenseCenter', 'serialNumber', 'barcodeCode', 'maintenanceScore',
    'purchaseDate', 'purchaseCost', 'minuteProductionCost', 'maintenanceCost', 'downtimeCost', 'isLine',
    'isCirculatingAsset', 'isRentalAsset', 'isMainAsset', 'doorNumber', 'plateNumber', 'chassisNumber',
    'engineNumber', 'colorId', 'color', 'responsibleName', 'responsiblePhone', 'requiresMaintenance',
    'custodyStatus', 'currentRecipientName', 'currentDepartment', 'isActive',
];
const COLUMNS = [
    { key: 'id', label: 'ID', value: 'id' },
    { key: 'image', label: 'Görsel', value: (row) => row.defaultImageDataUrl ? 'Var' : 'Yok' },
    { key: 'code', label: 'KODU', value: 'code' },
    { key: 'name', label: 'TANIMI', value: 'name' },
    { key: 'categoryId', label: 'KategoriID', value: 'categoryId' },
    { key: 'category', label: 'Kategori', value: (row) => row.category || '-' },
    { key: 'statusName', label: 'Varlık Durumu', value: (row) => row.statusName || '-' },
    { key: 'typeName', label: 'Varlık Türü', value: (row) => row.typeName || '-' },
    { key: 'groupName', label: 'Grup', value: (row) => row.groupName || '-' },
    { key: 'sectionName', label: 'Kısım', value: (row) => row.sectionName || '-' },
    { key: 'usagePlaceName', label: 'Sarf Yeri', value: (row) => row.usagePlaceName || '-' },
    { key: 'operationName', label: 'İşletme', value: (row) => row.operationName || '-' },
    { key: 'projectName', label: 'Proje', value: (row) => row.projectName || '-' },
    { key: 'parentAssetCode', label: 'Bağlı Olduğu Varlık Kodu', value: (row) => row.parentAssetCode || '-' },
    { key: 'address', label: 'Adres', value: (row) => row.address || '-' },
    { key: 'brandId', label: 'MarkaID', value: (row) => row.brandId ?? '-' },
    { key: 'brand', label: 'Marka', value: (row) => row.brand || '-' },
    { key: 'modelId', label: 'ModelID', value: (row) => row.modelId ?? '-' },
    { key: 'model', label: 'Model', value: (row) => row.model || '-' },
    { key: 'serialNumber', label: 'Seri No', value: (row) => row.serialNumber || '-' },
    { key: 'barcodeCode', label: 'Barkod Kodu', value: (row) => row.barcodeCode || '-' },
    { key: 'expenseCenter', label: 'Gider Merkezi', value: (row) => row.expenseCenter || '-' },
    { key: 'doorNumber', label: 'Kapı No', value: (row) => row.doorNumber || '-' },
    { key: 'plateNumber', label: 'Plaka No', value: (row) => row.plateNumber || '-' },
    { key: 'ownerName', label: 'Araç Sahibi', value: (row) => row.ownerName || '-' },
    { key: 'ownerId', label: 'Sahip ID', value: (row) => row.ownerId ?? '-' },
    { key: 'chassisNumber', label: 'Şase No', value: (row) => row.chassisNumber || '-' },
    { key: 'engineNumber', label: 'Motor No', value: (row) => row.engineNumber || '-' },
    { key: 'colorId', label: 'RenkID', value: (row) => row.colorId ?? '-' },
    { key: 'color', label: 'Renk', value: (row) => row.color || '-' },
    { key: 'responsibleName', label: 'Sorumlu', value: (row) => row.responsibleName || '-' },
    { key: 'responsiblePhone', label: 'Telefon', value: (row) => row.responsiblePhone || '-' },
    { key: 'requiresMaintenance', label: 'Bakım Durumu', value: (row) => row.requiresMaintenance ? 'Bakım gerektirir' : 'Bakım gerektirmez' },
    { key: 'custodyStatus', label: 'Zimmet Durumu', value: (row) => row.custodyStatus || 'Boşta' },
    { key: 'currentRecipientName', label: 'Zimmetli Kişi', value: (row) => row.currentRecipientName || '-' },
    { key: 'currentDepartment', label: 'Zimmetli Birim', value: (row) => row.currentDepartment || '-' },
    { key: 'purchaseDate', label: 'Alış Tarihi', value: (row) => row.purchaseDate ? new Date(row.purchaseDate).toLocaleDateString('tr-TR') : '-' },
    { key: 'maintenanceScore', label: 'Bakım Puanı', value: (row) => row.maintenanceScore ?? '-' },
    { key: 'purchaseCost', label: 'Alış Fiyatı', value: (row) => row.purchaseCost == null ? '-' : `${Number(row.purchaseCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${row.purchaseCurrencyCode || 'TL'}` },
    { key: 'minuteProductionCost', label: 'Dakikalık Üretim Maliyeti', value: (row) => row.minuteProductionCost == null ? '-' : `${Number(row.minuteProductionCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${row.minuteProductionCurrencyCode || 'TL'}` },
    { key: 'maintenanceCost', label: 'Bakım Maliyeti', value: (row) => row.maintenanceCost == null ? '-' : `${Number(row.maintenanceCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${row.maintenanceCurrencyCode || 'TL'}` },
    { key: 'downtimeCost', label: 'Duruş Maliyeti', value: (row) => row.downtimeCost == null ? '-' : `${Number(row.downtimeCost).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${row.downtimeCurrencyCode || 'TL'}` },
    { key: 'isLine', label: 'Hat', value: (row) => row.isLine ? 'Evet' : 'Hayır' },
    { key: 'isCirculatingAsset', label: 'Dolaşan Varlık', value: (row) => row.isCirculatingAsset ? 'Evet' : 'Hayır' },
    { key: 'isRentalAsset', label: 'Kiralık Varlık', value: (row) => row.isRentalAsset ? 'Evet' : 'Hayır' },
    { key: 'isMainAsset', label: 'Ana Varlık', value: (row) => row.isMainAsset ? 'Evet' : 'Hayır' },
    { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const EMPTY = { code: '', name: '', category: 'Genel', statusDefinitionId: '', typeDefinitionId: '', groupDefinitionId: '', sectionDefinitionId: '', usagePlaceDefinitionId: '', operationDefinitionId: '', projectDefinitionId: '', parentAssetCode: '', address: '', expenseCenter: '', barcodeCode: '', maintenanceScore: '', purchaseCost: '', purchaseCurrencyCode: 'TL', minuteProductionCost: '', minuteProductionCurrencyCode: 'TL', maintenanceCost: '', maintenanceCurrencyCode: 'TL', downtimeCost: '', downtimeCurrencyCode: 'TL', isLine: false, isCirculatingAsset: false, isRentalAsset: false, isMainAsset: false, brand: '', brandId: '', model: '', modelId: '', serialNumber: '', plateNumber: '', doorNumber: '', ownerName: '', currentId: '', chassisNumber: '', engineNumber: '', color: '', colorId: '', responsibleName: '', responsiblePhone: '', requiresMaintenance: false, purchaseDate: '', description: '', isActive: true };
const FILTER_KEYS = Object.fromEntries(KEYS.map((key) => [key, key === 'isActive' ? 'status' : key]));
const FILTER_HINTS = Object.fromEntries(KEYS.map((key) => [key, ['isActive'].includes(key) ? 'Aktif/Pasif' : key === 'requiresMaintenance' ? 'Gerektirir/Gerektirmez' : key === 'custodyStatus' ? 'Boşta/Zimmetli' : key === 'image' ? 'Var/Yok' : 'İçerir…']));
const DEFAULT_WIDTHS = Object.fromEntries(KEYS.map((key) => [key, key === 'image' ? 54 : key === 'id' ? 65 : key === 'code' ? 145 : key === 'name' ? 200 : 145]));
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON_STYLE = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

function FixedAssetsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D' } }) {
    const [assets, setAssets] = useState([]);
    const [currents, setCurrents] = useState([]);
    const [definitions, setDefinitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [editingId, setEditingId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [filters, setFilters] = useState(Object.fromEntries(KEYS.map((key) => [FILTER_KEYS[key], ''])));
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const attachmentSaveRef = useRef(null);
    const [columnWidths, setColumnWidths] = useTablePreferences('fixed-assets', DEFAULT_WIDTHS);
    const iconColumnMinWidth = getPageIconColumnMinWidth(usePageIconSize('fixed-assets'));
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try { return JSON.parse(localStorage.getItem('hys-hidden-columns-fixed-assets')) || []; } catch { return []; }
    });
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('hys-column-order-fixed-assets'));
            return Array.isArray(saved) ? [...saved.filter((key) => KEYS.includes(key)), ...KEYS.filter((key) => !saved.includes(key))] : KEYS;
        } catch { return KEYS; }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const { groupKeys, setGroupKeys } = useTableGrouping('fixed-assets', KEYS);
    const canReadCurrents = hasPermission('currents.read');

    const fetchAssets = useCallback(async () => {
        try {
            setError('');
            const [response, currentsResponse, definitionsResponse] = await Promise.all([
                apiFetch(API_URL),
                canReadCurrents ? apiFetch(CURRENTS_URL) : Promise.resolve(null),
                apiFetch(DEFINITIONS_URL),
            ]);
            if (!response.ok) throw new Error('Demirbaş listesi alınamadı.');
            if (currentsResponse && !currentsResponse.ok) throw new Error('Cari sahip listesi alınamadı.');
            if (!definitionsResponse.ok) throw new Error('Varlık tanım listeleri alınamadı.');
            setAssets(await response.json());
            setCurrents(currentsResponse ? await currentsResponse.json() : []);
            setDefinitions(await definitionsResponse.json());
        } catch (fetchError) {
            setError(fetchError.message || 'Demirbaş listesi alınamadı.');
        } finally { setLoading(false); }
    }, [canReadCurrents]);

    useEffect(() => {
        const timeoutId = window.setTimeout(fetchAssets, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchAssets]);
    useEffect(() => { localStorage.setItem('hys-hidden-columns-fixed-assets', JSON.stringify(hiddenColumns)); }, [hiddenColumns]);
    useEffect(() => { localStorage.setItem('hys-column-order-fixed-assets', JSON.stringify(columnOrder)); }, [columnOrder]);

    const visibleColumns = useMemo(() => columnOrder.filter((key) => !hiddenColumns.includes(key)), [columnOrder, hiddenColumns]);
    const orderedColumns = useMemo(() => visibleColumns.map((key) => COLUMNS.find((column) => column.key === key)).filter(Boolean), [visibleColumns]);
    const filteredRows = useMemo(() => assets.filter((asset) => KEYS.every((key) => {
        const filter = String(filters[FILTER_KEYS[key]] || '').trim().toLocaleLowerCase('tr-TR');
        if (!filter) return true;
        const column = COLUMNS.find((item) => item.key === key);
        const raw = typeof column.value === 'function' ? column.value(asset) : asset[column.value];
        const normalizedRaw = String(raw ?? '').toLocaleLowerCase('tr-TR');
        return ['id', 'purchaseDate', 'maintenanceScore', 'purchaseCost', 'minuteProductionCost', 'maintenanceCost', 'downtimeCost'].includes(key)
            ? normalizedRaw.includes(filter)
            : normalizedRaw === filter;
    })), [assets, filters]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        if (key === 'image') return row.defaultImageDataUrl ? 1 : 0;
        if (key === 'purchaseDate') return row.purchaseDate ? new Date(row.purchaseDate).getTime() : null;
        if (key === 'purchaseCost') return row.purchaseCost == null ? null : Number(row.purchaseCost);
        if (key === 'isActive') return row.isActive;
        if (key === 'requiresMaintenance') return row.requiresMaintenance;
        if (key === 'custodyStatus') return row.currentRecipientName ? 'Zimmetli' : 'Boşta';
        return row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selectedAsset = assets.find((asset) => asset.id === selectedId) || null;
    const hasActiveFilter = Object.values(filters).some((value) => String(value).trim() !== '');

    const resizeColumn = (event, key) => {
        event.preventDefault(); event.stopPropagation();
        const startX = event.clientX; const startWidth = columnWidths[key] ?? 120;
        const handleMove = (moveEvent) => setColumnWidths((previous) => ({ ...previous, [key]: Math.max(65, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => { window.removeEventListener('mousemove', handleMove); window.removeEventListener('mouseup', handleUp); };
        window.addEventListener('mousemove', handleMove); window.addEventListener('mouseup', handleUp);
    };

    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) return;
        setColumnOrder((current) => {
            const next = current.filter((key) => key !== sourceKey);
            const targetIndex = next.indexOf(targetKey);
            next.splice(targetIndex < 0 ? next.length : targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return next;
        });
        setDraggedColumn(null);
    };

    const openNew = () => { if (!hasPermission('fixed-assets.create')) return; setEditingId(null); setForm({ ...EMPTY }); setError(''); setMessage(''); setModalOpen(true); };
    const openEdit = (asset) => {
        if (!hasPermission('fixed-assets.update')) return;
        setEditingId(asset.id);
        const selectedBrand = definitions.find((definition) =>
            definition.kind === 'brand' &&
            definition.id === asset.brandId &&
            definition.categoryDefinitionId === asset.typeDefinitionId &&
            definition.name === asset.brand);
        const selectedModel = selectedBrand && definitions.find((definition) =>
            definition.kind === 'model' &&
            definition.id === asset.modelId &&
            definition.brandDefinitionId === asset.brandId &&
            definition.name === asset.model);
        setForm({
            ...EMPTY,
            ...asset,
            currentId: asset.currentId ? String(asset.currentId) : '',
            brandId: selectedBrand ? String(asset.brandId) : '',
            brand: selectedBrand?.name || asset.brand || '',
            modelId: selectedModel ? String(asset.modelId) : '',
            model: selectedModel?.name || asset.model || '',
            colorId: asset.colorId ? String(asset.colorId) : '',
            statusDefinitionId: asset.statusDefinitionId ? String(asset.statusDefinitionId) : '',
            typeDefinitionId: asset.typeDefinitionId ? String(asset.typeDefinitionId) : '',
            groupDefinitionId: asset.groupDefinitionId ? String(asset.groupDefinitionId) : '',
            sectionDefinitionId: asset.sectionDefinitionId ? String(asset.sectionDefinitionId) : '',
            usagePlaceDefinitionId: asset.usagePlaceDefinitionId ? String(asset.usagePlaceDefinitionId) : '',
            operationDefinitionId: asset.operationDefinitionId ? String(asset.operationDefinitionId) : '',
            projectDefinitionId: asset.projectDefinitionId ? String(asset.projectDefinitionId) : '',
            purchaseDate: asset.purchaseDate ? asset.purchaseDate.slice(0, 10) : '',
            purchaseCost: asset.purchaseCost ?? '',
            maintenanceScore: asset.maintenanceScore ?? '',
            minuteProductionCost: asset.minuteProductionCost ?? '',
            maintenanceCost: asset.maintenanceCost ?? '',
            downtimeCost: asset.downtimeCost ?? '',
        });
        setError(''); setMessage(''); setModalOpen(true);
    };

    const saveAsset = async (event) => {
        event.preventDefault(); setError(''); setMessage('');
        const body = {
            ...form,
            currentId: form.currentId ? Number(form.currentId) : null,
            brandId: form.brandId ? Number(form.brandId) : null,
            modelId: form.modelId ? Number(form.modelId) : null,
            colorId: form.colorId ? Number(form.colorId) : null,
            statusDefinitionId: form.statusDefinitionId ? Number(form.statusDefinitionId) : null,
            typeDefinitionId: form.typeDefinitionId ? Number(form.typeDefinitionId) : null,
            groupDefinitionId: form.groupDefinitionId ? Number(form.groupDefinitionId) : null,
            sectionDefinitionId: form.sectionDefinitionId ? Number(form.sectionDefinitionId) : null,
            usagePlaceDefinitionId: form.usagePlaceDefinitionId ? Number(form.usagePlaceDefinitionId) : null,
            operationDefinitionId: form.operationDefinitionId ? Number(form.operationDefinitionId) : null,
            projectDefinitionId: form.projectDefinitionId ? Number(form.projectDefinitionId) : null,
            purchaseCost: form.purchaseCost === '' ? null : Number(form.purchaseCost),
            maintenanceScore: form.maintenanceScore === '' ? null : Number(form.maintenanceScore),
            minuteProductionCost: form.minuteProductionCost === '' ? null : Number(form.minuteProductionCost),
            maintenanceCost: form.maintenanceCost === '' ? null : Number(form.maintenanceCost),
            downtimeCost: form.downtimeCost === '' ? null : Number(form.downtimeCost),
            purchaseDate: form.purchaseDate || null,
        };
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
            });
            if (!response.ok) {
                let details = await response.text();
                try { details = JSON.parse(details); } catch { /* Keep the plain API message. */ }
                const rawMessage = typeof details === 'string' ? details : details.title || Object.values(details.errors || {}).flat().join(' ') || 'Demirbaş kaydedilemedi.';
                throw new Error(localizeApiMessage(rawMessage, 'Demirbaş kaydedilemedi.'));
            }
            if (editingId !== null) await attachmentSaveRef.current?.();
            setModalOpen(false); setMessage(editingId ? 'Demirbaş güncellendi.' : 'Demirbaş eklendi.'); await fetchAssets();
        } catch (saveError) { setError(saveError.message); }
    };

    const panelStyle = { padding: '18px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff' };
    const setFilter = (key, value) => { setFilters((current) => ({ ...current, [FILTER_KEYS[key]]: value })); setPage(1); };
    const clearFilters = () => { setFilters(Object.fromEntries(KEYS.map((key) => [FILTER_KEYS[key], '']))); setPage(1); };
    const formatCell = (asset, key) => {
        if (key === 'image') return <DefaultAttachmentIcon src={asset.defaultImageDataUrl} alt={`${asset.code} görseli`} pageId="fixed-assets" />;
        if (key === 'purchaseDate') return asset.purchaseDate ? new Date(asset.purchaseDate).toLocaleDateString('tr-TR') : '-';
        if (['purchaseCost', 'minuteProductionCost', 'maintenanceCost', 'downtimeCost'].includes(key)) {
            const currencyKey = { purchaseCost: 'purchaseCurrencyCode', minuteProductionCost: 'minuteProductionCurrencyCode', maintenanceCost: 'maintenanceCurrencyCode', downtimeCost: 'downtimeCurrencyCode' }[key];
            return asset[key] == null ? '-' : `${Number(asset[key]).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${asset[currencyKey] || 'TL'}`;
        }
        if (key === 'custodyStatus') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.currentRecipientName ? '#fef3c7' : '#dcfce7', color: asset.currentRecipientName ? '#92400e' : '#166534' }}>{asset.currentRecipientName ? 'Zimmetli' : 'Boşta'}</span>;
        if (key === 'isActive') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.isActive ? '#dcfce7' : '#fee2e2', color: asset.isActive ? '#166534' : '#991b1b' }}>{asset.isActive ? 'Aktif' : 'Pasif'}</span>;
        if (key === 'requiresMaintenance') return <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', background: asset.requiresMaintenance ? '#dbeafe' : '#f1f5f9', color: asset.requiresMaintenance ? '#1e40af' : '#475569' }}>{asset.requiresMaintenance ? 'Gerektirir' : 'Gerektirmez'}</span>;
        if (['isLine', 'isCirculatingAsset', 'isRentalAsset', 'isMainAsset'].includes(key)) return asset[key] ? 'Evet' : 'Hayır';
        return asset[key] ?? '-';
    };
    const getColumnWidth = (key) => key === 'image'
        ? Math.max(columnWidths[key] ?? DEFAULT_WIDTHS[key], iconColumnMinWidth)
        : columnWidths[key] ?? DEFAULT_WIDTHS[key];
    const ownerOptions = currents.slice();
    if (form.currentId && !ownerOptions.some((current) => String(current.id) === form.currentId)) {
        ownerOptions.push({ id: Number(form.currentId), code: '', name: form.ownerName || 'Pasif cari', isActive: false });
    }
    const brandOptions = definitions.filter((definition) =>
        definition.kind === 'brand' &&
        Number(definition.categoryDefinitionId) === Number(form.typeDefinitionId));
    const modelOptions = definitions.filter((definition) =>
        definition.kind === 'model' &&
        Number(definition.brandDefinitionId) === Number(form.brandId));
    const renderTextField = (key, label, required = false, maxLength = 200, type = 'text') => (
        <label key={key} style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
            <input type={type} required={required} maxLength={type === 'text' ? maxLength : undefined} min={type === 'number' ? 1 : undefined} step={type === 'number' ? 1 : undefined} value={form[key] || ''} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
        </label>
    );
    const renderDefinitionField = ({ key, kind, label, required = true }) => (
        <label key={key} style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
            <select required={required} value={form[key]} onChange={(event) => {
                const value = event.target.value;
                const definition = definitions.find((item) => item.kind === kind && String(item.id) === value);
                setForm((current) => ({
                    ...current,
                    [key]: value,
                    ...(key === 'typeDefinitionId' ? { category: definition?.name || '' } : {}),
                    ...(key === 'typeDefinitionId' ? { brandId: '', brand: '', modelId: '', model: '' } : {}),
                }));
            }} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                <option value="">{required ? 'Seçin' : 'Seçilmedi'}</option>
                {definitions.filter((definition) => definition.kind === kind).map((definition) => (
                    <option key={definition.id} value={definition.id} disabled={!definition.isActive}>
                        {definition.code} · {definition.name}{definition.isActive ? '' : ' (Pasif)'}
                    </option>
                ))}
            </select>
        </label>
    );
    const renderCatalogDefinitionField = (key, nameKey, label, options, disabled, idLabel) => (
        <div key={key}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                {label}
                <select disabled={disabled} value={form[key]} onChange={(event) => {
                    const value = event.target.value;
                    const definition = options.find((item) => String(item.id) === value);
                    setForm((current) => ({
                        ...current,
                        [key]: value,
                        [nameKey]: definition?.name || '',
                        ...(key === 'brandId' ? { modelId: '', model: '' } : {}),
                    }));
                }} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                    <option value="">Seçilmedi</option>
                    {options.map((definition) => (
                        <option key={definition.id} value={definition.id} disabled={!definition.isActive}>
                            {definition.code} · {definition.name}{definition.isActive ? '' : ' (Pasif)'}
                        </option>
                    ))}
                </select>
            </label>
            <label style={{ display: 'block', marginTop: '8px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                {idLabel}
                <input readOnly value={form[key] || ''} style={{ ...INPUT_STYLE, marginTop: '5px', background: '#f8fafc', fontWeight: 400 }} />
            </label>
        </div>
    );
    const renderAmountField = (key, label, currencyKey) => (
        <label key={key} style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <div style={{ display: 'flex', gap: '6px', marginTop: '5px' }}>
                <input type="number" min="0" step="0.01" value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT_STYLE, fontWeight: 400 }} />
                <select aria-label={`${label} para birimi`} value={form[currencyKey]} onChange={(event) => setForm((current) => ({ ...current, [currencyKey]: event.target.value }))} style={{ ...INPUT_STYLE, width: '82px', fontWeight: 400 }}>
                    {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                </select>
            </div>
        </label>
    );

    if (isFilterView) {
        return (
            <PageFilterView
                title="Varlık Listesi"
                onApply={() => setIsFilterView(false)}
                onClear={clearFilters}
            >
                {COLUMNS.map((column) => (
                    <label className="hys-page-filter-field" key={column.key}>
                        {column.label}
                        {['id', 'purchaseDate', 'maintenanceScore', 'purchaseCost', 'minuteProductionCost', 'maintenanceCost', 'downtimeCost'].includes(column.key)
                            ? <input type={column.key === 'id' || column.key === 'maintenanceScore' || column.key.toLowerCase().includes('cost') ? 'number' : 'text'} value={filters[FILTER_KEYS[column.key]]} placeholder={FILTER_HINTS[column.key]} onChange={(event) => setFilter(column.key, event.target.value)} />
                            : <ExistingDataSelect
                                value={filters[FILTER_KEYS[column.key]]}
                                options={getExistingDataOptions(assets, (asset) => {
                                    const value = typeof column.value === 'function' ? column.value(asset) : asset[column.value];
                                    return value === '-' ? '' : value;
                                })}
                                onChange={(value) => setFilter(column.key, value)}
                            />}
                    </label>
                ))}
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left', color: '#1e293b' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', gap: '14px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>
                                Varlık Listesi
                        <DefinitionExcelTransfer screenId="asset-cards" />
                        <ColumnVisibilityMenu columns={COLUMNS} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                    </h2>
                    <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
                </div>
                {error && <div role="alert" style={{ ...panelStyle, marginBottom: '10px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
                {message && <div role="status" style={{ ...panelStyle, marginBottom: '10px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
                <div className="hys-table-actions" role="toolbar" aria-label="Demirbaş tablosu işlemleri">
                    <ActionButton action="add" onClick={openNew} disabled={!hasPermission('fixed-assets.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                    <ActionButton action="edit" variant="edit" onClick={() => selectedAsset && openEdit(selectedAsset)} disabled={!selectedAsset || !hasPermission('fixed-assets.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                    <EntityAttachments entityType="assets" entityId={selectedAsset?.id} permissionModule="fixed-assets" />
                    <ListToolbarCount>
                        Filtrelenen: <strong>{filteredRows.length}</strong> / Toplam: <strong>{assets.length}</strong>
                        {hasActiveFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
                    </ListToolbarCount>
                    <span className="hys-table-actions__hint">Satırı seçip düzenleyebilir veya çift tıklayabilirsin.</span>
                </div>
                <ColumnGroupingBar columns={COLUMNS} groupKeys={groupKeys} setGroupKeys={setGroupKeys} permissionModule="fixed-assets" />
                <div style={{ ...panelStyle, padding: 0, overflow: 'auto' }}>
                    {loading ? <div style={{ padding: '24px' }}>Demirbaşlar yükleniyor…</div> : (
                        <table style={{ width: '100%', minWidth: '900px', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                            <colgroup>{orderedColumns.map((column) => <col key={column.key} style={{ width: `${getColumnWidth(column.key)}px` }} />)}</colgroup>
                            <thead>
                                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {orderedColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => { setSortConfig((previous) => toggleSort(previous, key, event?.shiftKey)); setPage(1); }} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={setDraggedColumn} onColumnDrop={moveColumn} style={{ width: `${getColumnWidth(column.key)}px`, textAlign: 'left' }} />)}
                                </tr>
                            </thead>
                            <tbody>
                                {pagination.pagedRows.length === 0 ? <tr><td colSpan={Math.max(1, orderedColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{assets.length ? 'Filtreye uygun demirbaş bulunamadı.' : 'Henüz demirbaş kaydı yok.'}</td></tr> : (
                                    <GroupedTableRows rows={pagination.pagedRows} groupKeys={groupKeys.filter((key) => !hiddenColumns.includes(key))} columns={COLUMNS} getGroupValue={(row, key) => key === 'image' ? (row.defaultImageDataUrl ? 'Var' : 'Yok') : row[key]} colSpan={orderedColumns.length} renderRow={(asset) => <tr key={asset.id} onClick={() => setSelectedId(asset.id)} onDoubleClick={() => openEdit(asset)} title={`Seçmek için tıkla, düzenlemek için ${shortcutMap.EDIT_RECORD} / çift tıkla`} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: asset.id === selectedId ? '#dbeafe' : '#fff', cursor: 'pointer' }}>{orderedColumns.map((column) => <td key={column.key} style={{ padding: column.key === 'image' ? '4px' : '9px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: column.key === 'image' ? 'center' : 'left' }}>{formatCell(asset, column.key)}</td>)}</tr>} />
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
                <div style={{ marginTop: '10px' }}><PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /></div>

            {modalOpen && <div className="hys-full-page-editor" role="presentation">
                <form onSubmit={saveAsset} style={{ width: 'min(720px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                    <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Demirbaş Kartını Düzenle' : 'Yeni Demirbaş Kartı'}</h2>
                    <ActiveCancelActions
                        submitAction={<button type="submit" style={{ ...BUTTON_STYLE, border: 0, background: '#2563eb', color: '#fff' }}>Kaydet</button>}
                        checked={!!form.isActive}
                        onChange={(isActive) => setForm((current) => ({ ...current, isActive }))}
                        onCancel={() => setModalOpen(false)}
                        activeLabel="Kayıt Kullanımda"
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
                        <section style={{ display: 'grid', alignContent: 'start', gap: '11px' }}>
                            <h3 style={{ margin: '0 0 2px', fontSize: '15px' }}>Genel Bilgiler</h3>
                            {renderTextField('code', 'KODU', true, 40)}
                            {renderTextField('name', 'TANIMI', true, 150)}
                            {ASSET_DEFINITION_FIELDS.map(renderDefinitionField)}
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>KategoriID
                                <input readOnly value={form.typeDefinitionId || ''} style={{ ...INPUT_STYLE, marginTop: '5px', background: '#f8fafc', fontWeight: 400 }} />
                            </label>
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Kategori
                                <input readOnly value={form.category || ''} style={{ ...INPUT_STYLE, marginTop: '5px', background: '#f8fafc', fontWeight: 400 }} />
                            </label>
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Bakım Puanı
                                <input type="number" min="0" step="0.01" value={form.maintenanceScore} onChange={(event) => setForm((current) => ({ ...current, maintenanceScore: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                            </label>
                            {renderAmountField('purchaseCost', 'Alış Fiyatı', 'purchaseCurrencyCode')}
                            {renderAmountField('minuteProductionCost', 'Dakikalık Üretim Maliyeti', 'minuteProductionCurrencyCode')}
                            {renderAmountField('maintenanceCost', 'Bakım Maliyeti', 'maintenanceCurrencyCode')}
                            {renderAmountField('downtimeCost', 'Duruş Maliyeti', 'downtimeCurrencyCode')}
                            {[
                                ['isLine', 'Hat'],
                                ['isCirculatingAsset', 'Dolaşan Varlık'],
                                ['isRentalAsset', 'Kiralık Varlık'],
                                ['isMainAsset', 'Ana Varlık'],
                            ].map(([key, label]) => (
                                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155' }}>
                                    <input type="checkbox" checked={!!form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.checked }))} /> {label}
                                </label>
                            ))}
                        </section>
                        <section style={{ display: 'grid', alignContent: 'start', gap: '11px' }}>
                            <h3 style={{ margin: '0 0 2px', fontSize: '15px' }}>Diğer Bilgiler</h3>
                            {renderTextField('parentAssetCode', 'Bağlı Olduğu Varlık Kodu', false, 40)}
                            {canReadCurrents ? (
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Cari
                                    <select value={form.currentId} onChange={(event) => {
                                        const current = ownerOptions.find((item) => String(item.id) === event.target.value);
                                        setForm((previous) => ({ ...previous, currentId: event.target.value, ownerName: current?.name || '' }));
                                    }} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                        <option value="">Cari seçilmedi</option>
                                        {ownerOptions.map((current) => <option key={current.id} value={current.id} disabled={current.isActive === false}>{current.code ? `${current.code} - ` : ''}{current.name}{current.isActive === false ? ' (Pasif)' : ''}</option>)}
                                    </select>
                                </label>
                            ) : (
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Cari
                                    <input maxLength={150} readOnly={!!form.currentId} value={form.ownerName || ''} onChange={(event) => setForm((current) => ({ ...current, ownerName: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400, background: form.currentId ? '#f1f5f9' : '#fff' }} />
                                    <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', fontWeight: 400, color: '#64748b' }}>Cari kartlarından seçim için Cari görüntüleme yetkisi gerekir.</span>
                                </label>
                            )}
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Sahip ID
                                <input readOnly value={form.currentId || ''} style={{ ...INPUT_STYLE, marginTop: '5px', background: '#f8fafc', fontWeight: 400 }} />
                            </label>
                            {renderTextField('address', 'Adres', false, 200)}
                            {renderCatalogDefinitionField('brandId', 'brand', 'Marka', brandOptions, !form.typeDefinitionId, 'MarkaID')}
                            {renderCatalogDefinitionField('modelId', 'model', 'Model', modelOptions, !form.brandId, 'ModelID')}
                            {renderTextField('expenseCenter', 'Gider Merkezi', false, 100)}
                            {renderTextField('serialNumber', 'Seri No', false, 100)}
                            {renderTextField('barcodeCode', 'Barkod Kodu', false, 100)}
                            {renderTextField('doorNumber', 'Kapı No', false, 50)}
                            {renderTextField('plateNumber', 'Plaka No', false, 50)}
                            {renderTextField('chassisNumber', 'Şase No', false, 100)}
                            {renderTextField('engineNumber', 'Motor No', false, 100)}
                            {renderTextField('colorId', 'RenkID', false, 10, 'number')}
                            {renderTextField('color', 'Renk', false, 80)}
                            {renderTextField('responsibleName', 'Sorumlu', false, 100)}
                            {renderTextField('responsiblePhone', 'Telefon', false, 40)}
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Alış Tarihi
                                <input type="date" value={form.purchaseDate || ''} onChange={(event) => setForm((current) => ({ ...current, purchaseDate: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                            </label>
                            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Açıklama
                                <textarea value={form.description || ''} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} rows={3} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400, resize: 'vertical' }} />
                            </label>
                        </section>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0 8px' }}><input type="checkbox" checked={!!form.requiresMaintenance} onChange={(event) => setForm((current) => ({ ...current, requiresMaintenance: event.target.checked }))} /> Bakım gerektirir; İş Emri varlık listesinde göster</label>
                    {editingId && <EntityAttachments entityType="assets" entityId={editingId} permissionModule="fixed-assets" embedded onSaveRef={attachmentSaveRef} />}
                    {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                </form>
            </div>}
        </div>
    );
}

export default FixedAssetsPage;
