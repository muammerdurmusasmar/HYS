import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import GroupedTableRows from '../components/GroupedTableRows';
import ListToolbarCount from '../components/ListToolbarCount';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { getExistingDataOptions } from '../components/existingDataOptions';
import useColumnLayout from '../hooks/useColumnLayout';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_ROOT = 'https://localhost:7027/api';
const INPUT_STYLE = {
    width: '100%',
    minHeight: 38,
    padding: '8px 10px',
    border: '1px solid #cbd5e1',
    borderRadius: 6,
    background: '#fff',
    color: '#1e293b',
    font: 'inherit',
};

const CONFIGS = {
    'material-special-codes': {
        title: '06 ÖzelKod Tanımları',
        endpoint: `${API_ROOT}/material-special-codes`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'groupCode', label: 'Kod Grubu', value: (row) => row.groupCode },
            { key: 'code', label: 'Özel Kod', value: (row) => row.code },
            { key: 'name', label: 'Tanım', value: (row) => row.name },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'groupCode', label: 'Kod Grubu', required: true, defaultValue: 'GENEL' },
            { key: 'code', label: 'Özel Kod', required: true },
            { key: 'name', label: 'Tanım', required: true },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { groupCode: 'GENEL', code: '', name: '', isActive: true },
        widths: { id: 70, groupCode: 150, code: 150, name: 280, isActive: 110 },
    },
    'material-units': {
        title: '10 Birim Listesi',
        endpoint: `${API_ROOT}/material-units`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'code', label: 'Kodu', value: (row) => row.code },
            { key: 'name', label: 'Tanımı', value: (row) => row.name },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'code', label: 'Kodu', required: true, maxLength: 30 },
            { key: 'name', label: 'Tanımı', required: true, maxLength: 100 },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { code: '', name: '', isActive: true },
        widths: { id: 70, code: 140, name: 240, isActive: 110 },
    },
    'material-categories': {
        title: '09 Kategori Listesi',
        endpoint: `${API_ROOT}/material-categories`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'code', label: 'Kategori Kodu', value: (row) => row.code },
            { key: 'name', label: 'Kategori Adı', value: (row) => row.name },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'code', label: 'Kategori Kodu', required: true, maxLength: 40 },
            { key: 'name', label: 'Kategori Adı', required: true, maxLength: 150 },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { code: '', name: '', isActive: true },
        widths: { id: 70, code: 180, name: 300, isActive: 110 },
    },
    'material-vat-definitions': {
        title: '12 KDV Listesi',
        endpoint: `${API_ROOT}/material-vat-definitions`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'code', label: 'KDV Kodu', value: (row) => row.code },
            { key: 'name', label: 'KDV Tanımı', value: (row) => row.name },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'code', label: 'KDV Kodu', required: true, maxLength: 40 },
            { key: 'name', label: 'KDV Tanımı', required: true, maxLength: 150 },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { code: '', name: '', isActive: true },
        widths: { id: 70, code: 150, name: 260, isActive: 110 },
    },
    'currency-units': {
        title: '11 Para Birim Listesi',
        endpoint: `${API_ROOT}/finance-definitions`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'code', label: 'Para Birimi Kodu', value: (row) => row.code },
            { key: 'name', label: 'Para Birimi', value: (row) => row.name },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'code', label: 'Para Birimi Kodu', required: true, maxLength: 40, uppercase: true },
            { key: 'name', label: 'Para Birimi Adı', required: true, maxLength: 150 },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { code: '', name: '', isActive: true },
        widths: { id: 70, code: 190, name: 300, isActive: 110 },
        filterKind: 'currency',
    },
    'material-unit-prices': {
        title: '13 Malzeme Birim Fiyat Listesi',
        endpoint: `${API_ROOT}/material-unit-prices`,
        columns: [
            { key: 'id', label: 'ID', value: (row) => row.id },
            { key: 'itemCode', label: 'Malzeme Kodu', value: (row) => row.itemCode },
            { key: 'itemName', label: 'Malzeme', value: (row) => row.itemName },
            { key: 'unitCode', label: 'Birim', value: (row) => `${row.unitCode} - ${row.unitName}` },
            { key: 'currencyCode', label: 'Para Birimi', value: (row) => row.currencyCode },
            { key: 'unitPrice', label: 'Birim Fiyat', value: (row) => row.unitPrice },
            { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
        ],
        fields: [
            { key: 'itemId', label: 'Malzeme', type: 'item', required: true },
            { key: 'materialUnitId', label: 'Birim', type: 'unit', required: true },
            { key: 'currencyCode', label: 'Para Birimi', type: 'currency', required: true },
            { key: 'unitPrice', label: 'Birim Fiyat', type: 'number', min: 0, step: '0.000001', required: true },
            { key: 'isActive', label: 'Aktif', type: 'checkbox', defaultValue: true },
        ],
        initialForm: { itemId: '', materialUnitId: '', currencyCode: '', unitPrice: 0, isActive: true },
        widths: { id: 70, itemCode: 140, itemName: 240, unitCode: 180, currencyCode: 130, unitPrice: 150, isActive: 110 },
        needsPriceLookups: true,
    },
};

