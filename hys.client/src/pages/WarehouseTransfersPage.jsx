import { apiFetch, readApiError } from '../apiClient';
import { useCallback, useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import useColumnLayout from '../hooks/useColumnLayout';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTableGrouping from '../hooks/useTableGrouping';
import {
    buildWarehouseItemSearchUrl,
    createWarehouseTransferItemSelection,
    WAREHOUSE_ITEM_PAGE_SIZE,
} from '../utils/warehouseTransferItemPicker';

const TRANSFERS_URL = 'https://localhost:7027/api/itemmovements/transfers';
const TRANSFER_POST_URL = 'https://localhost:7027/api/itemmovements/transfer';
const ITEM_STOCK_URL = 'https://localhost:7027/api/itemmovements/stock';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const WAREHOUSE_ITEMS_URL = 'https://localhost:7027/api/items/warehouse-stock';

const SOURCE_LABELS = {
    1: 'Manuel (Arayüz)',
    2: 'Excel / CSV',
    3: 'Dış ERP Veritabanı',
    4: 'Dış API',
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
const todayStr = () => new Date().toISOString().slice(0, 10);
const TRANSFER_COLUMNS = [
    { key: 'documentNo', label: 'Transfer No', filterKey: 'documentNo', placeholder: 'İçerir...', cell: (t) => t.documentNo },
    { key: 'movementDate', label: 'Tarih', filterKey: 'date', placeholder: 'YYYY-AA-GG', cell: (t) => String(t.movementDate || '').slice(0, 10) },
    { key: 'fromWarehouse', label: 'Kaynak Depo (Çıkış)', filterKey: 'fromWarehouse', placeholder: 'İçerir...', cell: (t) => `⬆ ${t.fromWarehouseCode} - ${t.fromWarehouseName}`, filterValue: (t) => `${t.fromWarehouseCode} - ${t.fromWarehouseName}` },
    { key: 'toWarehouse', label: 'Hedef Depo (Giriş)', filterKey: 'toWarehouse', placeholder: 'İçerir...', cell: (t) => `⬇ ${t.toWarehouseCode} - ${t.toWarehouseName}`, filterValue: (t) => `${t.toWarehouseCode} - ${t.toWarehouseName}` },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (t) => `${t.itemCode} - ${t.itemName}` },
    { key: 'quantity', label: 'Miktar', filterKey: 'quantity', placeholder: 'Ara...', cell: (t) => `${t.quantity} ${t.itemUnit}` },
    { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (t) => SOURCE_LABELS[t.sourceType] || t.sourceType },
    { key: 'description', label: 'Açıklama', filterKey: 'description', placeholder: 'İçerir...', cell: (t) => t.description || '-' },
];
const TRANSFER_COLUMN_KEYS = TRANSFER_COLUMNS.map((column) => column.key);

function WarehouseTransfersPage({ shortcutMap, isShortcutModalOpen, initialEditDocNo, onClearPendingEdit }) {
    const [transfers, setTransfers] = useState([]);
    const [warehouses, setWarehouses] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [selectedDocNo, setSelectedDocNo] = useState(null);
    const [isItemPickerOpen, setIsItemPickerOpen] = useState(false);
    const [itemSearch, setItemSearch] = useState('');
    const [itemPage, setItemPage] = useState(1);
    const [itemPageData, setItemPageData] = useState([]);
    const [itemTotalCount, setItemTotalCount] = useState(0);
    const [itemTotalPages, setItemTotalPages] = useState(0);
    const [itemPickerLoading, setItemPickerLoading] = useState(false);
    const [itemPickerError, setItemPickerError] = useState('');
    const [selectedItem, setSelectedItem] = useState(null);
    const [warehouseStocks, setWarehouseStocks] = useState({ source: null, target: null });
    const [stockError, setStockError] = useState('');

    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const transferLayout = useColumnLayout('warehouse-transfers', TRANSFER_COLUMN_KEYS);
    const transferGrouping = useTableGrouping('warehouse-transfers', TRANSFER_COLUMN_KEYS);
    const [columnWidths, setColumnWidths] = useTablePreferences('warehouse-transfers', {
        documentNo: 140, movementDate: 120, fromWarehouse: 210, toWarehouse: 210,
        item: 190, quantity: 120, sourceType: 160, description: 190,
    });

    const [filters, setFilters] = useState({
        documentNo: '', date: '', fromWarehouse: '', toWarehouse: '',
        item: '', quantity: '', source: '', description: '',
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [editingDocNo, setEditingDocNo] = useState(null);
    const [editingTransferItemId, setEditingTransferItemId] = useState(null);
    const [formData, setFormData] = useState({
        documentNo: '', movementDate: todayStr(), fromWarehouseId: '', toWarehouseId: '',
        itemId: '', quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
    });

    const [contextMenu, setContextMenu] = useState(null);
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);

    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const [selectedItemId, setSelectedItemId] = useState(null);
    const selectedTransfer = transfers.find((t) => t.documentNo === selectedDocNo && t.itemId === selectedItemId);

    const activeWarehousesRef = useRef(activeWarehouses);
    useEffect(() => {
        activeWarehousesRef.current = activeWarehouses;
    }, [activeWarehouses]);

    const openAddModal = useCallback(() => {
        if (!hasPermission('warehouse-transfers.create')) return;
        setError('');
        setModalError('');
        if (activeWarehousesRef.current.length < 2) {
            setError('Depo transferi yapabilmek için en az 2 aktif Depo tanımlı olmalıdır.');
            return;
        }
        setEditingDocNo(null);
        setEditingTransferItemId(null);
        setFormData({
            documentNo: '', movementDate: todayStr(),
            fromWarehouseId: activeWarehousesRef.current[0].id, toWarehouseId: activeWarehousesRef.current[1].id,
            itemId: '', quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
        });
        setSelectedItem(null);
        setItemSearch('');
        setItemPage(1);
        setItemPageData([]);
        setItemTotalCount(0);
        setItemTotalPages(0);
        setItemPickerLoading(true);
        setItemPickerError('');
        setIsItemPickerOpen(true);
        setIsModalOpen(true);
    }, []);

    const openEditModal = (trf) => {
        if (!trf || !hasPermission('warehouse-transfers.update')) return;
        setError('');
        setModalError('');
        setEditingDocNo(trf.documentNo);
        setEditingTransferItemId(trf.itemId);
        setSelectedDocNo(trf.documentNo);
        setSelectedItemId(trf.itemId);
        setSelectedItem({
            id: trf.itemId,
            code: trf.itemCode,
            name: trf.itemName,
            unit: trf.itemUnit,
        });
        setStockError('');
        setIsItemPickerOpen(false);
        setFormData({
            documentNo: trf.documentNo || '',
            movementDate: String(trf.movementDate || '').slice(0, 10) || todayStr(),
            fromWarehouseId: trf.fromWarehouseId,
            toWarehouseId: trf.toWarehouseId,
            itemId: trf.itemId,
            quantity: trf.quantity,
            unitPrice: trf.unitPrice ?? 0,
            description: trf.description || '',
            sourceType: trf.sourceType || 1,
            externalReferenceId: trf.externalReferenceId || '',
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
                if (isItemPickerOpen) {
                    e.preventDefault();
                    setIsItemPickerOpen(false);
                } else if (isModalOpen || contextMenu) {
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
                    if (selectedTransfer) {
                        openEditModal(selectedTransfer);
                    } else {
                        setError('Düzenlemek için önce tablodan bir transfer satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isItemPickerOpen, isShortcutModalOpen, selectedTransfer, contextMenu, shortcutMap, activeWarehouses.length, openAddModal]);

    const fetchAll = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const [trfRes, whRes] = await Promise.all([
                apiFetch(TRANSFERS_URL),
                apiFetch(WAREHOUSES_URL),
            ]);

            if (!trfRes.ok || !whRes.ok) {
                throw new Error('Transfer verileri alınırken sunucu hatası oluştu.');
            }

            const [trfData, whData] = await Promise.all([trfRes.json(), whRes.json()]);

            setTransfers(trfData);
            setWarehouses(whData);
            if (initialEditDocNo) {
                const target = trfData.find((t) => t.documentNo === initialEditDocNo);
                if (target) {
                    setSelectedDocNo(target.documentNo);
                    setSelectedItemId(target.itemId);
                    openEditModal(target);
                    onClearPendingEdit?.();
                }
            }
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchAll(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    const fetchAllRef = useRef(fetchAll);
    useEffect(() => {
        fetchAllRef.current = fetchAll;
    });

    useEffect(() => {
        fetchAllRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    const matchText = (val, filterVal) =>
        String(val ?? '').toLocaleLowerCase('tr-TR').includes(filterVal.trim().toLocaleLowerCase('tr-TR'));

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredTransfers = transfers.filter((t) => {
        const dateText = String(t.movementDate || '').slice(0, 10);
        const fromText = `${t.fromWarehouseCode} - ${t.fromWarehouseName}`;
        const toText = `${t.toWarehouseCode} - ${t.toWarehouseName}`;
        const itemText = `${t.itemCode} - ${t.itemName}`;
        const sourceText = SOURCE_LABELS[t.sourceType] || String(t.sourceType);

        return (
            matchText(t.documentNo, filters.documentNo) &&
            matchText(dateText, filters.date) &&
            matchText(fromText, filters.fromWarehouse) &&
            matchText(toText, filters.toWarehouse) &&
            matchText(itemText, filters.item) &&
            matchText(t.quantity, filters.quantity) &&
            matchText(sourceText, filters.source) &&
            matchText(t.description || '-', filters.description)
        );
    });

    const sortedTransfers = sortRows(filteredTransfers, sortConfig, (row, key) => {
        if (key === 'fromWarehouse') return `${row.fromWarehouseCode} - ${row.fromWarehouseName}`;
        if (key === 'toWarehouse') return `${row.toWarehouseCode} - ${row.toWarehouseName}`;
        if (key === 'item') return `${row.itemCode} - ${row.itemName}`;
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        return row[key];
    });

    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedTransfers, page, pageSize);

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');
    const clearFilters = () => {
        setFilters({ documentNo: '', date: '', fromWarehouse: '', toWarehouse: '', item: '', quantity: '', source: '', description: '' });
        setPage(1);
    };

    const handleRowContextMenu = (e, trf) => {
        e.preventDefault();
        setSelectedDocNo(trf.documentNo);
        setSelectedItemId(trf.itemId);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, trf });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setModalError('');
        if (!formData.itemId) {
            setModalError('Lütfen kaynak depoda hareket kaydı bulunan bir malzeme seçin.');
            return;
        }

        const payload = {
            documentNo: formData.documentNo.trim(),
            movementDate: new Date(formData.movementDate).toISOString(),
            fromWarehouseId: Number(formData.fromWarehouseId),
            toWarehouseId: Number(formData.toWarehouseId),
            itemId: Number(formData.itemId),
            quantity: Number(formData.quantity),
            unitPrice: Number(formData.unitPrice) || 0,
            description: formData.description.trim() || null,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingDocNo !== null;
            const url = isEdit
                ? `${TRANSFER_POST_URL}/${encodeURIComponent(editingDocNo)}/${editingTransferItemId}`
                : TRANSFER_POST_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(await readApiError(response, 'Transfer işlemi gerçekleştirilemedi.'));
            }

            setIsModalOpen(false);
            await fetchAll();
        } catch (err) {
            setModalError(err.message);
        }
    };

    const handleSelectItem = (item) => {
        const selection = createWarehouseTransferItemSelection(item);
        setFormData((previous) => ({ ...previous, itemId: selection.itemId }));
        setSelectedItem(selection.item);
        setStockError('');
        setIsItemPickerOpen(false);
        setItemPickerError('');
    };

    const handleSourceWarehouseChange = (warehouseId) => {
        setFormData((previous) => ({ ...previous, fromWarehouseId: warehouseId, itemId: '' }));
        setSelectedItem(null);
        setStockError('');
        setItemSearch('');
        setItemPage(1);
        setItemPageData([]);
        setItemTotalCount(0);
        setItemTotalPages(0);
        setItemPickerLoading(true);
        setItemPickerError('');
        setIsItemPickerOpen(true);
    };

    useEffect(() => {
        if (!isItemPickerOpen || !formData.fromWarehouseId) return undefined;

        const controller = new AbortController();
        const timeout = window.setTimeout(async () => {
            try {
                setItemPickerLoading(true);
                setItemPickerError('');
                const url = buildWarehouseItemSearchUrl(WAREHOUSE_ITEMS_URL, {
                    warehouseId: formData.fromWarehouseId,
                    search: itemSearch,
                    page: itemPage,
                    pageSize: WAREHOUSE_ITEM_PAGE_SIZE,
                });
                const response = await apiFetch(url, { signal: controller.signal });
                if (!response.ok) {
                    throw new Error('Malzeme listesi alınırken sunucu hatası oluştu.');
                }

                const result = await response.json();
                setItemPageData(result.items);
                setItemTotalCount(result.totalCount);
                setItemTotalPages(result.totalPages);
            } catch (err) {
                if (err.name !== 'AbortError') setItemPickerError(err.message);
            } finally {
                if (!controller.signal.aborted) setItemPickerLoading(false);
            }
        }, itemSearch.trim() ? 300 : 0);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [isItemPickerOpen, formData.fromWarehouseId, itemSearch, itemPage]);

    useEffect(() => {
        if (!isModalOpen || !formData.itemId) return undefined;

        const controller = new AbortController();
        const getStock = async (warehouseId) => {
            const query = new URLSearchParams({
                warehouseId: String(warehouseId),
                itemId: String(formData.itemId),
            });
            const response = await apiFetch(`${ITEM_STOCK_URL}?${query}`, { signal: controller.signal });
            if (!response.ok) throw new Error('Stok bakiyesi alınırken sunucu hatası oluştu.');
            return response.json();
        };

        Promise.all([getStock(formData.fromWarehouseId), getStock(formData.toWarehouseId)])
            .then(([source, target]) => {
                setWarehouseStocks({
                    itemId: formData.itemId,
                    fromWarehouseId: formData.fromWarehouseId,
                    toWarehouseId: formData.toWarehouseId,
                    source: source.currentStock,
                    target: target.currentStock,
                });
            })
            .catch((err) => {
                if (err.name !== 'AbortError') setStockError(err.message);
            });

        return () => controller.abort();
    }, [isModalOpen, formData.itemId, formData.fromWarehouseId, formData.toWarehouseId]);

    const selectedItemObj = selectedItem;
    const stocksAreCurrent = warehouseStocks.itemId === formData.itemId
        && warehouseStocks.fromWarehouseId === formData.fromWarehouseId
        && warehouseStocks.toWarehouseId === formData.toWarehouseId;
    const visibleTransferColumns = transferLayout.visibleColumns
        .map((key) => TRANSFER_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const tableRows = transferGrouping.groupKeys.length > 0 ? sortedTransfers : pagedRows;
    const totalColumnWidth = visibleTransferColumns.reduce((sum, column) => sum + (columnWidths[column.key] ?? 140), 0);
    const resizeColumn = (event, key) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = columnWidths[key] ?? 140;
        const handleMove = (moveEvent) => setColumnWidths((current) => ({ ...current, [key]: Math.max(70, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };

    if (isFilterView) {
        return (
            <PageFilterView
                title="Depo Transfer İşlemleri"
                onApply={() => setIsFilterView(false)}
                onClear={clearFilters}
            >
                {TRANSFER_COLUMNS.map((column) => (
                    <label className="hys-page-filter-field" key={column.filterKey}>
                        {column.label}
                        {column.filterKey === 'date' ? (
                            <input type="date" value={filters[column.filterKey]} onChange={(event) => handleFilterChange(column.filterKey, event.target.value)} />
                        ) : column.filterKey === 'quantity' ? (
                            <input type="number" step="any" value={filters[column.filterKey]} onChange={(event) => handleFilterChange(column.filterKey, event.target.value)} />
                        ) : (
                            <ExistingDataSelect
                                value={filters[column.filterKey]}
                                options={getExistingDataOptions(transfers, (transfer) => column.filterValue ? column.filterValue(transfer) : column.cell(transfer))}
                                onChange={(value) => handleFilterChange(column.filterKey, value)}
                            />
                        )}
                    </label>
                ))}
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    Depo Transfer İşlemleri
                    <ExcelExportButton
                        permissionModule="warehouse-transfers"
                        rows={sortedTransfers}
                        columnWidths={columnWidths}
                        fileName="Depo_Transferleri"
                        sheetName="Transferler"
                        columns={visibleTransferColumns.map((column) => ({ key: column.key, header: column.label, value: column.cell }))}
                    />
                    <ColumnVisibilityMenu columns={TRANSFER_COLUMNS} hiddenColumns={transferLayout.hiddenColumns} setHiddenColumns={transferLayout.setHiddenColumns} draggedColumn={transferLayout.draggedColumn} setDraggedColumn={transferLayout.setDraggedColumn} />
                </h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>

            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Transfer kayıtları yükleniyor...</p>
            ) : (
                <>
                    <div className="hys-table-actions" role="toolbar" aria-label="Depo transfer tablosu işlemleri">
                        <ActionButton action="add" onClick={openAddModal} disabled={!hasPermission('warehouse-transfers.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                        <ActionButton action="edit" variant="edit" onClick={() => openEditModal(selectedTransfer)} disabled={!selectedTransfer || !hasPermission('warehouse-transfers.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                        <ListToolbarCount>
                            Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{transfers.length}</strong>
                            {hasActiveFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
                        </ListToolbarCount>
                        <span className="hys-table-actions__hint">
                            Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) · {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) · {shortcutMap.SAVE_RECORD} (Kaydet) · {shortcutMap.CLOSE_MODAL} (Kapat)
                        </span>
                    </div>
                    <ColumnGroupingBar columns={TRANSFER_COLUMNS} groupKeys={transferGrouping.groupKeys} setGroupKeys={transferGrouping.setGroupKeys} permissionModule="warehouse-transfers" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalColumnWidth}px`, minWidth: `${totalColumnWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>
                                {visibleTransferColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 140}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleTransferColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={sortConfig}
                                            onSort={(key, event) => setSortConfig((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key)}
                                            onColumnDragStart={transferLayout.setDraggedColumn} onColumnDrop={transferLayout.moveColumn}
                                            style={{ width: `${columnWidths[column.key] ?? 140}px` }} />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleTransferColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {transfers.length === 0
                                                ? `Henüz depo transferi yok. Tablonun üzerindeki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun transfer bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={transferGrouping.groupKeys}
                                        columns={TRANSFER_COLUMNS}
                                        getGroupValue={(row, key) => TRANSFER_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleTransferColumns.length}
                                        renderRow={(t) => {
                                        const isSelected = t.documentNo === selectedDocNo && t.itemId === selectedItemId;
                                        return (
                                            <tr
                                                key={`${t.documentNo}-${t.itemId}`}
                                                onClick={() => { setSelectedDocNo(t.documentNo); setSelectedItemId(t.itemId); setError(''); }}
                                                onDoubleClick={() => openEditModal(t)}
                                                onContextMenu={(e) => handleRowContextMenu(e, t)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                            >
                                                {visibleTransferColumns.map((column) => (
                                                    <td key={column.key} style={{ padding: '10px', fontWeight: ['documentNo', 'quantity'].includes(column.key) ? '600' : 'normal', color: column.key === 'fromWarehouse' ? '#991b1b' : column.key === 'toWarehouse' ? '#166534' : undefined }}>
                                                        {column.cell(t)}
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

                    {transferGrouping.groupKeys.length === 0 && <PaginationBar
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
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '210px', overflow: 'hidden', textAlign: 'left' }}>
                    <ActionButton action="edit" variant="secondary" disabled={!hasPermission('warehouse-transfers.update')} onClick={() => openEditModal(contextMenu.trf)} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Düzenle ({contextMenu.trf.documentNo}) - {shortcutMap.EDIT_RECORD}</ActionButton>
                    <button disabled={!hasPermission('warehouse-transfers.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', padding: '10px 14px', textAlign: 'left', backgroundColor: '#ffffff', color: '#1e293b', border: 'none', cursor: 'pointer', fontSize: '14px' }}>
                        + Yeni Transfer ({shortcutMap.NEW_RECORD})
                    </button>
                </div>
            )}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(540px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '14px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingDocNo !== null ? `Transfer Düzenle (${editingDocNo})` : 'Yeni Depo Transferi'}
                        </h2>

                        {modalError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px', fontWeight: '600' }}>
                                {modalError}
                            </div>
                        )}

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Tarihi *</label>
                                    <input type="date" autoFocus value={formData.movementDate} onChange={(e) => setFormData({ ...formData, movementDate: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer No</label>
                                    <input type="text" placeholder="Otomatik (TRF-...)" disabled={editingDocNo !== null} value={formData.documentNo} onChange={(e) => setFormData({ ...formData, documentNo: e.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kaynak Depo (Çıkacak) *</label>
                                    <select value={formData.fromWarehouseId} onChange={(e) => handleSourceWarehouseChange(e.target.value)} required style={inputStyle}>
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Hedef Depo (Girecek) *</label>
                                    <select value={formData.toWarehouseId} onChange={(e) => setFormData({ ...formData, toWarehouseId: e.target.value })} required style={inputStyle}>
                                        {activeWarehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Edilecek Malzeme *</label>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
                                    <div style={{ ...inputStyle, minHeight: '20px', color: selectedItemObj ? '#1e293b' : '#64748b' }}>
                                        {selectedItemObj
                                            ? `${selectedItemObj.code} - ${selectedItemObj.name} (${selectedItemObj.unit})`
                                            : 'Malzeme seçilmedi'}
                                    </div>
                                    <button type="button" onClick={() => setIsItemPickerOpen(true)} style={{ padding: '8px 12px', border: '1px solid #2563eb', borderRadius: '6px', backgroundColor: '#eff6ff', color: '#1d4ed8', cursor: 'pointer', fontWeight: '600' }}>
                                        Malzeme Seç
                                    </button>
                                </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', fontSize: '13px', color: '#0369a1' }}>
                                <span>Kaynak Stok: <strong>{stocksAreCurrent ? warehouseStocks.source : '—'} {selectedItemObj?.unit || ''}</strong></span>
                                <span>Hedef Stok: <strong>{stocksAreCurrent ? warehouseStocks.target : '—'} {selectedItemObj?.unit || ''}</strong></span>
                            </div>
                            {stockError && <div style={{ color: '#991b1b', fontSize: '12px' }}>{stockError}</div>}

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Transfer Miktarı *</label>
                                    <input type="number" step="0.01" min="0.01" placeholder="Örn: 5" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })} required style={inputStyle} />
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
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Açıklama</label>
                                <input type="text" placeholder="Örn: Şantiye sevkiyatı" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} style={inputStyle} />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                                <ActionButton action="cancel" variant="secondary" onClick={() => { setIsModalOpen(false); setIsItemPickerOpen(false); }}>
                                    İptal ({shortcutMap.CLOSE_MODAL})
                                </ActionButton>
                                <button type="submit" style={{ padding: '9px 22px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    Tamam ({shortcutMap.SAVE_RECORD})
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {isItemPickerOpen && isModalOpen && (
                <div className="hys-full-page-editor">
                    <section role="dialog" aria-modal="true" aria-labelledby="warehouse-item-picker-title" style={{ width: 'min(760px, 96vw)', maxHeight: '88vh', overflow: 'auto', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '22px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', textAlign: 'left' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '14px' }}>
                            <div>
                                <h2 id="warehouse-item-picker-title" style={{ margin: 0, fontSize: '18px' }}>Malzeme Listesi</h2>
                                <div style={{ marginTop: '4px', color: '#64748b', fontSize: '12px' }}>
                                    Kaynak depoda hareket kaydı bulunan malzemeler · {itemTotalCount} kayıt
                                </div>
                            </div>
                            <button type="button" onClick={() => setIsItemPickerOpen(false)} aria-label="Malzeme listesini kapat" style={{ border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff', padding: '6px 10px', cursor: 'pointer' }}>Kapat</button>
                        </div>

                        <input
                            type="search"
                            autoFocus
                            placeholder="Malzeme kodu veya adı ara..."
                            value={itemSearch}
                            onChange={(event) => {
                                setItemSearch(event.target.value);
                                setItemPage(1);
                                setItemPageData([]);
                                setItemPickerLoading(true);
                            }}
                            style={{ ...inputStyle, marginBottom: '12px' }}
                        />

                        {itemPickerError && <div role="alert" style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{itemPickerError}</div>}
                        <div style={{ minHeight: '120px', border: '1px solid #cbd5e1', borderRadius: '6px', overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                                <thead>
                                    <tr style={{ backgroundColor: '#f1f5f9' }}>
                                        <th style={{ padding: '9px' }}>Kod</th>
                                        <th style={{ padding: '9px' }}>Malzeme</th>
                                        <th style={{ padding: '9px' }}>Birim</th>
                                        <th style={{ padding: '9px', textAlign: 'right' }}>Kaynak Stok</th>
                                        <th style={{ padding: '9px' }} />
                                    </tr>
                                </thead>
                                <tbody>
                                    {itemPickerLoading ? (
                                        <tr><td colSpan={5} style={{ padding: '22px', textAlign: 'center', color: '#64748b' }}>Malzemeler yükleniyor...</td></tr>
                                    ) : itemPageData.length === 0 ? (
                                        <tr><td colSpan={5} style={{ padding: '22px', textAlign: 'center', color: '#64748b' }}>
                                            {itemSearch.trim() ? 'Arama kriterine uygun malzeme bulunamadı.' : 'Bu depoda hareket kaydı bulunan malzeme yok.'}
                                        </td></tr>
                                    ) : itemPageData.map((item) => (
                                        <tr key={item.id} onDoubleClick={() => handleSelectItem(item)} style={{ borderTop: '1px solid #e2e8f0' }}>
                                            <td style={{ padding: '9px' }}>{item.code}</td>
                                            <td style={{ padding: '9px' }}>{item.name}</td>
                                            <td style={{ padding: '9px' }}>{item.unit}</td>
                                            <td style={{ padding: '9px', textAlign: 'right' }}>{item.currentStock}</td>
                                            <td style={{ padding: '6px', textAlign: 'right' }}>
                                                <button type="button" onClick={() => handleSelectItem(item)} style={{ padding: '6px 11px', border: 'none', borderRadius: '5px', backgroundColor: '#2563eb', color: '#ffffff', cursor: 'pointer' }}>Seç</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '13px', color: '#475569' }}>
                            <span>Sayfa {itemTotalPages ? itemPage : 0} / {itemTotalPages}</span>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button type="button" disabled={itemPage <= 1 || itemPickerLoading} onClick={() => { setItemPageData([]); setItemPickerLoading(true); setItemPage((current) => current - 1); }} style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: '5px', backgroundColor: '#ffffff', cursor: 'pointer' }}>Önceki</button>
                                <button type="button" disabled={itemPage >= itemTotalPages || itemPickerLoading} onClick={() => { setItemPageData([]); setItemPickerLoading(true); setItemPage((current) => current + 1); }} style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: '5px', backgroundColor: '#ffffff', cursor: 'pointer' }}>Sonraki</button>
                            </div>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}

export default WarehouseTransfersPage;
