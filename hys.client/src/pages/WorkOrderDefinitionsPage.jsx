import { useEffect, useRef, useState } from 'react';
import { apiFetch, localizeApiMessage } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import GroupedTableRows from '../components/GroupedTableRows';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/work-order-definitions';
const COLUMN_KEYS = ['id', 'code', 'name', 'isDefault', 'isActive', 'isClosed'];

const columns = [
    { key: 'id', label: 'ID', filterKey: 'id', placeholder: 'Ara...', value: (row) => row.id },
    { key: 'code', label: 'Kod', filterKey: 'code', placeholder: 'İçerir...', value: (row) => row.code },
    { key: 'name', label: 'Tanım', filterKey: 'name', placeholder: 'İçerir...', value: (row) => row.name },
    { key: 'isDefault', label: 'Varsayılan', filterKey: 'default', placeholder: 'Evet / Hayır', value: (row) => row.isDefault ? 'Evet' : 'Hayır' },
    {
        key: 'isActive',
        label: 'Aktif',
        filterKey: 'status',
        placeholder: 'Aktif/Pasif',
        value: (row) => row.isActive ? 'Aktif' : 'Pasif',
    },
    {
        key: 'isClosed',
        label: 'İş Emri Kapanır',
        filterKey: 'closed',
        placeholder: 'Evet / Hayır',
        value: (row) => row.isClosed ? 'Evet' : 'Hayır',
    },
];

const emptyForm = { code: '', name: '', isActive: true, isDefault: false, isClosed: false };

const inputStyle = {
    width: '100%',
    padding: '8px',
    boxSizing: 'border-box',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#1e293b',
};

const eventToCombo = (event) => {
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return null;

    const parts = [];
    if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');

    let keyName = event.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();
    parts.push(keyName);
    return parts.join('+');
};

const normalizeCombo = (combo) => (combo || '').trim().toLowerCase();