async function getJson(url, fallback) {
    const response = await apiFetch(url);
    const data = await readApiJson(response, fallback);
    if (!response.ok) throw new Error(getApiErrorMessage(data, fallback, response.status));
    return data;
}

async function sendJson(url, method, body, fallback) {
    const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = await readApiJson(response, fallback);
    if (!response.ok) throw new Error(getApiErrorMessage(data, fallback, response.status));
    return data;
}

export default function MaterialCatalogPage({ screenId }) {
    const config = CONFIGS[screenId];
    const hasActiveCheckbox = config.fields.some((field) => field.key === 'isActive' && field.type === 'checkbox');
    const [rows, setRows] = useState([]);
    const [lookups, setLookups] = useState({ items: [], units: [], currencies: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [isFilterView, setIsFilterView] = useState(false);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(config?.initialForm || {});
    const [filters, setFilters] = useState({ search: '', status: '' });
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const formRef = useRef(null);
    const canCreate = hasPermission('items.create');
    const canUpdate = hasPermission('items.update');
    const columnKeys = config?.columns.map((column) => column.key) || [];
    const layout = useColumnLayout(`material-catalog-${screenId}`, columnKeys);
    const grouping = useTableGrouping(`material-catalog-${screenId}`, columnKeys);
    const [columnWidths, setColumnWidths] = useTablePreferences(`material-catalog-${screenId}`, config?.widths || {});
    const columns = useMemo(() => config?.columns || [], [config]);
    const selected = rows.find((row) => row.id === selectedId);

    const load = useCallback(async () => {
        if (!config) return;
        setLoading(true);
        setError('');
        try {
            const [records, itemLookups, unitLookups, currencyLookups] = await Promise.all([
                getJson(config.endpoint, `${config.title} yüklenemedi.`),
                config.needsPriceLookups ? getJson(`${API_ROOT}/items`, 'Malzeme listesi yüklenemedi.') : Promise.resolve([]),
                config.needsPriceLookups ? getJson(`${API_ROOT}/material-units`, 'Birim listesi yüklenemedi.') : Promise.resolve([]),
                config.needsPriceLookups ? getJson(`${API_ROOT}/finance-definitions`, 'Para birimi listesi yüklenemedi.') : Promise.resolve([]),
            ]);
            setRows(config.filterKind ? records.filter((row) => row.kind === config.filterKind) : records);
            setLookups({
                items: itemLookups,
                units: unitLookups,
                currencies: currencyLookups.filter((row) => row.kind === 'currency'),
            });
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setLoading(false);
        }
    }, [config]);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const openNew = () => {
        if (!canCreate) return;
        setError('');
        setEditingId(null);
        const firstItem = lookups.items.find((item) => item.isActive);
        const firstUnit = lookups.units.find((unit) => unit.isActive);
        const firstCurrency = lookups.currencies.find((currency) => currency.isActive);
        setForm({
            ...config.initialForm,
            itemId: firstItem ? String(firstItem.id) : '',
            materialUnitId: firstUnit ? String(firstUnit.id) : '',
            currencyCode: firstCurrency?.code || '',
        });
        setIsEditorOpen(true);
    };

    const openEdit = (row) => {
        if (!row || !canUpdate) return;
        setError('');
        setEditingId(row.id);
        setForm(screenId === 'material-unit-prices'
            ? {
                itemId: String(row.itemId),
                materialUnitId: String(row.materialUnitId),
                currencyCode: row.currencyCode,
                unitPrice: String(row.unitPrice),
                isActive: row.isActive,
            }
            : { ...row, decimalPlaces: row.decimalPlaces ?? 2 });
        setIsEditorOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        const isEdit = editingId !== null;
        if (isEdit ? !canUpdate : !canCreate) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        const body = screenId === 'material-unit-prices'
            ? {
                itemId: Number(form.itemId),
                materialUnitId: Number(form.materialUnitId),
                currencyCode: form.currencyCode,
                unitPrice: Number(form.unitPrice),
                isActive: Boolean(form.isActive),
            }
            : screenId === 'currency-units'
                ? {
                    kind: 'currency',
                    code: form.code.trim().toUpperCase(),
                    name: form.name.trim(),
                    currencyCode: null,
                    warehouseId: null,
                    inventoryDirection: null,
                    isActive: Boolean(form.isActive),
                    isDefault: false,
                }
                : screenId === 'material-units'
                    ? {
                        code: form.code.trim(),
                        name: form.name.trim(),
                        symbol: null,
                        decimalPlaces: 2,
                        isActive: Boolean(form.isActive),
                    }
                    : screenId === 'material-categories'
                        ? {
                            code: form.code.trim(),
                            name: form.name.trim(),
                            isActive: Boolean(form.isActive),
                        }
                    : {
                        groupCode: form.groupCode.trim(),
                        code: form.code.trim(),
                        name: form.name.trim(),
                        isActive: Boolean(form.isActive),
                    };
        try {
            await sendJson(
                isEdit ? `${config.endpoint}/${editingId}` : config.endpoint,
                isEdit ? 'PUT' : 'POST',
                body,
                `${config.title} kaydedilemedi.`,
            );
            setIsEditorOpen(false);
            setSelectedId(null);
            await load();
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const filteredRows = useMemo(() => rows.filter((row) => {
        const matchesSearch = !filters.search.trim() || columns.some((column) =>
            String(column.value(row) ?? '').toLocaleLowerCase('tr-TR')
                === filters.search.trim().toLocaleLowerCase('tr-TR')
        );
        const matchesStatus = !filters.status ||
            (filters.status === 'active' ? row.isActive : !row.isActive);
        return matchesSearch && matchesStatus;
    }), [columns, filters, rows]);
    const sortedRows = useMemo(
        () => sortRows(filteredRows, sortConfig, (row, key) =>
            columns.find((column) => column.key === key)?.value(row)
        ),
        [columns, filteredRows, sortConfig],
    );
    const { pagedRows, safePage, totalPages, totalCount, safeSize } =
        paginateRows(sortedRows, page, pageSize);
    const visibleColumns = layout.visibleColumns
        .map((key) => columns.find((column) => column.key === key))
        .filter(Boolean);
    const groupKeys = hasPermission('items.report') ? grouping.groupKeys : [];
    const tableRows = groupKeys.length ? sortedRows : pagedRows;
    const setFilter = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        setPage(1);
    };
    const clearFilters = () => {
        setFilters({ search: '', status: '' });
        setPage(1);
    };
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 120;
        const move = (moveEvent) => setColumnWidths((current) => ({
            ...current,
            [key]: Math.max(70, startWidth + moveEvent.clientX - startX),
        }));
        const stop = () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', stop);
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', stop);
    };

    if (!config) return null;
    if (isFilterView) {
        return (
            <PageFilterView title={config.title} onApply={() => setIsFilterView(false)} onClear={clearFilters}>
                <label className="hys-page-filter-field">
                    Arama
                    <ExistingDataSelect
                        value={filters.search}
                        options={getExistingDataOptions(rows, (row) => columns
                            .filter((column) => !/date|time/i.test(column.key))
                            .map((column) => column.value(row))
                            .filter((value) => typeof value === 'string' || typeof value === 'boolean'))}
                        onChange={(value) => setFilter('search', value)}
                    />
                </label>
                <label className="hys-page-filter-field" title="status">
                    Aktif
                    <ExistingDataSelect
                        value={filters.status}
                        options={getExistingDataOptions(rows, (row) => row.isActive ? 'active' : 'inactive', (row) => row.isActive ? 'Aktif' : 'Pasif')}
                        onChange={(value) => setFilter('status', value)}
                    />
                </label>
            </PageFilterView>
        );
    }

    const priceLookupsReady = !config.needsPriceLookups ||
        (lookups.items.some((item) => item.isActive) &&
            lookups.units.some((unit) => unit.isActive) &&
            lookups.currencies.some((currency) => currency.isActive));

    return (
        <main style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16, borderBottom: '2px solid #e2e8f0', paddingBottom: 12 }}>
                <h1 style={{ margin: 0, fontSize: 22 }}>{config.title}</h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <DefinitionExcelTransfer screenId={screenId} />
                    <ColumnVisibilityMenu
                        columns={columns}
                        hiddenColumns={layout.hiddenColumns}
                        setHiddenColumns={layout.setHiddenColumns}
                        draggedColumn={layout.draggedColumn}
                        setDraggedColumn={layout.setDraggedColumn}
                    />
                    <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
                </div>
            </header>

            {error && <div role="alert" style={{ marginBottom: 14, padding: 12 }}>{error}</div>}
            {screenId === 'material-unit-prices' && !priceLookupsReady && !loading && (
                <div role="status" style={{ marginBottom: 14, padding: 12, borderRadius: 8, background: '#fef9c3', color: '#854d0e' }}>
                    Fiyat eklemek için önce aktif malzeme, birim ve para birimi tanımlayın.
                </div>
            )}

            <div className="hys-table-actions" role="toolbar" aria-label={`${config.title} işlemleri`}>
                <ActionButton action="add" onClick={openNew} disabled={!canCreate || !priceLookupsReady}>
                    Ekle
                </ActionButton>
                <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected || !canUpdate}>
                    Düzenle
                </ActionButton>
                <ListToolbarCount>Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{rows.length}</strong></ListToolbarCount>
            </div>

            <ColumnGroupingBar
                permissionModule="items"
                columns={columns}
                groupKeys={grouping.groupKeys}
                setGroupKeys={grouping.setGroupKeys}
            />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: 8 }}>
                <table style={{ width: `${visibleColumns.reduce((sum, column) => sum + (columnWidths[column.key] ?? 120), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: 14 }}>
                    <colgroup>{visibleColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}</colgroup>
                    <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                            {visibleColumns.map((column) => (
                                <SortableTh
                                    key={column.key}
                                    label={column.label}
                                    sortKey={column.key}
                                    sortConfig={sortConfig}
                                    onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))}
                                    onResizeStart={(event) => resizeColumn(event, column.key)}
                                    onColumnDragStart={layout.setDraggedColumn}
                                    onColumnDrop={layout.moveColumn}
                                    style={{ width: `${columnWidths[column.key] ?? 120}px` }}
                                />
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? <tr><td colSpan={Math.max(1, visibleColumns.length)} style={{ padding: 24 }}>Yükleniyor...</td></tr>
                            : tableRows.length === 0 ? <tr><td colSpan={Math.max(1, visibleColumns.length)} style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>{rows.length ? 'Arama kriterine uygun kayıt bulunamadı.' : 'Henüz tanım kaydı yok.'}</td></tr>
                                : <GroupedTableRows
                                    rows={tableRows}
                                    groupKeys={groupKeys}
                                    columns={columns}
                                    getGroupValue={(row, key) => columns.find((column) => column.key === key)?.value(row)}
                                    colSpan={visibleColumns.length}
                                    renderRow={(row) => (
                                        <tr
                                            key={row.id}
                                            onClick={() => setSelectedId(selectedId === row.id ? null : row.id)}
                                            onDoubleClick={() => openEdit(row)}
                                            style={{ cursor: 'pointer', background: selectedId === row.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0' }}
                                        >
                                            {visibleColumns.map((column) => (
                                                <td key={column.key} style={{ padding: '10px 12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {column.key === 'isActive'
                                                        ? <span style={{ color: row.isActive ? '#166534' : '#991b1b', background: row.isActive ? '#dcfce7' : '#fee2e2', borderRadius: 999, padding: '3px 9px' }}>{column.value(row)}</span>
                                                        : column.value(row)}
                                                </td>
                                            ))}
                                        </tr>
                                    )}
                                />}
                    </tbody>
                </table>
            </div>
            {!groupKeys.length && !loading && (
                <PaginationBar page={safePage} totalPages={totalPages} totalCount={totalCount} pageSize={safeSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
            )}

            {isEditorOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form ref={formRef} onSubmit={save} style={{ width: 'min(560px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: 24, borderRadius: 12, background: '#fff', color: '#1e293b', boxShadow: '0 12px 32px rgba(0,0,0,.2)' }}>
                        <h2 style={{ margin: '0 0 18px', paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>{editingId === null ? `Yeni ${config.title}` : `${config.title} düzenle`}</h2>
                        {hasActiveCheckbox ? (
                            <ActiveCancelActions
                                submitAction={<ActionButton action="save" variant="secondary" type="submit">Kaydet</ActionButton>}
                                checked={Boolean(form.isActive)}
                                onChange={(isActive) => setForm((current) => ({ ...current, isActive }))}
                                onCancel={() => setIsEditorOpen(false)}
                                cancelLabel="Vazgeç"
                            />
                        ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '14px 0' }}>
                                <ActionButton action="save" variant="secondary" type="submit">Kaydet</ActionButton>
                                <ActionButton action="cancel" variant="secondary" onClick={() => setIsEditorOpen(false)}>Vazgeç</ActionButton>
                            </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 14 }}>
                            <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                                ID
                                <input readOnly value={editingId ?? 'Kaydedince atanır'} style={{ ...INPUT_STYLE, background: '#f1f5f9', color: '#64748b' }} />
                            </label>
                            {config.fields.filter((field) => field.type !== 'checkbox').map((field) => {
                                const options = field.type === 'item'
                                    ? lookups.items.filter((item) => item.isActive || String(item.id) === form.itemId).map((item) => ({ value: item.id, label: `${item.code} - ${item.name}${item.isActive ? '' : ' (Pasif)'}` }))
                                    : field.type === 'unit'
                                        ? lookups.units.filter((unit) => unit.isActive || String(unit.id) === form.materialUnitId).map((unit) => ({ value: unit.id, label: `${unit.code} - ${unit.name}${unit.isActive ? '' : ' (Pasif)'}` }))
                                        : field.type === 'currency'
                                            ? lookups.currencies.filter((currency) => currency.isActive || currency.code === form.currencyCode).map((currency) => ({ value: currency.code, label: `${currency.code} - ${currency.name}${currency.isActive ? '' : ' (Pasif)'}` }))
                                            : null;
                                return (
                                    <label key={field.key} style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                                        {field.label}{field.required ? ' *' : ''}
                                        {options ? (
                                            <select
                                                required={field.required}
                                                value={form[field.key] ?? ''}
                                                onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                                                style={INPUT_STYLE}
                                            >
                                                <option value="">Seçin</option>
                                                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                            </select>
                                        ) : (
                                            <input
                                                required={field.required}
                                                type={field.type || 'text'}
                                                min={field.min}
                                                max={field.max}
                                                maxLength={field.maxLength}
                                                step={field.step}
                                                value={form[field.key] ?? ''}
                                                onChange={(event) => setForm((current) => ({
                                                    ...current,
                                                    [field.key]: field.uppercase ? event.target.value.toUpperCase() : event.target.value,
                                                }))}
                                                style={INPUT_STYLE}
                                            />
                                        )}
                                    </label>
                                );
                            })}
                        </div>
                        {config.fields.filter((field) => field.type === 'checkbox' && field.key !== 'isActive').map((field) => (
                            <label key={field.key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, fontSize: 14 }}>
                                <input
                                    type="checkbox"
                                    checked={Boolean(form[field.key])}
                                    onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.checked }))}
                                />
                                {field.label}
                            </label>
                        ))}
                        {error && <div role="alert" style={{ marginTop: 12, padding: 10 }}>{error}</div>}
                    </form>
                </div>
            )}
        </main>
    );
}
