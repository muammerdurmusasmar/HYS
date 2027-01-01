import { apiFetch, getApiErrorMessage, readApiError, readApiJson } from '../apiClient';
import { useCallback, useEffect, useRef, useState } from 'react';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useColumnLayout from '../hooks/useColumnLayout';
import ExcelExportButton from '../components/ExcelExportButton';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTableGrouping from '../hooks/useTableGrouping';
import ActionButton from '../components/ActionButton';
import PageFilterView, { PageFilterGroup } from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import { INVENTORY_OPERATION_TYPE_OPTIONS } from '../data/menuRegistry';
import {
    buildWarehouseItemSearchUrl,
    createWarehouseTransferItemSelection,
    WAREHOUSE_ITEM_PAGE_SIZE,
} from '../utils/warehouseTransferItemPicker';

const MOVEMENTS_URL = 'https://localhost:7027/api/itemmovements';
const TRANSFER_POST_URL = 'https://localhost:7027/api/itemmovements/transfer';
const BALANCES_URL = 'https://localhost:7027/api/itemmovements/balances';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const ITEMS_URL = 'https://localhost:7027/api/items';
const WAREHOUSE_ITEMS_URL = 'https://localhost:7027/api/items/warehouse-stock';
const PAGED_ITEMS_URL = 'https://localhost:7027/api/items/paged';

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
const emptyMovementLine = (itemId = '') => ({ itemId, quantity: '', unitPrice: 0 });

const MOVEMENT_COLUMNS = [
    { key: 'id', label: 'ID', filterKey: 'id', placeholder: 'Ara', cell: (m) => m.id },
    { key: 'documentNo', label: 'Fiş No', filterKey: 'documentNo', placeholder: 'İçerir...', cell: (m) => m.documentNo },
    { key: 'movementDate', label: 'Tarih', filterKey: 'date', placeholder: 'YYYY-AA-GG', cell: (m) => String(m.movementDate || '').slice(0, 10) },
    { key: 'movementType', label: 'Hareket Türü', filterKey: 'type', placeholder: 'Giriş/Çıkış/Transfer', cell: (m) => m.operationLabel || (m.movementType === 1 ? '+ Stok Girişi' : '- Stok Çıkışı') },
    { key: 'warehouseFrom', label: 'Çıkış Ambarı', filterKey: 'warehouseFrom', placeholder: 'İçerir...', cell: (m) => m.fromWarehouseCode ? `${m.fromWarehouseCode} - ${m.fromWarehouseName}` : '-' },
    { key: 'warehouseTo', label: 'Giriş Ambarı', filterKey: 'warehouseTo', placeholder: 'İçerir...', cell: (m) => m.toWarehouseCode ? `${m.toWarehouseCode} - ${m.toWarehouseName}` : '-' },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (m) => `${m.itemCode} - ${m.itemName}` },
    { key: 'quantity', label: 'Miktar', filterKey: 'quantity', placeholder: 'Ara', cell: (m) => `${m.quantity} ${m.itemUnit}` },
    { key: 'unitPrice', label: 'Birim Fiyat', filterKey: 'unitPrice', placeholder: 'Ara', cell: (m) => Number(m.unitPrice).toFixed(2) },
    { key: 'totalAmount', label: 'Tutar', cell: (m) => Number(m.totalAmount).toFixed(2) },
    { key: 'sourceType', label: 'Kaynak', filterKey: 'source', placeholder: 'İçerir...', cell: (m) => SOURCE_LABELS[m.sourceType] || m.sourceType },
    { key: 'description', label: 'Açıklama', filterKey: 'description', placeholder: 'İçerir...', cell: (m) => m.description || '-' },
];

const BALANCE_COLUMNS = [
    { key: 'warehouse', label: 'Depo', filterKey: 'warehouse', placeholder: 'İçerir...', cell: (b) => `${b.warehouseCode} - ${b.warehouseName}` },
    { key: 'item', label: 'Malzeme', filterKey: 'item', placeholder: 'İçerir...', cell: (b) => `${b.itemCode} - ${b.itemName}` },
    { key: 'itemUnit', label: 'Birim', filterKey: 'unit', placeholder: 'Birim...', cell: (b) => b.itemUnit },
    { key: 'totalIn', label: 'Toplam Giriş', cell: (b) => `+${b.totalIn}` },
    { key: 'totalOut', label: 'Toplam Çıkış', cell: (b) => `-${b.totalOut}` },
    { key: 'currentStock', label: 'Mevcut Stok', cell: (b) => b.currentStock },
    { key: 'minimumStockLevel', label: 'Kritik Sınır', cell: (b) => b.minimumStockLevel },
    { key: 'status', label: 'Durum', filterKey: 'status', placeholder: 'Kritik/Normal', cell: (b) => b.isBelowMinimum ? 'Kritik Stok' : 'Normal' },
];
const MOVEMENT_COLUMN_KEYS = MOVEMENT_COLUMNS.map((column) => column.key);
const BALANCE_COLUMN_KEYS = BALANCE_COLUMNS.map((column) => column.key);