async function getErrorMessage(response, fallback) {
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

function WorkOrderDefinitionsPage({ kind, title, shortcutMap, isShortcutModalOpen, definitionScreenId }) {
    const [definitions, setDefinitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [filters, setFilters] = useState({ id: '', code: '', name: '', status: '', closed: '' });
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences(`work-order-definitions-${kind}`, {
        id: 70,
        code: 140,
        name: 280,
        isActive: 150,
        isDefault: 130,
        isClosed: 160,
    });
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(`hys-hidden-columns-work-order-definitions-${kind}`));
            return Array.isArray(saved) ? saved.filter((key) => COLUMN_KEYS.includes(key)) : [];
        } catch {
            return [];
        }
    });
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(`hys-column-order-work-order-definitions-${kind}`));
            return Array.isArray(saved)
                ? [...saved.filter((key) => COLUMN_KEYS.includes(key)), ...COLUMN_KEYS.filter((key) => !saved.includes(key))]
                : COLUMN_KEYS;
        } catch {
            return COLUMN_KEYS;
        }
    });
    const [draggedColumn, setDraggedColumn] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [contextMenu, setContextMenu] = useState(null);
    const grouping = useTableGrouping(`work-order-definitions-${kind}`, COLUMN_KEYS);
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);
    const selectedDefinition = definitions.find((definition) => definition.id === selectedId);
    const activeGroupKeys = hasPermission('work-orders.report') ? grouping.groupKeys : [];
    const pageColumns = kind === 'status' ? columns : columns.filter((column) => column.key !== 'isClosed');

    useEffect(() => {
        localStorage.setItem(`hys-hidden-columns-work-order-definitions-${kind}`, JSON.stringify(hiddenColumns));
    }, [hiddenColumns, kind]);

    useEffect(() => {
        localStorage.setItem(`hys-column-order-work-order-definitions-${kind}`, JSON.stringify(columnOrder));
    }, [columnOrder, kind]);

    useEffect(() => {
        const closeMenu = () => setContextMenu(null);
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const loadDefinitions = async (retryAttempt = 0) => {
            if (retryTimerRef.current) {
                clearTimeout(retryTimerRef.current);
                retryTimerRef.current = null;
            }
            try {
                setLoading(true);
                setError('');
                const response = await apiFetch(`${API_URL}/${kind}`);
                if (!response.ok) throw new Error(await getErrorMessage(response, 'Tanımlar yüklenemedi.'));
                const result = await response.json();
                if (!cancelled) setDefinitions(result);
            } catch (loadError) {
                if (retryAttempt < 4) {
                    retryTimerRef.current = setTimeout(() => loadDefinitions(retryAttempt + 1), 1500);
                } else if (!cancelled) {
                    setError(`Tanımlar yüklenemedi: ${loadError.message}`);
                }
            } finally {
                if (!cancelled && !retryTimerRef.current) setLoading(false);
            }
        };

        loadDefinitions();
        return () => {
            cancelled = true;
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, [kind]);

    const openAddModal = () => {
        if (!hasPermission('work-orders.create')) return;
        setError('');
        setEditingId(null);
        setFormData(emptyForm);
        setIsModalOpen(true);
    };

    const openEditModal = (definition) => {
        if (!definition || !hasPermission('work-orders.update')) return;
        setError('');
        setEditingId(definition.id);
        setFormData({ code: definition.code, name: definition.name, isActive: definition.isActive, isDefault: definition.isDefault || false, isClosed: definition.isClosed || false });
        setIsModalOpen(true);
        setContextMenu(null);
    };

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (isShortcutModalOpen) return;
            const combo = eventToCombo(event);
            if (!combo) return;
            const pressed = normalizeCombo(combo);

            if (pressed === normalizeCombo(shortcutMap.CLOSE_MODAL)) {
                if (isModalOpen || contextMenu) {
                    event.preventDefault();
                    setIsModalOpen(false);
                    setContextMenu(null);
                }
                return;
            }
            if (pressed === normalizeCombo(shortcutMap.SAVE_RECORD) && isModalOpen) {
                event.preventDefault();
                formRef.current?.requestSubmit();
                return;
            }
            if (pressed === normalizeCombo(shortcutMap.NEW_RECORD) && !isModalOpen) {
                const tag = event.target?.tagName?.toUpperCase();
                if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                    event.preventDefault();
                    openAddModal();
                }
                return;
            }
            if (pressed === normalizeCombo(shortcutMap.EDIT_RECORD) && !isModalOpen) {
                event.preventDefault();
                if (selectedDefinition) openEditModal(selectedDefinition);
                else setError('Düzenlemek için önce tablodan bir tanım seçin.');
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [contextMenu, isModalOpen, isShortcutModalOpen, selectedDefinition, shortcutMap]);

    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 100;
        const handleMove = (moveEvent) => {
            setColumnWidths((previous) => ({
                ...previous,
                [key]: Math.max(70, startWidth + moveEvent.clientX - startX),
            }));
        };
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };

    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) {
            setDraggedColumn(null);
            return;
        }
        setColumnOrder((current) => {
            const next = current.filter((key) => key !== sourceKey);
            const targetIndex = next.indexOf(targetKey);
            if (targetIndex < 0) return current;
            next.splice(targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return next;
        });
        setHiddenColumns((current) => current.filter((key) => key !== sourceKey));
        setDraggedColumn(null);
    };

    const handleFilterChange = (field, value) => {
        setFilters((current) => ({ ...current, [field]: value }));
        setPage(1);
    };

    const filteredDefinitions = definitions.filter((definition) => {
        const values = {
            id: definition.id,
            code: definition.code,
            name: definition.name,
            status: definition.isActive ? 'Aktif' : 'Pasif',
            closed: definition.isClosed ? 'Evet' : 'Hayır',
        };
        return Object.entries(filters).every(([key, filter]) =>
            String(values[key] ?? '')
                .toLocaleLowerCase('tr-TR')
                .includes(filter.trim().toLocaleLowerCase('tr-TR'))
        );
    });

    const sortedDefinitions = sortRows(filteredDefinitions, sortConfig, (row, key) =>
        key === 'isActive' ? row.isActive ? 'Aktif' : 'Pasif' : row[key]
    );
    const { pagedRows, safePage, totalPages, totalCount, safeSize } =
        paginateRows(sortedDefinitions, page, pageSize);
    const visibleColumnKeys = columnOrder.filter((key) => !hiddenColumns.includes(key));
    const tableRows = activeGroupKeys.length > 0 ? sortedDefinitions : pagedRows;
    const totalColumnWidth = visibleColumnKeys.reduce((total, key) => total + (columnWidths[key] ?? 100), 0);
    const hasActiveFilter = Object.values(filters).some((value) => value.trim() !== '');

    const clearFilters = () => {
        setFilters({ id: '', code: '', name: '', status: '', closed: '' });
        setPage(1);
    };

    const handleRowContextMenu = (event, definition) => {
        event.preventDefault();
        setSelectedId(definition.id);
        setContextMenu({ x: event.clientX, y: event.clientY, definition });
    };

    const handleSave = async (event) => {
        event.preventDefault();
        setError('');
        const isEdit = editingId !== null;
        if (isEdit ? !hasPermission('work-orders.update') : !hasPermission('work-orders.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }

        const payload = {
            code: formData.code.trim(),
            name: formData.name.trim(),
            isActive: formData.isActive,
            isDefault: formData.isActive && formData.isDefault,
            isClosed: kind === 'status' && formData.isClosed,
        };
        try {
            const url = isEdit ? `${API_URL}/${kind}/${editingId}` : `${API_URL}/${kind}`;
            const response = await apiFetch(url, {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Tanım kaydedilemedi.'));
            const savedDefinition = await response.json();
            setDefinitions((current) => {
                const next = isEdit
                    ? current.map((item) => item.id === savedDefinition.id ? savedDefinition : item)
                    : [...current, savedDefinition];
                return next.sort((left, right) => left.code.localeCompare(right.code, 'tr'));
            });
            setSelectedId(savedDefinition.id);
            if (!isEdit) {
                const latestResponse = await apiFetch(`${API_URL}/${kind}`);
                if (!latestResponse.ok) throw new Error(await getErrorMessage(latestResponse, 'Yeni tanım kaydedildi ancak liste yenilenemedi.'));
                setDefinitions(await latestResponse.json());
            }
            setIsModalOpen(false);
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const visibleColumns = pageColumns.filter((column) => visibleColumnKeys.includes(column.key));

    if (isFilterView) {
        return (
            <PageFilterView
                title={title}
                onApply={() => setIsFilterView(false)}
                onClear={clearFilters}
            >
                <label className="hys-page-filter-field">
                    ID
                    <input type="number" step="1" value={filters.id} onChange={(event) => handleFilterChange('id', event.target.value)} />
                </label>
                <label className="hys-page-filter-field">
                    Kod
                    <ExistingDataSelect value={filters.code} options={getExistingDataOptions(definitions, (definition) => definition.code)} onChange={(value) => handleFilterChange('code', value)} />
                </label>
                <label className="hys-page-filter-field">
                    Tanım
                    <ExistingDataSelect value={filters.name} options={getExistingDataOptions(definitions, (definition) => definition.name)} onChange={(value) => handleFilterChange('name', value)} />
                </label>
                <label className="hys-page-filter-field">
                    Aktif
                    <ExistingDataSelect value={filters.status} options={getExistingDataOptions(definitions, (definition) => definition.isActive ? 'Aktif' : 'Pasif')} onChange={(value) => handleFilterChange('status', value)} />
                </label>
                {kind === 'status' && (
                    <label className="hys-page-filter-field">
                        İş Emri Kapanır
                        <ExistingDataSelect value={filters.closed} options={getExistingDataOptions(definitions, (definition) => definition.isClosed ? 'Evet' : 'Hayır')} onChange={(value) => handleFilterChange('closed', value)} />
                    </label>
                )}
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', gap: '12px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>
                    {title}
                </h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>

            {error && <div role="alert" style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>{error}</div>}

            {loading ? (
                <p style={{ color: '#475569' }}>Tanımlar yükleniyor...</p>
            ) : (
                <>
                    <div className="hys-table-actions" role="toolbar" aria-label="İş emri tanımları tablosu işlemleri">
                        <ActionButton action="add" onClick={openAddModal} disabled={!hasPermission('work-orders.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                        <ActionButton action="edit" variant="edit" onClick={() => openEditModal(selectedDefinition)} disabled={!selectedDefinition || !hasPermission('work-orders.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                        <DefinitionExcelTransfer screenId={definitionScreenId} />
                        <ColumnVisibilityMenu
                            columns={pageColumns.map(({ key, label }) => ({ key, label }))}
                            hiddenColumns={hiddenColumns}
                            setHiddenColumns={setHiddenColumns}
                            draggedColumn={draggedColumn}
                            setDraggedColumn={setDraggedColumn}
                        />
                        <ListToolbarCount>
                            Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{definitions.length}</strong>
                            {hasActiveFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
                        </ListToolbarCount>
                        <span className="hys-table-actions__hint">
                            {shortcutMap.NEW_RECORD} (Yeni) · {shortcutMap.EDIT_RECORD} / Çift tık (Düzenle) · {shortcutMap.SAVE_RECORD} (Kaydet)
                        </span>
                    </div>
                    <ColumnGroupingBar
                        permissionModule="work-orders"
                        columns={columns.map(({ key, label }) => ({ key, label }))}
                        groupKeys={grouping.groupKeys}
                        setGroupKeys={grouping.setGroupKeys}
                    />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalColumnWidth}px`, minWidth: `${totalColumnWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>
                                {visibleColumnKeys.map((key) => <col key={key} style={{ width: `${columnWidths[key] ?? 100}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleColumns.map((column) => (
                                        <SortableTh
                                            key={column.key}
                                            label={column.label}
                                            sortKey={column.key}
                                            sortConfig={sortConfig}
                                            onSort={(key, event) => setSortConfig((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key)}
                                            onColumnDragStart={setDraggedColumn}
                                            onColumnDrop={moveColumn}
                                            style={{ width: `${columnWidths[column.key] ?? 100}px` }}
                                        />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {definitions.length === 0
                                                ? `Henüz tanım yok. Tablonun üzerindeki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun tanım bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={activeGroupKeys}
                                        columns={pageColumns}
                                        getGroupValue={(row, key) => key === 'isActive' ? (row.isActive ? 'Aktif' : 'Pasif') : row[key]}
                                        colSpan={visibleColumns.length}
                                        renderRow={(definition) => {
                                            const isSelected = definition.id === selectedId;
                                            return (
                                                <tr
                                                    key={definition.id}
                                                    onClick={() => setSelectedId(isSelected ? null : definition.id)}
                                                    onDoubleClick={() => openEditModal(definition)}
                                                    onContextMenu={(event) => handleRowContextMenu(event, definition)}
                                                    title="Seçmek için tıkla, düzenlemek için çift tıkla veya sağ tıkla"
                                                    style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                                >
                                                    {visibleColumns.map((column) => (
                                                        <td key={column.key} style={{ padding: '10px', fontWeight: column.key === 'code' ? '600' : 'normal' }}>
                                                            {column.key === 'isActive' ? (
                                                                <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', backgroundColor: definition.isActive ? '#dcfce7' : '#fee2e2', color: definition.isActive ? '#166534' : '#991b1b' }}>
                                                                    {column.value(definition)}
                                                                </span>
                                                            ) : column.value(definition)}
                                                        </td>
                                                    ))}
                                                </tr>
                                            );
                                        }}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>
                    {activeGroupKeys.length === 0 && (
                        <PaginationBar
                            page={safePage}
                            totalPages={totalPages}
                            totalCount={totalCount}
                            pageSize={safeSize}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                        />
                    )}
                </>
            )}

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '190px', overflow: 'hidden', textAlign: 'left' }}>
                    <ActionButton action="edit" variant="secondary" disabled={!hasPermission('work-orders.update')} onClick={() => openEditModal(contextMenu.definition)} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Düzenle ({contextMenu.definition.code}) - {shortcutMap.EDIT_RECORD}</ActionButton>
                </div>
            )}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(500px, 92vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '16px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Tanım Düzenle (ID: ${editingId})` : 'Yeni Tanım Ekle'}
                        </h2>
                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <ActiveCancelActions
                                submitAction={<button type="submit" style={{ padding: '9px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>Kaydet ({shortcutMap.SAVE_RECORD})</button>}
                                checked={formData.isActive}
                                onChange={(isActive) => setFormData((current) => ({ ...current, isActive }))}
                                onCancel={() => setIsModalOpen(false)}
                                cancelLabel={`İptal (${shortcutMap.CLOSE_MODAL})`}
                            >
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                    <input type="checkbox" checked={formData.isActive && formData.isDefault} disabled={!formData.isActive} onChange={(event) => setFormData((current) => ({ ...current, isDefault: event.target.checked }))} />
                                    Varsayılan
                                </label>
                                {kind === 'status' && (
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                        <input type="checkbox" checked={formData.isClosed} onChange={(event) => setFormData((current) => ({ ...current, isClosed: event.target.checked }))} />
                                        Bu durum iş emrini kapatır ve tanımlı zamanlamaya göre stok çıkışı yapar
                                    </label>
                                )}
                            </ActiveCancelActions>
                            <div>
                                <label htmlFor="work-order-definition-code" style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>Kod *</label>
                                <input id="work-order-definition-code" autoFocus maxLength={40} required value={formData.code} onChange={(event) => setFormData((current) => ({ ...current, code: event.target.value }))} style={inputStyle} />
                            </div>
                            <div>
                                <label htmlFor="work-order-definition-name" style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>Tanım *</label>
                                <input id="work-order-definition-name" maxLength={150} required value={formData.name} onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))} style={inputStyle} />
                            </div>
                            {error && <div role="alert" style={{ padding: '10px', borderRadius: '7px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default WorkOrderDefinitionsPage;
