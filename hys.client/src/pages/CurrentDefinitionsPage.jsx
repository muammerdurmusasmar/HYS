import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, localizeApiMessage } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import GroupedTableRows from '../components/GroupedTableRows';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import useColumnLayout from '../hooks/useColumnLayout';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';

const API_URL = 'https://localhost:7027/api/current-definitions';
const kinds = [
    { key: 'type', label: 'Cari Tipi' },
    { key: 'category', label: 'Cari Kategori' },
    { key: 'payment-method', label: 'Ödeme Şekli' },
    { key: 'payment-term', label: 'Ödeme Vadeleri' },
    { key: 'activity', label: 'Faaliyet Listesi' },
    { key: 'city', label: 'Şehir Listesi' },
    { key: 'district', label: 'İlçe Listesi' },
];
const columns = [
    { key: 'id', label: 'ID', value: (row) => row.id },
    { key: 'code', label: 'Kod', value: (row) => row.code },
    { key: 'name', label: 'Tanım', value: (row) => row.name },
    { key: 'isDefault', label: 'Varsayılan', value: (row) => row.isDefault ? 'Evet' : 'Hayır' },
    { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const COLUMN_KEYS = columns.map((column) => column.key);
const DEFAULT_WIDTHS = { id: 90, code: 150, name: 240, isDefault: 130, isActive: 150 };
const inputStyle = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '5px', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b', font: 'inherit' };

async function errorMessage(response, fallback) {
    const body = await response.text();
    if (!body) return fallback;
    try {
        const parsed = JSON.parse(body);
        const raw = typeof parsed === 'string' ? parsed : parsed.message || parsed.detail || parsed.title || body;
        return localizeApiMessage(raw, fallback);
    } catch {
        return localizeApiMessage(body, fallback);
    }
}

function CurrentDefinitionsPage({ kind: fixedKind }) {
    const [definitions, setDefinitions] = useState([]);
    const [activeKind, setActiveKind] = useState(fixedKind || 'type');
    const [filter, setFilter] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState({ code: '', name: '', isActive: true, isDefault: false });
    const [modalOpen, setModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [sortConfig, setSortConfig] = useState({ key: 'code', direction: 'asc' });
    const [columnWidths, setColumnWidths] = useTablePreferences('current-definitions', DEFAULT_WIDTHS);
    const columnLayout = useColumnLayout('current-definitions', COLUMN_KEYS);
    const grouping = useTableGrouping('current-definitions', COLUMN_KEYS);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari tanımları yüklenemedi.'));
            setDefinitions(await response.json());
        } catch (loadError) {
            setError(loadError.message || 'Cari tanımları yüklenemedi.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const filteredRows = useMemo(() => {
        const needle = filter.trim().toLocaleLowerCase('tr-TR');
        return definitions.filter((definition) => definition.kind === activeKind && (!needle || [
            definition.code, definition.name, definition.isActive ? 'aktif' : 'pasif',
        ].some((value) => String(value).toLocaleLowerCase('tr-TR') === needle)));
    }, [activeKind, definitions, filter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        const column = columns.find((item) => item.key === key);
        return column ? column.value(row) : row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selected = filteredRows.find((definition) => definition.id === selectedId);
    const activeKindLabel = kinds.find((kind) => kind.key === activeKind)?.label || 'Cari Tanımı';
    const pageTitle = fixedKind ? `${activeKindLabel} Tanımları` : 'Cari Tanımları';
    const orderedColumns = columnLayout.columnOrder
        .map((key) => columns.find((column) => column.key === key))
        .filter(Boolean);
    const visibleColumns = orderedColumns.filter((column) => !columnLayout.hiddenColumns.includes(column.key));
    const totalColumnWidth = visibleColumns.reduce((total, column) => total + (columnWidths[column.key] ?? 120), 0);
    const grouped = hasPermission('currents.report') && grouping.groupKeys.length > 0;
    const tableRows = grouped ? sortedRows : pagination.pagedRows;

    const resizeColumn = (event, key) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 120;
        const handleMove = (moveEvent) => setColumnWidths((current) => ({
            ...current,
            [key]: Math.max(70, startWidth + moveEvent.clientX - startX),
        }));
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };

    const chooseKind = (kind) => {
        setActiveKind(kind);
        setPage(1);
        setSelectedId(null);
        setModalOpen(false);
        setError('');
    };

    const openNew = () => {
        if (!hasPermission('currents.create')) return;
        setEditingId(null);
        setForm({ code: '', name: '', isActive: true, isDefault: false });
        setError('');
        setModalOpen(true);
    };

    const openEdit = (definition) => {
        if (!definition || !hasPermission('currents.update')) return;
        setEditingId(definition.id);
        setForm({ code: definition.code, name: definition.name, isActive: definition.isActive, isDefault: definition.isDefault || false });
        setError('');
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (editingId ? !hasPermission('currents.update') : !hasPermission('currents.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, kind: activeKind }),
            });
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari tanımı kaydedilemedi.'));
            const saved = await response.json();
            setDefinitions((current) => editingId
                ? current.map((item) => item.id === saved.id ? saved : item)
                : [...current, saved]);
            setSelectedId(saved.id);
            if (!editingId) await load();
            setModalOpen(false);
        } catch (saveError) {
            setError(saveError.message || 'Cari tanımı kaydedilemedi.');
        }
    };

    if (isFilterView) {
        return (
            <PageFilterView
                title={pageTitle}
                onApply={() => setIsFilterView(false)}
                onClear={() => { setFilter(''); setPage(1); }}
            >
                {!fixedKind && (
                    <label className="hys-page-filter-field">
                        Tanım türü
                        <select value={activeKind} onChange={(event) => chooseKind(event.target.value)}>
                            {kinds.map((kind) => <option key={kind.key} value={kind.key}>{kind.label}</option>)}
                        </select>
                    </label>
                )}
                <label className="hys-page-filter-field">
                    Kod, tanım veya durum
                    <ExistingDataSelect
                        value={filter}
                        options={getExistingDataOptions(
                            definitions.filter((definition) => definition.kind === activeKind),
                            (definition) => [definition.code, definition.name, definition.isActive ? 'aktif' : 'pasif'],
                        )}
                        onChange={(value) => { setFilter(value); setPage(1); }}
                    />
                </label>
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {pageTitle}
                    {!fixedKind && <DefinitionExcelTransfer screenId="current-definitions" />}
                </h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
                <ColumnVisibilityMenu
                    columns={columns}
                    hiddenColumns={columnLayout.hiddenColumns}
                    setHiddenColumns={columnLayout.setHiddenColumns}
                    draggedColumn={columnLayout.draggedColumn}
                    setDraggedColumn={columnLayout.setDraggedColumn}
                />
            </div>
            {!fixedKind && (
                <div role="tablist" aria-label="Cari tanım türleri" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                    {kinds.map((kind) => (
                        <button key={kind.key} type="button" role="tab" aria-selected={activeKind === kind.key} onClick={() => chooseKind(kind.key)} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: activeKind === kind.key ? '#dbeafe' : '#fff', color: activeKind === kind.key ? '#1e40af' : '#334155', fontWeight: 600, cursor: 'pointer' }}>
                            {kind.label}
                        </button>
                    ))}
                </div>
            )}
            {error && <div role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{error}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label="Cari tanımları tablosu işlemleri">
                <ActionButton action="add" onClick={openNew} disabled={!hasPermission('currents.create')}>Yeni Tanım</ActionButton>
                <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected || !hasPermission('currents.update')}>Düzenle</ActionButton>
                <ListToolbarCount>Kayıt: <strong>{pagination.totalCount}</strong></ListToolbarCount>
            </div>
            <ColumnGroupingBar columns={columns} groupKeys={grouping.groupKeys} setGroupKeys={grouping.setGroupKeys} permissionModule="currents" />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: `${totalColumnWidth}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <colgroup>{visibleColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}</colgroup>
                    <thead><tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                        {visibleColumns.map((column) => <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig} onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))} onResizeStart={(event) => resizeColumn(event, column.key)} onColumnDragStart={columnLayout.setDraggedColumn} onColumnDrop={columnLayout.moveColumn} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={visibleColumns.length} style={{ padding: '24px', color: '#64748b' }}>Tanımlar yükleniyor...</td></tr>
                            : tableRows.length === 0 ? <tr><td colSpan={visibleColumns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Bu tanım türünde kayıt yok.</td></tr>
                                : <GroupedTableRows
                                    rows={tableRows}
                                    groupKeys={grouped ? grouping.groupKeys : []}
                                    columns={columns}
                                    getGroupValue={(row, key) => columns.find((column) => column.key === key)?.value(row)}
                                    colSpan={visibleColumns.length}
                                    renderRow={(definition) => (
                                        <tr key={definition.id} onClick={() => setSelectedId(definition.id)} onDoubleClick={() => openEdit(definition)} style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === definition.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}>
                                            {visibleColumns.map((column) => <td key={column.key} style={{ padding: '10px' }}>{column.key === 'isActive'
                                                ? <span style={{ padding: '2px 8px', borderRadius: '999px', background: definition.isActive ? '#dcfce7' : '#fee2e2', color: definition.isActive ? '#166534' : '#991b1b', fontSize: '12px' }}>{column.value(definition)}</span>
                                                : column.value(definition)}</td>)}
                                        </tr>
                                    )}
                                />}
                    </tbody>
                </table>
            </div>
            {!grouped && <PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />}
            {modalOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(480px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>{editingId ? `${activeKindLabel} Tanımını Düzenle` : `Yeni ${activeKindLabel}`}</h2>
                        <ActiveCancelActions
                            submitAction={<button type="submit" style={{ padding: '8px 16px', border: 0, borderRadius: '6px', background: '#2563eb', color: '#fff', fontWeight: 600 }}>Kaydet</button>}
                            checked={!!form.isActive}
                            onChange={(isActive) => setForm((current) => ({ ...current, isActive, isDefault: isActive ? current.isDefault : false }))}
                            onCancel={() => setModalOpen(false)}
                        >
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><input type="checkbox" checked={!!form.isActive && !!form.isDefault} disabled={!form.isActive} onChange={(event) => setForm((current) => ({ ...current, isDefault: event.target.checked }))} /> Varsayılan</label>
                        </ActiveCancelActions>
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Kod *
                            <input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={inputStyle} />
                        </label>
                        <label style={{ display: 'block', marginTop: '12px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>Tanım *
                            <input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={inputStyle} />
                        </label>
                        {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c' }}>{error}</div>}
                    </form>
                </div>
            )}
        </div>
    );
}

export default CurrentDefinitionsPage;