function ItemMovementsPage({ shortcutMap, isShortcutModalOpen, initialEditMovementId, initialEditDocumentNo, onClearPendingEdit }) {
    const [viewMode, setViewMode] = useState('movements');
    const [movements, setMovements] = useState([]);
    const [balances, setBalances] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [items, setItems] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    // Sıralama & Sayfalama (Hareketler ve Bakiyeler için ayrı ayrı)
    const [movSort, setMovSort] = useState({ key: 'movementDate', direction: 'desc' });
    const [movPage, setMovPage] = useState(1);
    const [movPageSize, setMovPageSize] = useState(50);
    const [movMeta, setMovMeta] = useState({ totalCount: 0, page: 1, pageSize: 50, totalPages: 1 });
    const movementLayout = useColumnLayout('item-movements', MOVEMENT_COLUMN_KEYS);
    const movementGrouping = useTableGrouping('item-movements', MOVEMENT_COLUMN_KEYS);
    const [movementColumnWidths, setMovementColumnWidths] = useTablePreferences('item-movements', {
        id: 65, documentNo: 130, movementDate: 115, movementType: 110, warehouse: 190,
        warehouseFrom: 170, warehouseTo: 170, item: 190, quantity: 110, unitPrice: 115,
        totalAmount: 110, sourceType: 150, description: 190,
    });

    const [balSort, setBalSort] = useState({ key: null, direction: 'asc' });
    const [balPage, setBalPage] = useState(1);
    const [balPageSize, setBalPageSize] = useState(10);
    const balanceLayout = useColumnLayout('stock-balances', BALANCE_COLUMN_KEYS);
    const balanceGrouping = useTableGrouping('stock-balances', BALANCE_COLUMN_KEYS);
    const [balanceColumnWidths, setBalanceColumnWidths] = useTablePreferences('stock-balances', {
        warehouse: 190, item: 190, itemUnit: 90, totalIn: 120, totalOut: 120,
        currentStock: 130, minimumStockLevel: 120, status: 130,
    });

    const [movementFilterDraft, setMovementFilterDraft] = useState({
        dateFrom: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`,
        dateTo: todayStr(),
        warehouseId: '',
        itemId: '',
        movementType: '',
        search: '',
    });
    const [appliedMovementFilters, setAppliedMovementFilters] = useState({
        dateFrom: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`,
        dateTo: todayStr(),
        warehouseId: '',
        itemId: '',
        movementType: '',
        search: '',
    });
    const [isMovementFiltersOpen, setIsMovementFiltersOpen] = useState(false);
    const [isItemPickerOpen, setIsItemPickerOpen] = useState(false);
    const [itemSearch, setItemSearch] = useState('');
    const [itemPage, setItemPage] = useState(1);
    const [itemPageData, setItemPageData] = useState([]);
    const [itemTotalCount, setItemTotalCount] = useState(0);
    const [itemTotalPages, setItemTotalPages] = useState(0);
    const [itemPickerLoading, setItemPickerLoading] = useState(false);
    const [itemPickerError, setItemPickerError] = useState('');
    const [itemPickerLineIndex, setItemPickerLineIndex] = useState(0);

    const [balFilters, setBalFilters] = useState({
        warehouse: '', item: '', unit: '', status: '',
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [detailMovement, setDetailMovement] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [editingDocNo, setEditingDocNo] = useState(null);
    const [editingTransferItemId, setEditingTransferItemId] = useState(null);
    const [formData, setFormData] = useState({
        documentNo: '', movementDate: todayStr(), movementType: 1,
        operationType: 'stock-in', fromWarehouseId: '', toWarehouseId: '',
        warehouseId: '', itemId: '', quantity: '', unitPrice: 0,
        description: '', sourceType: 1, externalReferenceId: '',
    });
    const [movementLines, setMovementLines] = useState([emptyMovementLine()]);

    const [contextMenu, setContextMenu] = useState(null);
    const retryTimerRef = useRef(null);
    const formRef = useRef(null);
    const loadingRef = useRef(true);

    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const activeItems = items.filter((i) => i.isActive);
    const selectedMovement = movements.find((m) => m.id === selectedId);

    const activeWarehousesRef = useRef(activeWarehouses);
    const activeItemsRef = useRef(activeItems);
    useEffect(() => {
        activeWarehousesRef.current = activeWarehouses;
        activeItemsRef.current = activeItems;
    }, [activeWarehouses, activeItems]);

    const openAddModal = useCallback(() => {
        if (!hasPermission('stock-movements.create')) return;
        setError('');
        setModalError('');
        if (activeWarehousesRef.current.length === 0 || activeItemsRef.current.length === 0) {
            setError('Stok hareketi girmek için önce en az 1 aktif Depo ve 1 aktif Malzeme Kartı tanımlamalısın.');
            return;
        }
        setEditingId(null);
        setEditingDocNo(null);
        setEditingTransferItemId(null);
        const defaultWarehouse = activeWarehousesRef.current.find((warehouse) => warehouse.isDefault && warehouse.isActive);
        const defaultItem = activeItemsRef.current.find((item) => item.isDefault && item.isActive);
        const firstWarehouse = defaultWarehouse || activeWarehousesRef.current[0];
        const secondWarehouse = activeWarehousesRef.current.find((warehouse) => warehouse.id !== firstWarehouse?.id) || firstWarehouse;
        setFormData({
            documentNo: '', movementDate: todayStr(), movementType: 1,
            operationType: 'stock-in', fromWarehouseId: firstWarehouse?.id || '', toWarehouseId: secondWarehouse?.id || '',
            warehouseId: firstWarehouse?.id || '', itemId: defaultItem?.id || activeItemsRef.current[0].id,
            quantity: '', unitPrice: 0, description: '', sourceType: 1, externalReferenceId: '',
        });
        setMovementLines([emptyMovementLine(activeItemsRef.current[0]?.id || '')]);
        setItemSearch('');
        setItemPage(1);
        setItemPageData([]);
        setItemTotalCount(0);
        setItemTotalPages(0);
        setItemPickerError('');
        setIsModalOpen(true);
    }, []);

    const openEditModal = useCallback((mov) => {
        if (!mov || !hasPermission('stock-movements.update')) return;
        setError('');
        setModalError('');
        if (String(mov.documentNo || '').startsWith('TRF-')) {
            const transferOut = movements.find((item) => item.documentNo === mov.documentNo && item.itemId === mov.itemId && item.movementType === 2);
            const transferIn = movements.find((item) => item.documentNo === mov.documentNo && item.itemId === mov.itemId && item.movementType === 1);
            setEditingId(null);
            setEditingDocNo(mov.documentNo);
            setEditingTransferItemId(mov.itemId);
            setFormData({
                documentNo: mov.documentNo || '',
                movementDate: String(mov.movementDate || '').slice(0, 10) || todayStr(),
                movementType: 2,
                operationType: 'warehouse-transfer',
                fromWarehouseId: transferOut?.warehouseId || mov.warehouseId,
                toWarehouseId: transferIn?.warehouseId || '',
                warehouseId: transferOut?.warehouseId || mov.warehouseId,
                itemId: mov.itemId,
                quantity: mov.quantity,
                unitPrice: mov.unitPrice ?? 0,
                description: mov.description || '',
                sourceType: mov.sourceType || 1,
                externalReferenceId: mov.externalReferenceId || '',
            });
            setMovementLines([{ itemId: String(mov.itemId), quantity: String(mov.quantity), unitPrice: mov.unitPrice ?? 0 }]);
            setIsModalOpen(true);
            return;
        }
        setEditingId(mov.id);
        setEditingDocNo(null);
        setEditingTransferItemId(null);
        setFormData({
            documentNo: mov.documentNo || '',
            movementDate: String(mov.movementDate || '').slice(0, 10) || todayStr(),
            movementType: mov.movementType || 1,
            operationType: mov.movementType === 2 ? 'stock-out' : 'stock-in',
            fromWarehouseId: '',
            toWarehouseId: '',
            warehouseId: mov.warehouseId,
            itemId: mov.itemId,
            quantity: mov.quantity,
            unitPrice: mov.unitPrice ?? 0,
            description: mov.description || '',
            sourceType: mov.sourceType || 1,
            externalReferenceId: mov.externalReferenceId || '',
        });
        setMovementLines([{ itemId: String(mov.itemId), quantity: String(mov.quantity), unitPrice: mov.unitPrice ?? 0 }]);
        setIsModalOpen(true);
    }, [movements]);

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
                } else if (isMovementFiltersOpen) {
                    e.preventDefault();
                    setMovementFilterDraft({ ...appliedMovementFilters });
                    setIsMovementFiltersOpen(false);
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
                if (!isModalOpen && viewMode === 'movements') {
                    e.preventDefault();
                    if (selectedMovement) {
                        openEditModal(selectedMovement);
                    } else {
                        setError('Düzenlemek için önce tablodan bir hareket satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isItemPickerOpen, isMovementFiltersOpen, isShortcutModalOpen, selectedMovement, contextMenu, shortcutMap, viewMode, activeWarehouses.length, activeItems.length, openAddModal, openEditModal, appliedMovementFilters]);

    const fetchAll = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const movementParams = new URLSearchParams({
                page: String(movPage),
                pageSize: String(movPageSize),
            });
            if (appliedMovementFilters.dateFrom) movementParams.set('dateFrom', appliedMovementFilters.dateFrom);
            if (appliedMovementFilters.dateTo) movementParams.set('dateTo', appliedMovementFilters.dateTo);
            if (appliedMovementFilters.search.trim()) movementParams.set('search', appliedMovementFilters.search.trim());
            if (appliedMovementFilters.warehouseId) movementParams.set('warehouseId', String(appliedMovementFilters.warehouseId));
            if (appliedMovementFilters.itemId) movementParams.set('itemId', String(appliedMovementFilters.itemId));
            if (appliedMovementFilters.movementType === 'warehouse-transfer') movementParams.set('operationType', 'warehouse-transfer');
            else if (appliedMovementFilters.movementType) movementParams.set('movementType', String(appliedMovementFilters.movementType));
            if (movSort?.key) {
                movementParams.set('sortBy', movSort.key);
                movementParams.set('sortDirection', movSort.direction);
            }
            if (initialEditMovementId) movementParams.set('id', String(initialEditMovementId));
            if (initialEditDocumentNo) movementParams.set('documentNo', initialEditDocumentNo);

            const [movRes, balRes, whRes, itRes] = await Promise.all([
                apiFetch(`${MOVEMENTS_URL}?${movementParams.toString()}`),
                apiFetch(BALANCES_URL),
                apiFetch(WAREHOUSES_URL),
                apiFetch(ITEMS_URL),
            ]);

            if (!movRes.ok || !balRes.ok || !whRes.ok || !itRes.ok) {
                throw new Error('Stok verileri alınırken sunucu hatası oluştu.');
            }

            const [movData, balData, whData, itData] = await Promise.all([
                movRes.json(), balRes.json(), whRes.json(), itRes.json(),
            ]);

            setMovements(Array.isArray(movData) ? movData : (movData.items || []));
            if (!Array.isArray(movData)) {
                setMovMeta({
                    totalCount: movData.totalCount || 0,
                    page: movData.page || 1,
                    pageSize: movData.pageSize || movPageSize,
                    totalPages: movData.totalPages || 1,
                });
            }
            setBalances(balData);
            setWarehouses(whData);
            setItems(itData);
            if (initialEditMovementId) {
                const movementRows = Array.isArray(movData) ? movData : (movData.items || []);
                const target = movementRows.find((m) => m.id === initialEditMovementId);
                if (target) {
                    setViewMode('movements');
                    setSelectedId(target.id);
                    openEditModal(target);
                    onClearPendingEdit?.();
                }
            }
            if (initialEditDocumentNo) {
                const movementRows = Array.isArray(movData) ? movData : (movData.items || []);
                const target = movementRows.find((m) => m.documentNo === initialEditDocumentNo);
                if (target) {
                    setViewMode('movements');
                    setSelectedId(target.id);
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

    useEffect(() => {
        loadingRef.current = loading;
    }, [loading]);

    useEffect(() => {
        if (!loadingRef.current) fetchAllRef.current();
    }, [movPage, movPageSize, movSort, appliedMovementFilters]);

    const matchText = (val, filterVal) =>
        String(val ?? '').toLocaleLowerCase('tr-TR').includes(filterVal.trim().toLocaleLowerCase('tr-TR'));

    const handleBalFilter = (field, value) => {
        setBalFilters((prev) => ({ ...prev, [field]: value }));
        setBalPage(1);
    };

    const openItemPicker = (lineIndex = 0) => {
        setItemPickerLineIndex(lineIndex);
        setItemSearch('');
        setItemPage(1);
        setItemPageData([]);
        setItemTotalCount(0);
        setItemTotalPages(0);
        setItemPickerError('');
        setIsItemPickerOpen(true);
    };

    const handleSelectItem = (item) => {
        const selection = createWarehouseTransferItemSelection(item);
        setMovementLines((current) => current.map((line, index) => index === itemPickerLineIndex
            ? { ...line, itemId: selection.itemId }
            : line));
        if (itemPickerLineIndex === 0) setFormData((previous) => ({ ...previous, itemId: selection.itemId }));
        setIsItemPickerOpen(false);
        setItemPickerError('');
    };

    const updateMovementLine = (lineIndex, field, value) => {
        setMovementLines((current) => current.map((line, index) =>
            index === lineIndex ? { ...line, [field]: value } : line
        ));
        if (lineIndex === 0 && (field === 'quantity' || field === 'unitPrice')) {
            setFormData((current) => ({ ...current, [field]: value }));
        }
    };

    useEffect(() => {
        if (!isItemPickerOpen) return undefined;

        const controller = new AbortController();
        const timeout = window.setTimeout(async () => {
            try {
                setItemPickerLoading(true);
                setItemPickerError('');

                const scopedWarehouseId =
                    formData.operationType === 'warehouse-transfer'
                        ? formData.fromWarehouseId
                        : formData.operationType === 'stock-out'
                            ? formData.warehouseId
                            : '';

                let url;
                if (scopedWarehouseId) {
                    url = buildWarehouseItemSearchUrl(WAREHOUSE_ITEMS_URL, {
                        warehouseId: scopedWarehouseId,
                        search: itemSearch,
                        page: itemPage,
                        pageSize: WAREHOUSE_ITEM_PAGE_SIZE,
                    });
                } else {
                    const params = new URLSearchParams({
                        search: itemSearch.trim(),
                        page: String(itemPage),
                        pageSize: String(WAREHOUSE_ITEM_PAGE_SIZE),
                    });
                    url = `${PAGED_ITEMS_URL}?${params.toString()}`;
                }

                const response = await apiFetch(url, { signal: controller.signal });
                if (!response.ok) throw new Error('Malzeme listesi alınırken sunucu hatası oluştu.');
                const result = await response.json();
                setItemPageData(result.items || []);
                setItemTotalCount(result.totalCount || 0);
                setItemTotalPages(result.totalPages || 0);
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
    }, [isItemPickerOpen, formData.operationType, formData.fromWarehouseId, formData.warehouseId, itemSearch, itemPage]);

    const sortedMovements = movements;
    const movPaging = {
        pagedRows: movements,
        safePage: movMeta.page,
        totalPages: Math.max(1, movMeta.totalPages),
        totalCount: movMeta.totalCount,
        safeSize: movMeta.pageSize,
    };

    const filteredBalances = balances.filter((b) => {
        const warehouseText = `${b.warehouseCode} - ${b.warehouseName}`;
        const itemText = `${b.itemCode} - ${b.itemName}`;
        const statusText = b.isBelowMinimum ? 'Kritik Stok' : 'Normal';

        return (
            matchText(warehouseText, balFilters.warehouse) &&
            matchText(itemText, balFilters.item) &&
            matchText(b.itemUnit, balFilters.unit) &&
            matchText(statusText, balFilters.status)
        );
    });

    const sortedBalances = sortRows(filteredBalances, balSort, (row, key) => {
        if (key === 'warehouse') return `${row.warehouseCode} - ${row.warehouseName}`;
        if (key === 'item') return `${row.itemCode} - ${row.itemName}`;
        if (key === 'status') return row.isBelowMinimum ? 'Kritik Stok' : 'Normal';
        return row[key];
    });

    const balPaging = paginateRows(sortedBalances, balPage, balPageSize);

    const handleRowContextMenu = (e, mov) => {
        e.preventDefault();
        setSelectedId(mov.id);
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, mov });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setModalError('');

        if (formData.operationType === 'warehouse-transfer' && editingDocNo) {
            const payload = {
                documentNo: formData.documentNo.trim() || null,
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
                const url = editingDocNo
                    ? `${TRANSFER_POST_URL}/${encodeURIComponent(editingDocNo)}/${editingTransferItemId}`
                    : TRANSFER_POST_URL;
                const response = await apiFetch(url, {
                    method: editingDocNo ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                if (!response.ok) {
                    throw new Error(await readApiError(response, 'Depo transferi kaydedilemedi.'));
                }
                setIsModalOpen(false);
                await fetchAll();
            } catch (err) {
                setModalError(err.message);
            }
            return;
        }

        if (editingId === null && editingDocNo === null) {
            const lines = movementLines
                .filter((line) => line.itemId && Number(line.quantity) > 0)
                .map((line) => ({
                    itemId: Number(line.itemId),
                    quantity: Number(line.quantity),
                    unitPrice: Number(line.unitPrice) || 0,
                }));
            if (lines.length !== movementLines.length || lines.length === 0) {
                setModalError('Her malzeme satırında malzeme seçip sıfırdan büyük miktar girin.');
                return;
            }

            const payload = {
                documentNo: formData.documentNo.trim() || null,
                movementDate: new Date(formData.movementDate).toISOString(),
                operationType: formData.operationType,
                movementType: Number(formData.movementType),
                warehouseId: Number(formData.warehouseId),
                fromWarehouseId: Number(formData.fromWarehouseId),
                toWarehouseId: Number(formData.toWarehouseId),
                description: formData.description.trim() || null,
                sourceType: Number(formData.sourceType),
                externalReferenceId: formData.externalReferenceId.trim() || null,
                lines,
            };
            try {
                const response = await apiFetch(`${MOVEMENTS_URL}/batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const result = await readApiJson(response, 'Stok hareketi kaydedilemedi.');
                if (!response.ok) throw new Error(getApiErrorMessage(result, 'Stok hareketi kaydedilemedi.'));
                setIsModalOpen(false);
                await fetchAll();
            } catch (err) {
                setModalError(err.message);
            }
            return;
        }

        const payload = {
            documentNo: formData.documentNo.trim(),
            movementDate: new Date(formData.movementDate).toISOString(),
            movementType: Number(formData.movementType),
            warehouseId: Number(formData.warehouseId),
            itemId: Number(formData.itemId),
            quantity: Number(formData.quantity),
            unitPrice: Number(formData.unitPrice) || 0,
            description: formData.description.trim() || null,
            sourceType: Number(formData.sourceType),
            externalReferenceId: formData.externalReferenceId.trim() || null,
        };

        try {
            const isEdit = editingId !== null;
            const url = isEdit ? `${MOVEMENTS_URL}/${editingId}` : MOVEMENTS_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await apiFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(await readApiError(response, 'Stok hareketi kaydedilemedi.'));
            }

            setIsModalOpen(false);
            await fetchAll();
        } catch (err) {
            setModalError(err.message);
        }
    };

    const visibleMovementColumns = movementLayout.visibleColumns
        .map((key) => MOVEMENT_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const visibleBalanceColumns = balanceLayout.visibleColumns
        .map((key) => BALANCE_COLUMNS.find((column) => column.key === key))
        .filter(Boolean);
    const movementTableRows = movementGrouping.groupKeys.length > 0 ? sortedMovements : movPaging.pagedRows;
    const balanceTableRows = balanceGrouping.groupKeys.length > 0 ? sortedBalances : balPaging.pagedRows;
    const totalMovementWidth = visibleMovementColumns.reduce((sum, column) => sum + (movementColumnWidths[column.key] ?? 120), 0);
    const totalBalanceWidth = visibleBalanceColumns.reduce((sum, column) => sum + (balanceColumnWidths[column.key] ?? 120), 0);
    const activeExportColumns = viewMode === 'movements' ? visibleMovementColumns : visibleBalanceColumns;
    const activeExportWidths = viewMode === 'movements' ? movementColumnWidths : balanceColumnWidths;
    const resizeColumn = (event, key, widths, setWidths) => {
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = widths[key] ?? 120;
        const handleMove = (moveEvent) => setWidths((current) => ({ ...current, [key]: Math.max(70, startWidth + moveEvent.clientX - startX) }));
        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };
    const renderTableActions = () => (
        <div className="hys-table-actions" role="toolbar" aria-label="Stok tablosu işlemleri">
            <ActionButton action="add" onClick={openAddModal} disabled={!hasPermission('stock-movements.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
            {viewMode === 'movements' && (
                <ActionButton action="edit" variant="edit" onClick={() => openEditModal(selectedMovement)} disabled={!selectedMovement || !hasPermission('stock-movements.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
            )}
            {viewMode === 'movements' && (
                <ActionButton action="detail" variant="secondary" onClick={() => setDetailMovement(selectedMovement)} disabled={!selectedMovement}>Detay</ActionButton>
            )}
            <span className="hys-table-actions__hint">
                Kısayollar: {shortcutMap.NEW_RECORD} (Yeni) · {shortcutMap.EDIT_RECORD} / Çift Tık / Sağ Tık (Düzenle) · {shortcutMap.SAVE_RECORD} (Kaydet) · {shortcutMap.CLOSE_MODAL} (Kapat)
            </span>
        </div>
    );

    if (isMovementFiltersOpen) {
        const clearFilters = () => {
            if (viewMode === 'movements') {
                const cleared = { dateFrom: '', dateTo: '', warehouseId: '', itemId: '', movementType: '', search: '' };
                setMovementFilterDraft(cleared);
                setAppliedMovementFilters(cleared);
                setMovPage(1);
            } else {
                setBalFilters({ warehouse: '', item: '', unit: '', status: '' });
                setBalPage(1);
            }
        };
        const applyFilters = () => {
            if (viewMode === 'movements') {
                setAppliedMovementFilters({ ...movementFilterDraft });
                setMovPage(1);
            }
            setIsMovementFiltersOpen(false);
        };
        return (
            <PageFilterView title={viewMode === 'movements' ? 'Stok Hareketleri' : 'Canlı Stok Bakiyesi'} onApply={applyFilters} onClear={clearFilters}>
                {viewMode === 'movements' ? (
                    <>
                        <PageFilterGroup title="Tarih aralığı">
                            <label className="hys-page-filter-field">Başlangıç Tarihi<input type="date" value={movementFilterDraft.dateFrom} onChange={(event) => setMovementFilterDraft((draft) => ({ ...draft, dateFrom: event.target.value }))} /></label>
                            <label className="hys-page-filter-field">Bitiş Tarihi<input type="date" value={movementFilterDraft.dateTo} onChange={(event) => setMovementFilterDraft((draft) => ({ ...draft, dateTo: event.target.value }))} /></label>
                        </PageFilterGroup>
                        <PageFilterGroup title="Depo ve malzeme">
                            <label className="hys-page-filter-field">Depo<ExistingDataSelect value={movementFilterDraft.warehouseId} options={getExistingDataOptions(warehouses, (warehouse) => warehouse.id, (warehouse) => `${warehouse.code} - ${warehouse.name}`)} onChange={(value) => setMovementFilterDraft((draft) => ({ ...draft, warehouseId: value }))} /></label>
                            <label className="hys-page-filter-field">Malzeme<ExistingDataSelect value={movementFilterDraft.itemId} options={getExistingDataOptions(items, (item) => item.id, (item) => `${item.code} - ${item.name}`)} onChange={(value) => setMovementFilterDraft((draft) => ({ ...draft, itemId: value }))} /></label>
                        </PageFilterGroup>
                        <PageFilterGroup title="Hareket bilgileri">
                            <label className="hys-page-filter-field">Hareket Türü<ExistingDataSelect value={movementFilterDraft.movementType} options={getExistingDataOptions(INVENTORY_OPERATION_TYPE_OPTIONS, (option) => option.value, (option) => option.label)} onChange={(value) => setMovementFilterDraft((draft) => ({ ...draft, movementType: value }))} /></label>
                            <label className="hys-page-filter-field">Fiş / Belge / Açıklama<input value={movementFilterDraft.search} onChange={(event) => setMovementFilterDraft((draft) => ({ ...draft, search: event.target.value }))} placeholder="Ara..." /></label>
                        </PageFilterGroup>
                    </>
                ) : (
                    <PageFilterGroup title="Depo ve stok durumu">
                        {BALANCE_COLUMNS.filter((column) => column.filterKey).map((column) => (
                            <label className="hys-page-filter-field" key={column.filterKey}>
                                {column.label}
                                <ExistingDataSelect
                                    value={balFilters[column.filterKey]}
                                    options={getExistingDataOptions(balances, (balance) => column.cell(balance))}
                                    onChange={(value) => handleBalFilter(column.filterKey, value)}
                                />
                            </label>
                        ))}
                    </PageFilterGroup>
                )}
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '20px' }}>Stok Hareketleri & Canlı Bakiye</h2>

                    <div style={{ display: 'flex', gap: '6px', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
                        <button
                            type="button"
                            onClick={() => setViewMode('movements')}
                            style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', fontWeight: '600', fontSize: '13px', cursor: 'pointer', backgroundColor: viewMode === 'movements' ? '#2563eb' : 'transparent', color: viewMode === 'movements' ? '#ffffff' : '#475569' }}
                        >
                            🔄 Hareket Fişleri ({movements.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('balances')}
                            style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', fontWeight: '600', fontSize: '13px', cursor: 'pointer', backgroundColor: viewMode === 'balances' ? '#0f766e' : 'transparent', color: viewMode === 'balances' ? '#ffffff' : '#475569' }}
                        >
                            📊 Canlı Stok Bakiyesi ({balances.length})
                        </button>
                        {viewMode === 'movements' ? (
                            <ColumnVisibilityMenu
                                columns={MOVEMENT_COLUMNS}
                                hiddenColumns={movementLayout.hiddenColumns}
                                setHiddenColumns={movementLayout.setHiddenColumns}
                                draggedColumn={movementLayout.draggedColumn}
                                setDraggedColumn={movementLayout.setDraggedColumn}
                            />
                        ) : (
                            <ColumnVisibilityMenu
                                columns={BALANCE_COLUMNS}
                                hiddenColumns={balanceLayout.hiddenColumns}
                                setHiddenColumns={balanceLayout.setHiddenColumns}
                                draggedColumn={balanceLayout.draggedColumn}
                                setDraggedColumn={balanceLayout.setDraggedColumn}
                            />
                        )}
                    </div>
                </div>

                <PageViewTabs activeView="list" onChange={(view) => {
                    if (view === 'filters') {
                        if (viewMode === 'movements') setMovementFilterDraft({ ...appliedMovementFilters });
                        setIsMovementFiltersOpen(true);
                    }
                }} />

                <ExcelExportButton
                    permissionModule="stock-movements"
                    rows={viewMode === 'movements' ? sortedMovements : sortedBalances}
                    columnWidths={activeExportWidths}
                    fileName={viewMode === 'movements' ? 'Stok_Hareketleri' : 'Canli_Stok_Bakiyesi'}
                    sheetName={viewMode === 'movements' ? 'Hareketler' : 'Bakiyeler'}
                    columns={activeExportColumns.map((column) => ({
                        key: column.key,
                        header: column.label,
                        value: column.cell,
                    }))}
                />

                <ListToolbarCount>
                    {viewMode === 'movements' ? (
                        <span>Filtrelenen: <strong>{movPaging.totalCount}</strong> / Toplam: <strong>{movements.length}</strong></span>
                    ) : (
                        <span>Filtrelenen: <strong>{balPaging.totalCount}</strong> / Toplam: <strong>{balances.length}</strong></span>
                    )}
                </ListToolbarCount>
            </div>


            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Stok verileri yükleniyor...</p>
            ) : viewMode === 'movements' ? (
                <>
                    {renderTableActions()}
                    <ColumnGroupingBar columns={MOVEMENT_COLUMNS} groupKeys={movementGrouping.groupKeys} setGroupKeys={movementGrouping.setGroupKeys} permissionModule="stock-movements" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalMovementWidth}px`, minWidth: `${totalMovementWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                            <colgroup>
                                {visibleMovementColumns.map((column) => <col key={column.key} style={{ width: `${movementColumnWidths[column.key] ?? 120}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleMovementColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={movSort}
                                            onSort={(key, event) => setMovSort((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key, movementColumnWidths, setMovementColumnWidths)}
                                            onColumnDragStart={movementLayout.setDraggedColumn} onColumnDrop={movementLayout.moveColumn}
                                            style={{ width: `${movementColumnWidths[column.key] ?? 120}px` }} />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {movementTableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleMovementColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {movements.length === 0
                                                ? `Henüz stok hareketi yok. Tablonun üzerindeki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun hareket bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={movementTableRows}
                                        groupKeys={movementGrouping.groupKeys}
                                        columns={MOVEMENT_COLUMNS}
                                        getGroupValue={(row, key) => MOVEMENT_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleMovementColumns.length}
                                        renderRow={(m) => {
                                        const isSelected = m.id === selectedId;
                                        const isIn = m.movementType === 1;
                                        return (
                                            <tr
                                                key={m.id}
                                                onClick={() => { setSelectedId(m.id); setError(''); }}
                                                onDoubleClick={() => openEditModal(m)}
                                                onContextMenu={(e) => handleRowContextMenu(e, m)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                            >
                                                {visibleMovementColumns.map((column) => (
                                                    <td key={column.key} style={{ padding: '9px', fontWeight: ['documentNo', 'quantity'].includes(column.key) ? '600' : 'normal' }}>
                                                        {column.key === 'movementType' ? (
                                                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: isIn ? '#dcfce7' : '#fee2e2', color: isIn ? '#166534' : '#991b1b' }}>{column.cell(m)}</span>
                                                        ) : column.cell(m)}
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

                    {movementGrouping.groupKeys.length === 0 && <PaginationBar
                        page={movPaging.safePage}
                        totalPages={movPaging.totalPages}
                        totalCount={movPaging.totalCount}
                        pageSize={movPaging.safeSize}
                        onPageChange={setMovPage}
                        onPageSizeChange={setMovPageSize}
                    />}
                </>
            ) : (
                <>
                    {renderTableActions()}
                    <ColumnGroupingBar columns={BALANCE_COLUMNS} groupKeys={balanceGrouping.groupKeys} setGroupKeys={balanceGrouping.setGroupKeys} permissionModule="stock-movements" />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalBalanceWidth}px`, minWidth: `${totalBalanceWidth}px`, tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>
                                {visibleBalanceColumns.map((column) => <col key={column.key} style={{ width: `${balanceColumnWidths[column.key] ?? 120}px` }} />)}
                            </colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleBalanceColumns.map((column) => (
                                        <SortableTh key={column.key} label={column.label} sortKey={column.key} sortConfig={balSort}
                                            onSort={(key, event) => setBalSort((previous) => toggleSort(previous, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key, balanceColumnWidths, setBalanceColumnWidths)}
                                            onColumnDragStart={balanceLayout.setDraggedColumn} onColumnDrop={balanceLayout.moveColumn}
                                            style={{ width: `${balanceColumnWidths[column.key] ?? 120}px` }} />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {balanceTableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={Math.max(1, visibleBalanceColumns.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            Henüz stok bakiyesi oluşmadı. Önce bir stok giriş hareketi ekle.
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={balanceTableRows}
                                        groupKeys={balanceGrouping.groupKeys}
                                        columns={BALANCE_COLUMNS}
                                        getGroupValue={(row, key) => BALANCE_COLUMNS.find((column) => column.key === key)?.cell(row)}
                                        colSpan={visibleBalanceColumns.length}
                                        renderRow={(b) => (
                                        <tr key={`${b.warehouseId}-${b.itemId}`} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: b.isBelowMinimum ? '#fffbeb' : '#ffffff' }}>
                                            {visibleBalanceColumns.map((column) => (
                                                <td key={column.key} style={{ padding: '10px', fontWeight: ['warehouse', 'currentStock'].includes(column.key) ? '700' : 'normal', fontSize: column.key === 'currentStock' ? '15px' : undefined, color: column.key === 'totalIn' ? '#166534' : column.key === 'totalOut' ? '#991b1b' : column.key === 'minimumStockLevel' ? '#64748b' : undefined }}>
                                                    {column.key === 'status' ? <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', backgroundColor: b.isBelowMinimum ? '#fee2e2' : '#dcfce7', color: b.isBelowMinimum ? '#991b1b' : '#166534' }}> {b.isBelowMinimum ? '⚠ ' : ''}{column.cell(b)}</span> : column.cell(b)}
                                                </td>
                                            ))}
                                        </tr>
                                    )}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>

                    {balanceGrouping.groupKeys.length === 0 && <PaginationBar
                        page={balPaging.safePage}
                        totalPages={balPaging.totalPages}
                        totalCount={balPaging.totalCount}
                        pageSize={balPaging.safeSize}
                        onPageChange={setBalPage}
                        onPageSizeChange={setBalPageSize}
                    />}
                </>
            )}

            {contextMenu && (
                <div style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, minWidth: '200px', overflow: 'hidden', textAlign: 'left' }}>
                    <ActionButton action="edit" variant="secondary" disabled={!hasPermission('stock-movements.update')} onClick={() => openEditModal(contextMenu.mov)} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Düzenle ({contextMenu.mov.documentNo}) - {shortcutMap.EDIT_RECORD}</ActionButton>
                    <ActionButton action="detail" variant="secondary" onClick={() => { setDetailMovement(contextMenu.mov); setContextMenu(null); }} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Detay</ActionButton>
                    <ActionButton action="add" variant="secondary" disabled={!hasPermission('stock-movements.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Yeni Hareket Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                </div>
            )}

            {isItemPickerOpen && (
                <div className="hys-full-page-editor hys-full-page-editor--topmost">
                    <section role="dialog" aria-modal="true" aria-labelledby="movement-item-picker-title" style={{ width: 'min(760px, 96vw)', maxHeight: '88vh', overflow: 'auto', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '22px', boxShadow: '0 12px 32px rgba(15,23,42,0.25)', textAlign: 'left' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '14px' }}>
                            <div>
                                <h2 id="movement-item-picker-title" style={{ margin: 0, fontSize: '18px' }}>Malzeme Listesi</h2>
                                <div style={{ marginTop: '4px', color: '#64748b', fontSize: '12px' }}>{itemTotalCount} kayıt</div>
                            </div>
                            <button type="button" onClick={() => setIsItemPickerOpen(false)} aria-label="Malzeme listesini kapat" style={{ border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff', padding: '6px 10px', cursor: 'pointer' }}>Kapat</button>
                        </div>
                        <input type="search" autoFocus placeholder="Malzeme kodu veya adı ara..." value={itemSearch} onChange={(event) => {
                            setItemSearch(event.target.value);
                            setItemPage(1);
                            setItemPageData([]);
                            setItemPickerLoading(true);
                        }} style={{ ...inputStyle, marginBottom: '12px' }} />
                        {itemPickerError && <div role="alert" style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{itemPickerError}</div>}
                        <div style={{ minHeight: '120px', border: '1px solid #cbd5e1', borderRadius: '6px', overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                                <thead><tr style={{ backgroundColor: '#f1f5f9' }}><th style={{ padding: '9px' }}>Kod</th><th style={{ padding: '9px' }}>Malzeme</th><th style={{ padding: '9px' }}>Birim</th><th style={{ padding: '9px' }} /></tr></thead>
                                <tbody>
                                    {itemPickerLoading ? (
                                        <tr><td colSpan={4} style={{ padding: '22px', textAlign: 'center', color: '#64748b' }}>Malzemeler yükleniyor...</td></tr>
                                    ) : itemPageData.length === 0 ? (
                                        <tr><td colSpan={4} style={{ padding: '22px', textAlign: 'center', color: '#64748b' }}>Arama kriterine uygun malzeme bulunamadı.</td></tr>
                                    ) : itemPageData.map((item) => (
                                        <tr key={item.id} onDoubleClick={() => handleSelectItem(item)} style={{ borderTop: '1px solid #e2e8f0' }}>
                                            <td style={{ padding: '9px' }}>{item.code}</td>
                                            <td style={{ padding: '9px' }}>{item.name}</td>
                                            <td style={{ padding: '9px' }}>{item.unit}</td>
                                            <td style={{ padding: '6px', textAlign: 'right' }}><button type="button" onClick={() => handleSelectItem(item)} style={{ padding: '6px 11px', border: 'none', borderRadius: '5px', backgroundColor: '#2563eb', color: '#ffffff', cursor: 'pointer' }}>Seç</button></td>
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

            {detailMovement && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(620px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '14px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>Malzeme Hareket Detayı</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 18px', fontSize: '13px' }}>
                            <strong>Fiş No: <span style={{ fontWeight: 'normal' }}>{detailMovement.documentNo || '-'}</span></strong>
                            <strong>Tarih: <span style={{ fontWeight: 'normal' }}>{String(detailMovement.movementDate || '').slice(0, 10)}</span></strong>
                            <strong>Hareket Türü: <span style={{ fontWeight: 'normal' }}>{detailMovement.operationLabel || '-'}</span></strong>
                            <strong>Malzeme: <span style={{ fontWeight: 'normal' }}>{detailMovement.itemCode} - {detailMovement.itemName}</span></strong>
                            <strong>Çıkış Ambarı: <span style={{ fontWeight: 'normal' }}>{detailMovement.fromWarehouseCode ? `${detailMovement.fromWarehouseCode} - ${detailMovement.fromWarehouseName}` : '-'}</span></strong>
                            <strong>Giriş Ambarı: <span style={{ fontWeight: 'normal' }}>{detailMovement.toWarehouseCode ? `${detailMovement.toWarehouseCode} - ${detailMovement.toWarehouseName}` : '-'}</span></strong>
                            <strong>Miktar: <span style={{ fontWeight: 'normal' }}>{detailMovement.quantity} {detailMovement.itemUnit}</span></strong>
                            <strong>Birim Fiyat: <span style={{ fontWeight: 'normal' }}>{Number(detailMovement.unitPrice).toFixed(2)}</span></strong>
                            <strong>Tutar: <span style={{ fontWeight: 'normal' }}>{Number(detailMovement.totalAmount).toFixed(2)}</span></strong>
                            <strong>Kaynak: <span style={{ fontWeight: 'normal' }}>{SOURCE_LABELS[detailMovement.sourceType] || detailMovement.sourceType}</span></strong>
                            <strong style={{ gridColumn: '1 / -1' }}>Açıklama: <span style={{ fontWeight: 'normal' }}>{detailMovement.description || '-'}</span></strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <ActionButton action="cancel" variant="secondary" onClick={() => setDetailMovement(null)}>Vazgeç ({shortcutMap.CLOSE_MODAL})</ActionButton>
                        </div>
                    </div>
                </div>
            )}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(540px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '14px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Stok Hareketi Düzenle (ID: ${editingId})` : 'Yeni Stok Hareketi'}
                        </h2>

                        {modalError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px', fontWeight: '600' }}>
                                {modalError}
                            </div>
                        )}

                        <form ref={formRef} onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>İşlem Türü *</label>
                                    <select
                                        autoFocus
                                        value={formData.operationType || (formData.movementType === 2 ? 'stock-out' : 'stock-in')}
                                        onChange={(e) => {
                                            const option = INVENTORY_OPERATION_TYPE_OPTIONS.find((item) => item.key === e.target.value);
                                            if (!option) return;
                                            setFormData({
                                                ...formData,
                                                operationType: option.key,
                                                movementType: typeof option.value === 'number' ? option.value : formData.movementType,
                                            });
                                        }}
                                        style={inputStyle}
                                    >
                                        {INVENTORY_OPERATION_TYPE_OPTIONS.map((option) => (
                                            <option key={option.key} value={option.key}>{option.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>İşlem Tarihi *</label>
                                    <input type="date" value={formData.movementDate} onChange={(e) => setFormData({ ...formData, movementDate: e.target.value })} required style={inputStyle} />
                                </div>
                            </div>

                            {formData.operationType === 'warehouse-transfer' ? (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kaynak Depo (Çıkış) *</label>
                                        <select value={formData.fromWarehouseId} onChange={(e) => setFormData({ ...formData, fromWarehouseId: e.target.value })} required style={inputStyle}>
                                            {activeWarehouses.map((w) => (
                                                <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Hedef Depo (Giriş) *</label>
                                        <select value={formData.toWarehouseId} onChange={(e) => setFormData({ ...formData, toWarehouseId: e.target.value })} required style={inputStyle}>
                                            {activeWarehouses.map((w) => (
                                                <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Depo *</label>
                                        <select value={formData.warehouseId} onChange={(e) => setFormData({ ...formData, warehouseId: e.target.value })} required style={inputStyle}>
                                            {activeWarehouses.map((w) => (
                                                <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div />
                                </div>
                            )}
                            <div style={{ order: 1, marginTop: '4px', border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '10px 12px', backgroundColor: '#f8fafc', borderBottom: '1px solid #cbd5e1' }}>
                                    <strong>Malzeme satırları</strong>
                                    {editingId === null && !editingDocNo && <ActionButton action="add" variant="secondary" onClick={() => setMovementLines((current) => [...current, emptyMovementLine()])}>Satır Ekle</ActionButton>}
                                </div>
                                <div style={{ overflowX: 'auto' }}>
                                    <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                                        <thead><tr style={{ backgroundColor: '#f1f5f9' }}>
                                            <th style={{ padding: '8px' }}>Malzeme *</th><th style={{ padding: '8px', width: '140px' }}>Miktar *</th><th style={{ padding: '8px', width: '150px' }}>Birim Fiyat</th><th style={{ padding: '8px', width: '130px' }}>Mevcut Stok</th><th style={{ padding: '8px', width: '100px' }}>İşlem</th>
                                        </tr></thead>
                                        <tbody>
                                            {movementLines.map((line, index) => {
                                                const lineItem = items.find((item) => item.id === Number(line.itemId));
                                                const warehouseId = formData.operationType === 'warehouse-transfer' ? formData.fromWarehouseId : formData.warehouseId;
                                                const stock = balances.find((balanceRow) => balanceRow.warehouseId === Number(warehouseId) && balanceRow.itemId === Number(line.itemId))?.currentStock ?? 0;
                                                return (
                                                    <tr key={index} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                        <td style={{ padding: '8px' }}>
                                                            <button
                                                                type="button"
                                                                aria-label={lineItem ? `Malzemeyi değiştir: ${lineItem.name}` : 'Malzeme seç'}
                                                                onClick={() => openItemPicker(index)}
                                                                style={{ ...inputStyle, minHeight: '38px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', textAlign: 'left', cursor: 'pointer' }}
                                                            >
                                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: lineItem ? '#1e293b' : '#64748b' }}>
                                                                    {lineItem ? `${lineItem.code} - ${lineItem.name} (${lineItem.unit})` : 'Malzeme seçilmedi'}
                                                                </span>
                                                                <span style={{ flexShrink: 0, color: '#1d4ed8', fontWeight: '600' }}>{lineItem ? 'Değiştir' : 'Malzeme seç'}</span>
                                                            </button>
                                                        </td>
                                                        <td style={{ padding: '8px' }}><input type="number" step="0.01" min="0.01" value={line.quantity} onChange={(event) => updateMovementLine(index, 'quantity', event.target.value)} required style={inputStyle} /></td>
                                                        <td style={{ padding: '8px' }}><input type="number" step="0.01" min="0" value={line.unitPrice} onChange={(event) => updateMovementLine(index, 'unitPrice', event.target.value)} style={inputStyle} /></td>
                                                        <td style={{ padding: '8px', color: '#0369a1' }}>{stock} {lineItem?.unit || ''}</td>
                                                        <td style={{ padding: '8px' }}>{editingId === null && !editingDocNo && <ActionButton action="delete" variant="danger" disabled={movementLines.length <= 1} onClick={() => setMovementLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Kaldır</ActionButton>}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Fiş / Belge No</label>
                                    <input type="text" placeholder="Otomatik" value={formData.documentNo} onChange={(e) => setFormData({ ...formData, documentNo: e.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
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
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Açıklama</label>
                                <input type="text" placeholder="Örn: Tedarikçi alımı / Şantiye çıkışı" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} style={inputStyle} />
                            </div>

                            <div style={{ order: 2, display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                                <ActionButton action="cancel" variant="secondary" onClick={() => setIsModalOpen(false)}>
                                    Vazgeç ({shortcutMap.CLOSE_MODAL})
                                </ActionButton>
                                <ActionButton action="save" type="submit">
                                    {editingId !== null || editingDocNo ? 'Kaydet' : 'Ekle'} ({shortcutMap.SAVE_RECORD})
                                </ActionButton>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ItemMovementsPage;
