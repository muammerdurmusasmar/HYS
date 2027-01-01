import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, localizeApiMessage } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import GroupedTableRows from '../components/GroupedTableRows';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { getExistingDataOptions } from '../components/existingDataOptions';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const SUBGROUPS_URL = 'https://localhost:7027/api/material-subgroups';
const GROUPS_URL = 'https://localhost:7027/api/material-groups';
const COLUMN_KEYS = ['id', 'code', 'name', 'materialGroup', 'isActive'];
const COLUMNS = [
    { key: 'id', label: 'ID', filterKey: 'id', value: (row) => row.id },
    { key: 'code', label: 'Kodu', filterKey: 'code', value: (row) => row.code },
    { key: 'name', label: 'Tanımı', filterKey: 'name', value: (row) => row.name },
    { key: 'materialGroup', label: 'Grup', filterKey: 'group', value: (row) => `${row.groupCode} - ${row.groupName}` },
    { key: 'isActive', label: 'Aktif', filterKey: 'status', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const EMPTY_FORM = { code: '', name: '', isActive: true, materialGroupId: '' };
const INPUT_STYLE = {
    width: '100%',
    padding: '9px 10px',
    boxSizing: 'border-box',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    background: '#fff',
    color: '#1e293b',
};

function getCombo(event) {
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return '';
    const parts = [];
    if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    parts.push(event.key.length === 1 ? event.key.toUpperCase() : event.key);
    return parts.join('+').toLowerCase();
}

async function getErrorMessage(response, fallback) {
    const body = await response.text();
    if (!body) return fallback;
    try {
        const parsed = JSON.parse(body);
        const message = typeof parsed === 'string'
            ? parsed
            : parsed.message || parsed.detail || parsed.title || body;
        return localizeApiMessage(message, fallback);
    } catch {
        return localizeApiMessage(body, fallback);
    }
}

async function getJson(url, fallback) {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(await getErrorMessage(response, fallback));
    return response.json();
}

export default function MaterialSubgroupsPage({ shortcutMap = {}, isShortcutModalOpen = false }) {
    const [rows, setRows] = useState([]);
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [filters, setFilters] = useState({ id: '', code: '', name: '', group: '', status: '' });
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [isFilterView, setIsFilterView] = useState(false);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [columnWidths, setColumnWidths] = useTablePreferences('material-subgroups', {
        id: 80, code: 150, name: 280, materialGroup: 240, isActive: 120,
    });
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('hys-hidden-columns-material-subgroups'));
            return Array.isArray(saved) ? saved.filter((key) => COLUMN_KEYS.includes(key)) : [];
        } catch {
            return [];
        }
    });
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('hys-column-order-material-subgroups'));
            return Array.isArray(saved)
                ? [...saved.filter((key) => COLUMN_KEYS.includes(key)), ...COLUMN_KEYS.filter((key) => !saved.includes(key))]
                : COLUMN_KEYS;
        } catch {
            return COLUMN_KEYS;
        }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const grouping = useTableGrouping('material-subgroups', COLUMN_KEYS);
    const formRef = useRef(null);
    const selected = rows.find((row) => row.id === selectedId);
    const activeGroups = groups.filter((group) => group.isActive);
    const groupKeys = hasPermission('items.report') ? grouping.groupKeys : [];

    useEffect(() => {
        localStorage.setItem('hys-hidden-columns-material-subgroups', JSON.stringify(hiddenColumns));
    }, [hiddenColumns]);
    useEffect(() => {
        localStorage.setItem('hys-column-order-material-subgroups', JSON.stringify(columnOrder));
    }, [columnOrder]);

    useEffect(() => {
        let cancelled = false;
        const loadInitialData = async () => {
            try {
                const [subgroups, availableGroups] = await Promise.all([
                    getJson(SUBGROUPS_URL, 'Alt gruplar yüklenemedi.'),
                    getJson(GROUPS_URL, 'Grup listesi yüklenemedi.'),
                ]);
                if (!cancelled) {
                    setRows(subgroups);
                    setGroups(availableGroups);
                }
            } catch (loadError) {
                if (!cancelled) setError(loadError.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadInitialData();
        return () => { cancelled = true; };
    }, []);

    const reloadSubgroups = async () => setRows(await getJson(SUBGROUPS_URL, 'Alt gruplar yenilenemedi.'));

    const openAdd = useCallback(() => {
        if (!hasPermission('items.create')) return;
        setError('');
        setEditingId(null);
        const firstActiveGroup = groups.find((group) => group.isActive);
        setForm({ ...EMPTY_FORM, materialGroupId: firstActiveGroup ? String(firstActiveGroup.id) : '' });
        setIsEditorOpen(true);
    }, [groups]);

    const openEdit = (row) => {
        if (!row || !hasPermission('items.update')) return;
        setError('');
        setEditingId(row.id);
        setForm({
            code: row.code,
            name: row.name,
            isActive: row.isActive,
            materialGroupId: String(row.materialGroupId),
        });
        setIsEditorOpen(true);
    };

    useEffect(() => {
        const onKeyDown = (event) => {
            if (isShortcutModalOpen) return;
            const pressed = getCombo(event);
            if (!pressed) return;
            if (pressed === String(shortcutMap.CLOSE_MODAL || 'Escape').toLowerCase()) {
                if (isEditorOpen) {
                    event.preventDefault();
                    setIsEditorOpen(false);
                }
                return;
            }
            if (isEditorOpen && pressed === String(shortcutMap.SAVE_RECORD || 'Ctrl+S').toLowerCase()) {
                event.preventDefault();
                formRef.current?.requestSubmit();
                return;
            }
            if (!isEditorOpen && pressed === String(shortcutMap.NEW_RECORD || 'Ctrl+A').toLowerCase()) {
                const tag = event.target?.tagName?.toUpperCase();
                if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
                    event.preventDefault();
                    openAdd();
                }
            } else if (!isEditorOpen && pressed === String(shortcutMap.EDIT_RECORD || 'Ctrl+D').toLowerCase()) {
                event.preventDefault();
                if (selected) openEdit(selected);
                else setError('Düzenlemek için önce tablodan bir alt grup seçin.');
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isEditorOpen, isShortcutModalOpen, selected, shortcutMap, openAdd]);

    const filteredRows = rows.filter((row) => {
        const values = {
            id: row.id,
            code: row.code,
            name: row.name,
            group: `${row.groupCode} - ${row.groupName}`,
            status: row.isActive ? 'Aktif' : 'Pasif',
        };
        return Object.entries(filters).every(([key, value]) =>
            String(values[key] ?? '').toLocaleLowerCase('tr-TR')
                === value.trim().toLocaleLowerCase('tr-TR')
        );
    });
    const sortedRows = sortRows(filteredRows, sortConfig, (row, key) =>
        key === 'isActive' ? row.isActive ? 'Aktif' : 'Pasif'
            : key === 'materialGroup' ? `${row.groupCode} ${row.groupName}` : row[key]
    );
    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedRows, page, pageSize);
    const visibleKeys = columnOrder.filter((key) => !hiddenColumns.includes(key));
    const visibleColumns = COLUMNS.filter((column) => visibleKeys.includes(column.key));
    const tableRows = groupKeys.length ? sortedRows : pagedRows;
    const totalWidth = visibleKeys.reduce((sum, key) => sum + (columnWidths[key] || 100), 0);

    const clearFilters = () => {
        setFilters({ id: '', code: '', name: '', group: '', status: '' });
        setPage(1);
    };
    const setFilter = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        setPage(1);
    };
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = columnWidths[key] || 100;
        const move = (moveEvent) => setColumnWidths((current) => ({
            ...current, [key]: Math.max(70, startWidth + moveEvent.clientX - startX),
        }));
        const stop = () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', stop);
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', stop);
    };
    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) {
            setDraggedColumn(null);
            return;
        }
        setColumnOrder((current) => {
            const next = current.filter((key) => key !== sourceKey);
            const index = next.indexOf(targetKey);
            if (index < 0) return current;
            next.splice(index + (insertBefore ? 0 : 1), 0, sourceKey);
            return next;
        });
        setHiddenColumns((current) => current.filter((key) => key !== sourceKey));
        setDraggedColumn(null);
    };

    const save = async (event) => {
        event.preventDefault();
        setError('');
        const isEdit = editingId !== null;
        if (isEdit ? !hasPermission('items.update') : !hasPermission('items.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        try {
            const response = await apiFetch(isEdit ? `${SUBGROUPS_URL}/${editingId}` : SUBGROUPS_URL, {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: form.code.trim(),
                    name: form.name.trim(),
                    isActive: form.isActive,
                    materialGroupId: Number(form.materialGroupId),
                }),
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Alt grup kaydedilemedi.'));
            setIsEditorOpen(false);
            await reloadSubgroups();
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    if (isFilterView) {
        return (
            <PageFilterView title="Alt Grup Listesi" onApply={() => setIsFilterView(false)} onClear={clearFilters}>
                {COLUMNS.map((column) => (
                    <label className="hys-page-filter-field" key={column.key}>
                        {column.label}
                        {column.key === 'id'
                            ? <input type="number" value={filters.id} onChange={(event) => setFilter('id', event.target.value)} />
                            : <ExistingDataSelect
                                value={filters[column.filterKey]}
                                options={getExistingDataOptions(rows, column.value)}
                                onChange={(value) => setFilter(column.filterKey, value)}
                            />}
                    </label>
                ))}
            </PageFilterView>
        );
    }

    return (
        <main style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16, borderBottom: '2px solid #e2e8f0', paddingBottom: 12 }}>
                <h1 style={{ margin: 0, fontSize: 22 }}>Alt Grup Listesi</h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <DefinitionExcelTransfer screenId="material-subgroups" />
                    <ColumnVisibilityMenu columns={COLUMNS.map(({ key, label }) => ({ key, label }))} hiddenColumns={hiddenColumns} setHiddenColumns={setHiddenColumns} draggedColumn={draggedColumn} setDraggedColumn={setDraggedColumn} />
                    <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
                </div>
            </header>
            {error && <div role="alert" style={{ marginBottom: 14, padding: 12, color: '#991b1b', background: '#fee2e2', borderRadius: 8 }}>{error}</div>}
            {!loading && activeGroups.length === 0 && <div role="status" style={{ marginBottom: 14, padding: 12, color: '#854d0e', background: '#fef9c3', borderRadius: 8 }}>Önce Grup Listesi ekranında en az bir aktif grup tanımlayın.</div>}
            {loading ? <p>Alt gruplar yükleniyor...</p> : <>
                <div className="hys-table-actions" role="toolbar" aria-label="Alt gruplar tablosu işlemleri">
                    <ActionButton action="add" onClick={openAdd} disabled={!hasPermission('items.create') || activeGroups.length === 0}>Ekle ({shortcutMap.NEW_RECORD || 'Ctrl+A'})</ActionButton>
                    <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected || !hasPermission('items.update')}>Düzenle ({shortcutMap.EDIT_RECORD || 'Ctrl+D'})</ActionButton>
                    <ListToolbarCount>Filtrelenen: {totalCount} / Toplam: {rows.length}</ListToolbarCount>
                </div>
                <ColumnGroupingBar permissionModule="items" columns={COLUMNS.map(({ key, label }) => ({ key, label }))} groupKeys={grouping.groupKeys} setGroupKeys={grouping.setGroupKeys} />
                <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: 8 }}>
                    <table style={{ width: `${totalWidth}px`, minWidth: `${totalWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: 14 }}>
                        <colgroup>{visibleKeys.map((key) => <col key={key} style={{ width: `${columnWidths[key] || 100}px` }} />)}</colgroup>
                        <thead><tr style={{ background: '#f1f5f9' }}>
                            {visibleColumns.map((column) => <SortableTh
                                key={column.key}
                                label={column.label}
                                sortKey={column.key}
                                sortConfig={sortConfig}
                                onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))}
                                onResizeStart={(event) => resizeColumn(event, column.key)}
                                onColumnDragStart={setDraggedColumn}
                                onColumnDrop={moveColumn}
                                style={{ width: `${columnWidths[column.key] || 100}px` }}
                            />)}
                        </tr></thead>
                        <tbody>{tableRows.length === 0
                            ? <tr><td colSpan={Math.max(1, visibleColumns.length)} style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>{rows.length ? 'Arama kriterine uygun kayıt bulunamadı.' : 'Henüz alt grup kaydı yok.'}</td></tr>
                            : <GroupedTableRows
                                rows={tableRows}
                                groupKeys={groupKeys}
                                columns={COLUMNS}
                                getGroupValue={(row, key) => key === 'isActive' ? row.isActive ? 'Aktif' : 'Pasif'
                                    : key === 'materialGroup' ? `${row.groupCode} - ${row.groupName}` : row[key]}
                                colSpan={visibleColumns.length}
                                renderRow={(row) => <tr
                                    key={row.id}
                                    onClick={() => setSelectedId(selectedId === row.id ? null : row.id)}
                                    onDoubleClick={() => openEdit(row)}
                                    style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === row.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}
                                >
                                    {visibleColumns.map((column) => <td key={column.key} style={{ padding: '10px 12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {column.key === 'isActive'
                                            ? <span style={{ color: row.isActive ? '#166534' : '#991b1b', background: row.isActive ? '#dcfce7' : '#fee2e2', borderRadius: 999, padding: '3px 9px' }}>{column.value(row)}</span>
                                            : column.value(row)}
                                    </td>)}
                                </tr>}
                            />}
                        </tbody>
                    </table>
                </div>
                {!groupKeys.length && <PaginationBar page={safePage} totalPages={totalPages} totalCount={totalCount} pageSize={safeSize} onPageChange={setPage} onPageSizeChange={setPageSize} />}
            </>}
            {isEditorOpen && <div className="hys-full-page-editor">
                <section style={{ width: 'min(560px, 92vw)', maxHeight: '92vh', overflowY: 'auto', padding: 24, borderRadius: 12, background: '#fff', color: '#1e293b', boxShadow: '0 12px 32px rgba(0,0,0,.2)' }}>
                    <h2 style={{ margin: '0 0 18px', paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>{editingId === null ? 'Yeni Alt Grup' : `Alt Grubu Düzenle (ID: ${editingId})`}</h2>
                    <form ref={formRef} onSubmit={save} style={{ display: 'grid', gap: 14 }}>
                        <ActiveCancelActions
                            submitAction={<ActionButton action="save" type="submit">Kaydet ({shortcutMap.SAVE_RECORD || 'Ctrl+S'})</ActionButton>}
                            checked={form.isActive}
                            onChange={(isActive) => setForm((current) => ({ ...current, isActive }))}
                            onCancel={() => setIsEditorOpen(false)}
                            cancelLabel="İptal (Esc)"
                        />
                        {editingId !== null && <label style={{ display: 'grid', gap: 5 }}>ID<input value={editingId} readOnly style={{ ...INPUT_STYLE, background: '#f1f5f9' }} /></label>}
                        <label style={{ display: 'grid', gap: 5 }}>Grup *
                            <select required value={form.materialGroupId} onChange={(event) => setForm((current) => ({ ...current, materialGroupId: event.target.value }))} style={INPUT_STYLE}>
                                <option value="">Grup seçin</option>
                                {activeGroups.map((group) => <option key={group.id} value={group.id}>{group.code} - {group.name} ({group.scopeCode} - {group.scopeName})</option>)}
                            </select>
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>Kodu *<input autoFocus required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={INPUT_STYLE} /></label>
                        <label style={{ display: 'grid', gap: 5 }}>Tanımı *<input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={INPUT_STYLE} /></label>
                        {error && <div role="alert" style={{ color: '#991b1b', background: '#fee2e2', borderRadius: 6, padding: 10 }}>{error}</div>}
                    </form>
                </section>
            </div>}
        </main>
    );
}
