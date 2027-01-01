import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import useColumnLayout from '../hooks/useColumnLayout';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/finance-definitions';
const COLUMNS = [
    { key: 'code', label: 'Kod', value: (row) => row.code },
    { key: 'name', label: 'Durum', value: (row) => row.name },
    { key: 'isDefault', label: 'Varsayılan', value: (row) => row.isDefault ? 'Evet' : 'Hayır' },
    { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const COLUMN_KEYS = COLUMNS.map((column) => column.key);
const DEFAULT_WIDTHS = { code: 150, name: 260, isDefault: 130, isActive: 100 };

const emptyForm = { code: '', name: '', isDefault: false, isActive: true };

export default function FinanceStatusDefinitionsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D' } }) {
    const [rows, setRows] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [columnWidths, setColumnWidths] = useTablePreferences('finance-status-definitions', DEFAULT_WIDTHS);
    const layout = useColumnLayout('finance-status-definitions', COLUMN_KEYS);
    const grouping = useTableGrouping('finance-status-definitions', COLUMN_KEYS);

    const canCreate = hasPermission('finance.create');
    const canUpdate = hasPermission('finance.update');
    const selected = rows.find((row) => row.id === selectedId) || null;

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const response = await apiFetch(API_URL);
            const data = await readApiJson(response, 'Finans durumları yüklenemedi.');
            if (!response.ok) throw new Error(getApiErrorMessage(data, 'Finans durumları yüklenemedi.', response.status));
            setRows(data.filter((row) => row.kind === 'status'));
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const visibleColumns = layout.visibleColumns
        .map((key) => COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const sortedRows = useMemo(() => sortRows(
        rows,
        sortConfig,
        (row, key) => COLUMNS.find((column) => column.key === key)?.value(row),
    ), [rows, sortConfig]);
    const totalWidth = visibleColumns.reduce((total, column) => total + (columnWidths[column.key] ?? 120), 0);

    const openNew = () => {
        if (!canCreate) return;
        setEditingId(null);
        setForm(emptyForm);
        setError('');
        setModalOpen(true);
    };
    const openEdit = (row) => {
        if (!row || !canUpdate) return;
        setEditingId(row.id);
        setForm({ code: row.code, name: row.name, isDefault: Boolean(row.isDefault), isActive: Boolean(row.isActive) });
        setError('');
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        setError('');
        try {
            const payload = {
                kind: 'status',
                code: form.code.trim(),
                name: form.name.trim(),
                isDefault: Boolean(form.isDefault),
                isActive: Boolean(form.isActive),
            };
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const result = await readApiJson(response, 'Finans durumu kaydedilemedi.');
            if (!response.ok) throw new Error(getApiErrorMessage(result, 'Finans durumu kaydedilemedi.', response.status));
            setModalOpen(false);
            await load();
            setSelectedId(result.id);
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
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

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '24px 32px', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', marginBottom: '16px' }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: '23px' }}>Finans Durumları</h1>
                    <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '13px' }}>Finans hareketlerinde kullanılacak durum tanımlarını yönetin.</p>
                </div>
                <DefinitionExcelTransfer screenId="finance-status-definitions" />
                <ColumnVisibilityMenu
                    columns={COLUMNS}
                    hiddenColumns={layout.hiddenColumns}
                    setHiddenColumns={layout.setHiddenColumns}
                    draggedColumn={layout.draggedColumn}
                    setDraggedColumn={layout.setDraggedColumn}
                />
            </header>

            {error && <div role="alert" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}

            <div className="hys-table-actions" role="toolbar" aria-label="Finans durumları işlemleri">
                {canCreate && <ActionButton action="add" onClick={openNew}>Yeni Tanım ({shortcutMap.NEW_RECORD})</ActionButton>}
                {canUpdate && <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>}
            </div>
            <ColumnGroupingBar columns={COLUMNS} groupKeys={grouping.groupKeys} setGroupKeys={grouping.setGroupKeys} permissionModule="finance" />

            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: `${totalWidth}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <colgroup>{visibleColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}</colgroup>
                    <thead><tr style={{ background: '#f1f5f9' }}>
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
                            />
                        ))}
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={visibleColumns.length} style={{ padding: '24px', color: '#64748b' }}>Durumlar yükleniyor...</td></tr>
                            : sortedRows.length === 0 ? <tr><td colSpan={visibleColumns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Durum tanımı bulunamadı.</td></tr>
                                : sortedRows.map((row) => (
                                    <tr
                                        key={row.id}
                                        onClick={() => setSelectedId(row.id)}
                                        onDoubleClick={() => openEdit(row)}
                                        style={{ cursor: 'pointer', background: selectedId === row.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0' }}
                                    >
                                        {visibleColumns.map((column) => (
                                            <td key={column.key} style={{ padding: '10px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {column.key === 'isDefault' && row.isDefault
                                                    ? <strong style={{ color: '#166534' }}>Evet · Varsayılan</strong>
                                                    : column.value(row)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(480px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>{editingId ? 'Finans Durumunu Düzenle' : 'Yeni Finans Durumu'}</h2>
                        <label style={{ display: 'grid', gap: '6px', fontSize: '13px', fontWeight: 600 }}>Kod *
                            <input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} />
                        </label>
                        <label style={{ display: 'grid', gap: '6px', marginTop: '12px', fontSize: '13px', fontWeight: 600 }}>Durum *
                            <input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px' }}>
                            <input type="checkbox" checked={form.isDefault} onChange={(event) => setForm((current) => ({ ...current, isDefault: event.target.checked }))} />
                            Varsayılan durum
                        </label>
                        <ActiveCancelActions
                            checked={form.isActive}
                            onChange={(isActive) => setForm((current) => ({
                                ...current,
                                isActive,
                                isDefault: isActive ? current.isDefault : false,
                            }))}
                            onCancel={() => setModalOpen(false)}
                            cancelLabel="Vazgeç"
                        />
                        {error && <div role="alert" style={{ marginTop: '12px', color: '#b91c1c' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <ActionButton action="save" variant="secondary" type="submit">Kaydet</ActionButton>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
