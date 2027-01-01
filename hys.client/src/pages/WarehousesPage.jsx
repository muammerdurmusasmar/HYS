import { apiFetch } from '../apiClient';
import { useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import usePageIconSize from '../hooks/usePageIconSize';
import { getPageIconColumnMinWidth } from '../data/pageIconSizes';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import EntityAttachments from '../components/EntityAttachments';
import DefaultAttachmentIcon from '../components/DefaultAttachmentIcon';

const API_URL = 'https://localhost:7027/api/warehouses';

const SOURCE_LABELS = {
    1: 'Manuel (Arayüz)',
    2: 'Excel / CSV',
    3: 'Dış ERP Veritabanı',
    4: 'Dış API',
    5: 'Yapay Zekâ',
};

const inputStyle = {
    width: '100%',
    padding: '8px',
    boxSizing: 'border-box',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#1e293b',
};

const emptyForm = {
    code: '',
    name: '',
    location: '',
    sourceType: 1,
    externalReferenceId: '',
    isActive: true,
    isDefault: false,
};

const eventToCombo = (e) => {
    const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
    if (ignoredKeys.includes(e.key)) return null;

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();

    parts.push(keyName);
    return parts.join('+');
};

const normalizeCombo = (combo) => (combo || '').trim().toLowerCase();

function WarehousesPage({ shortcutMap, isShortcutModalOpen }) {
    const [warehouses, setWarehouses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    const [filters, setFilters] = useState({
        id: '',
        image: '',
        code: '',
        name: '',
        location: '',
        source: '',
        externalRef: '',
        status: '',
    });

    // Sıralama ve Sayfalama durumları
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const [contextMenu, setContextMenu] = useState(null);
    const attachmentSaveRef = useRef(null);
    const [columnWidths, setColumnWidths] = useTablePreferences('warehouses', {
        id: 70,
        image: 54,
        code: 120,
        name: 180,
        location: 140,
        sourceType: 160,
        externalReferenceId: 150,
        isActive: 95,
    });
    const iconColumnMinWidth = getPageIconColumnMinWidth(usePageIconSize('warehouses'));
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('hys-hidden-columns-warehouses')) || [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        localStorage.setItem(
            'hys-hidden-columns-warehouses',
            JSON.stringify(hiddenColumns)
        );
    }, [hiddenColumns]);
    const [columnOrder, setColumnOrder] = useState(() => {
        const defaultOrder = [
            'id',
            'image',
            'code',
            'name',
            'location',
            'sourceType',
            'externalReferenceId',
            'isActive',
        ];

        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-column-order-warehouses')
            );

            return Array.isArray(saved)
                ? [...defaultOrder.filter((key) => saved.includes(key)), ...defaultOrder.filter((key) => !saved.includes(key))]
                : defaultOrder;
        } catch {
            return defaultOrder;
        }
    });
    useEffect(() => {
        localStorage.setItem(
            'hys-column-order-warehouses',
            JSON.stringify(columnOrder)
        );
    }, [columnOrder]);
    
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 100;

        const handleMove = (moveEvent) => {
            const nextWidth = Math.max(70, startWidth + moveEvent.clientX - startX);
            setColumnWidths((previous) => ({ ...previous, [key]: nextWidth }));
        };

        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };
    const [draggedColumn, setDraggedColumn] = useState(null);

    const moveColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) {
            setHiddenColumns((current) => current.filter((key) => key !== sourceKey));
            setDraggedColumn(null);
            return;
        }
        setColumnOrder((currentOrder) => {
            const nextOrder = currentOrder.filter((key) => key !== sourceKey);
            const targetIndex = nextOrder.indexOf(targetKey);
            if (targetIndex < 0) return currentOrder;
            nextOrder.splice(targetIndex + (insertBefore ? 0 : 1), 0, sourceKey);
            return nextOrder;
        });

        // Gizli bir sütun başlığa bırakıldıysa tekrar görünür yap.
        setHiddenColumns((current) =>
            current.filter((key) => key !== sourceKey)
        );

        setDraggedColumn(null);
    };

    const retryTimerRef = useRef(null);
    const formRef = useRef(null);
    const selectedWarehouse = warehouses.find((w) => w.id === selectedId);

    const openAddModal = () => {
        if (!hasPermission('warehouses.create')) return;
        setError('');
        setEditingId(null);
        setFormData(emptyForm);
        setIsModalOpen(true);
    };

    const openEditModal = (warehouse) => {
        if (!warehouse || !hasPermission('warehouses.update')) return;
        setError('');
        setEditingId(warehouse.id);
        setFormData({
            code: warehouse.code || '',
            name: warehouse.name || '',
            location: warehouse.location || '',
            sourceType: warehouse.sourceType || 1,
            externalReferenceId: warehouse.externalReferenceId || '',
            isActive: warehouse.isActive ?? true,
            isDefault: warehouse.isDefault ?? false,
        });
        setIsModalOpen(true);
    };

    useEffect(() => {
        const closeMenu = () => setContextMenu(null);
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (isShortcutModalOpen) return;

            const pressedCombo = eventToCombo(e);
            if (!pressedCombo) return;
            const pressed = normalizeCombo(pressedCombo);

            if (pressed === normalizeCombo(shortcutMap.CLOSE_MODAL)) {
                if (isModalOpen || contextMenu) {
                    e.preventDefault();
                    setIsModalOpen(false);
                    setContextMenu(null);
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.SAVE_RECORD)) {
                if (isModalOpen) {
                    e.preventDefault();
                    formRef.current?.requestSubmit();
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.NEW_RECORD)) {
                const tag = e.target?.tagName?.toUpperCase();
                const isTypingInInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
                if (!isModalOpen && !isTypingInInput) {
                    e.preventDefault();
                    openAddModal();
                }
                return;
            }

            if (pressed === normalizeCombo(shortcutMap.EDIT_RECORD)) {
                if (!isModalOpen) {
                    e.preventDefault();
                    if (selectedWarehouse) {
                        openEditModal(selectedWarehouse);
                    } else {
                        setError('Düzenlemek için önce tablodan bir satıra tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedWarehouse, contextMenu, shortcutMap]);

    const fetchWarehouses = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error('Depolar getirilirken sunucu hatası oluştu.');
            setWarehouses(await response.json());
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchWarehouses(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    const fetchWarehousesRef = useRef(fetchWarehouses);
    useEffect(() => {
        fetchWarehousesRef.current = fetchWarehouses;
    });

    useEffect(() => {
        fetchWarehousesRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredWarehouses = warehouses.filter((w) => {
        const match = (val, filterVal, partial = false) => {
            const normalizedValue = String(val ?? '').toLocaleLowerCase('tr-TR');
            const normalizedFilter = filterVal.trim().toLocaleLowerCase('tr-TR');
            return !normalizedFilter || (partial ? normalizedValue.includes(normalizedFilter) : normalizedValue === normalizedFilter);
        };

        const sourceText = SOURCE_LABELS[w.sourceType] || String(w.sourceType);
        const statusText = w.isActive ? 'Aktif' : 'Pasif';

        return (
            match(w.id, filters.id, true) &&
            match(w.defaultImageDataUrl ? 'Var' : 'Yok', filters.image) &&
            match(w.code, filters.code) &&
            match(w.name, filters.name) &&
            match(w.location || '-', filters.location) &&
            match(sourceText, filters.source) &&
            match(w.externalReferenceId || '-', filters.externalRef) &&
            match(statusText, filters.status)
        );
    });

    // Sıralama uygula
    const sortedWarehouses = sortRows(filteredWarehouses, sortConfig, (row, key) => {
        if (key === 'image') return row.defaultImageDataUrl ? 1 : 0;
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
        return row[key];
    });

    // Sayfalama uygula
    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedWarehouses, page, pageSize);

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');

    const clearFilters = () => {
        setFilters({ id: '', image: '', code: '', name: '', location: '', source: '', externalRef: '', status: '' });
        setPage(1);
    };

    const handleRowContextMenu = (e, warehouse) => {
        e.preventDefault();
        setSelectedId(warehouse.id);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, warehouse });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setError('');

        const payload = {
            code: formData.code.trim(),
            name: formData.name.trim(),
            location: formData.location.trim() || null,
            isActive: formData.isActive,
            isDefault: formData.isActive && formData.isDefault,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingId !== null;
            const url = isEdit ? `${API_URL}/${editingId}` : API_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) throw new Error(isEdit ? 'Depo güncellenemedi.' : 'Depo kaydedilemedi.');

            if (isEdit) await attachmentSaveRef.current?.();
            setIsModalOpen(false);
            await fetchWarehouses();
        } catch (err) {
            setError('İşlem hatası: ' + err.message);
        }
    };
    const columnKeys = [
        'id',
        'image',
        'code',
        'name',
        'location',
        'sourceType',
        'externalReferenceId',
        'isActive',
    ];
    const warehouseGrouping = useTableGrouping('warehouses', columnKeys);
    const isColumnVisible = (key) => !hiddenColumns.includes(key);
    const visibleColumnCount = columnKeys.filter(isColumnVisible).length;
    const warehouseColumns = [
        { key: 'id', label: 'ID', filterKey: 'id', placeholder: 'Ara...', cell: (w) => w.id },
        { key: 'image', label: 'Görsel', filterKey: 'image', placeholder: 'Var/Yok', cell: (w) => w.defaultImageDataUrl ? 'Var' : 'Yok' },
        { key: 'code', label: 'Kod', filterKey: 'code', placeholder: 'İçerir...', cell: (w) => w.code },
        { key: 'name', label: 'Depo Adı', filterKey: 'name', placeholder: 'İçerir...', cell: (w) => w.name },
        { key: 'location', label: 'Konum', filterKey: 'location', placeholder: 'İçerir...', cell: (w) => w.location || '-' },
        { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (w) => SOURCE_LABELS[w.sourceType] || w.sourceType },
        { key: 'externalReferenceId', label: 'Dış Ref', filterKey: 'externalRef', placeholder: 'İçerir...', cell: (w) => w.externalReferenceId || '-' },
        { key: 'isActive', label: 'Aktif', filterKey: 'status', placeholder: 'Aktif/Pasif', cell: (w) => w.isActive ? 'Aktif' : 'Pasif' },
    ];

    if (isFilterView) {
        return (
            <PageFilterView
                title="Ambar Listesi"
                onApply={() => setIsFilterView(false)}
                onClear={clearFilters}
            >
                {warehouseColumns.map((column) => (
                    <label className="hys-page-filter-field" key={column.filterKey}>
                        {column.label}
                        {column.filterKey === 'id'
                            ? <input type="number" value={filters.id} placeholder={column.placeholder} onChange={(event) => handleFilterChange('id', event.target.value)} />
                            : <ExistingDataSelect
                                value={filters[column.filterKey]}
                                options={getExistingDataOptions(warehouses, (warehouse) => {
                                    const value = column.cell(warehouse);
                                    return value === '-' ? '' : value;
                                })}
                                onChange={(value) => handleFilterChange(column.filterKey, value)}
                            />}
                    </label>
                ))}
            </PageFilterView>
        );
    }

    const visibleOrderedColumns = columnOrder
        .filter(isColumnVisible)
        .map((key) => warehouseColumns.find((column) => column.key === key))
        .filter(Boolean);
    const tableRows = warehouseGrouping.groupKeys.length > 0 ? sortedWarehouses : pagedRows;
    const getColumnWidth = (key) => key === 'image'
        ? Math.max(columnWidths[key] ?? 100, iconColumnMinWidth)
        : columnWidths[key] ?? 100;
    const totalColumnWidth = visibleOrderedColumns.reduce(
        (total, column) => total + getColumnWidth(column.key),
        0
    );
    return (

        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '18px' }}>01 Ambar Listesi
                    <DefinitionExcelTransfer screenId="warehouses" />
                    <ColumnVisibilityMenu
                        columns={warehouseColumns.map(({ key, label }) => ({ key, label }))}
                        hiddenColumns={hiddenColumns}
                        setHiddenColumns={setHiddenColumns}
                        draggedColumn={draggedColumn}
                        setDraggedColumn={setDraggedColumn}
                    />
                </h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>
            
            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Depolar yükleniyor...</p>
            ) : (
                <>
                    <div className="hys-table-actions" role="toolbar" aria-label="Depo tablosu işlemleri">
                        <ActionButton action="add" onClick={openAddModal} disabled={!hasPermission('warehouses.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                        <ActionButton action="edit" variant="edit" onClick={() => openEditModal(selectedWarehouse)} disabled={!selectedWarehouse || !hasPermission('warehouses.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                        <EntityAttachments entityType="warehouses" entityId={selectedWarehouse?.id} permissionModule="warehouses" />
                        <span className="hys-table-actions__hint">
                            Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) · {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) · {shortcutMap.SAVE_RECORD} (Kaydet) · {shortcutMap.CLOSE_MODAL} (Kapat)
                        </span>
                        <ListToolbarCount>
                            Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{warehouses.length}</strong>
                            {hasActiveFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
                        </ListToolbarCount>
                    </div>
                    <ColumnGroupingBar columns={warehouseColumns} groupKeys={warehouseGrouping.groupKeys} setGroupKeys={warehouseGrouping.setGroupKeys} permissionModule="warehouses" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>

                            <table
                                style={{
                                    width: `${totalColumnWidth}px`,
                                    minWidth: `${totalColumnWidth}px`,
                                    tableLayout: 'fixed',
                                    borderCollapse: 'collapse',
                                    textAlign: 'left',
                                    fontSize: '14px',
                                }}
                            >
                                <colgroup>
                                    {visibleOrderedColumns.map((column) => (
                                        <col
                                            key={column.key}
                                            style={{ width: `${getColumnWidth(column.key)}px` }}
                                        />
                                    ))}
                                </colgroup>
                                <thead>
                                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                        {visibleOrderedColumns.map((column) => (
                                            <SortableTh
                                                key={column.key}
                                                label={column.label}
                                                sortKey={column.key}
                                                sortConfig={sortConfig}
                                                onSort={(key, event) => setSortConfig((previous) => toggleSort(previous, key, event.shiftKey))}
                                                onResizeStart={(event) => resizeColumn(event, column.key)}
                                                onColumnDragStart={setDraggedColumn}
                                                onColumnDrop={moveColumn}
                                                style={{ width: `${getColumnWidth(column.key)}px` }}
                                            />
                                        ))}
                                    </tr>

                                </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                            <td colSpan={Math.max(1, visibleColumnCount)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {warehouses.length === 0
                                                ? `Henüz kayıtlı depo yok. Tablonun üzerindeki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun depo bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={warehouseGrouping.groupKeys}
                                        columns={warehouseColumns}
                                        getGroupValue={(row, key) => warehouseColumns.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleColumnCount}
                                        renderRow={(w) => {
                                        const isSelected = w.id === selectedId;
                                        return (
                                            <tr
                                                key={w.id}
                                                onClick={() => {
                                                    setSelectedId(w.id);
                                                    setError('');
                                                }}
                                                onDoubleClick={() => openEditModal(w)}
                                                onContextMenu={(e) => handleRowContextMenu(e, w)}
                                                title={`Seçmek için tıkla, düzenlemek için ${shortcutMap.EDIT_RECORD} / çift tıkla / sağ tıkla`}
                                                style={{
                                                    borderBottom: '1px solid #e2e8f0',
                                                    backgroundColor: isSelected ? '#dbeafe' : '#ffffff',
                                                    cursor: 'pointer',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                {visibleOrderedColumns.map((column) => (
                                                    <td
                                                        key={column.key}
                                                        style={{
                                                            padding: column.key === 'image' ? '4px' : '10px',
                                                            fontWeight: column.key === 'code' ? '600' : 'normal',
                                                            textAlign: column.key === 'image' ? 'center' : 'left',
                                                        }}
                                                    >
                                                        {column.key === 'image' ? (
                                                            <DefaultAttachmentIcon src={w.defaultImageDataUrl} alt={`${w.code} görseli`} pageId="warehouses" />
                                                        ) : column.key === 'isActive' ? (
                                                            <span
                                                                style={{
                                                                    padding: '2px 8px',
                                                                    borderRadius: '999px',
                                                                    fontSize: '12px',
                                                                    backgroundColor: w.isActive ? '#dcfce7' : '#fee2e2',
                                                                    color: w.isActive ? '#166534' : '#991b1b',
                                                                }}
                                                            >
                                                                {column.cell(w)}
                                                            </span>
                                                        ) : (
                                                            column.cell(w)
                                                        )}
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

                    {warehouseGrouping.groupKeys.length === 0 && <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalCount={totalCount}
                        pageSize={safeSize}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />}
                </>
            )}

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '190px', overflow: 'hidden', textAlign: 'left' }}>
                    <ActionButton action="edit" variant="secondary" disabled={!hasPermission('warehouses.update')} onClick={() => openEditModal(contextMenu.warehouse)} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Düzenle ({contextMenu.warehouse.code}) - {shortcutMap.EDIT_RECORD}</ActionButton>
                    <ActionButton action="add" variant="secondary" disabled={!hasPermission('warehouses.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Yeni Depo Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                </div>
            )}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(480px, 92vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '16px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Depo Düzenle (ID: ${editingId})` : 'Yeni Depo Ekle'}
                        </h2>

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <ActiveCancelActions
                                submitAction={<button type="submit" style={{ padding: '9px 22px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>Tamam ({shortcutMap.SAVE_RECORD})</button>}
                                checked={formData.isActive}
                                onChange={(isActive) => setFormData((current) => ({ ...current, isActive, isDefault: isActive ? current.isDefault : false }))}
                                onCancel={() => setIsModalOpen(false)}
                                cancelLabel={`İptal (${shortcutMap.CLOSE_MODAL})`}
                            >
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: formData.isActive ? 'pointer' : 'not-allowed' }}>
                                    <input type="checkbox" checked={formData.isActive && formData.isDefault} disabled={!formData.isActive} onChange={(e) => setFormData({ ...formData, isDefault: e.target.checked })} />
                                    Varsayılan Depo
                                </label>
                            </ActiveCancelActions>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo Kodu *</label>
                                <input type="text" autoFocus value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo Adı *</label>
                                <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Konum / Şehir</label>
                                <input type="text" value={formData.location} onChange={(e) => setFormData({ ...formData, location: e.target.value })} style={inputStyle} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Veri Kaynağı (Parametrik)</label>
                                <select value={formData.sourceType} onChange={(e) => setFormData({ ...formData, sourceType: e.target.value })} style={inputStyle}>
                                    <option value={1}>Manuel (Arayüz)</option>
                                    <option value={2}>Excel / CSV</option>
                                    <option value={3}>Dış ERP Veritabanı</option>
                                    <option value={4}>Dış API</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Dış Sistem Referans Kodu</label>
                                <input type="text" value={formData.externalReferenceId} onChange={(e) => setFormData({ ...formData, externalReferenceId: e.target.value })} style={inputStyle} />
                            </div>
                            {editingId !== null && <EntityAttachments entityType="warehouses" entityId={editingId} permissionModule="warehouses" embedded onSaveRef={attachmentSaveRef} />}
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default WarehousesPage;
