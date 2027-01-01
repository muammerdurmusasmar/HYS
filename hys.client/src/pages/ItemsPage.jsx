import { apiFetch, readApiError } from '../apiClient';
import { Fragment, useEffect, useRef, useState } from 'react';
import PaginationBar, { ResizableTh, SortableTh } from '../components/PaginationBar';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ListToolbarPortal from '../components/ListToolbarPortal';
import ListToolbarCount from '../components/ListToolbarCount';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import GroupedTableRows from '../components/GroupedTableRows';
import useTablePreferences from '../hooks/useTablePreferences';
import { hasPermission } from '../auth/permissionAccess';
import useTableGrouping from '../hooks/useTableGrouping';
import usePageIconSize from '../hooks/usePageIconSize';
import { getPageIconColumnMinWidth } from '../data/pageIconSizes';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';
import EntityAttachments from '../components/EntityAttachments';
import DefaultAttachmentIcon from '../components/DefaultAttachmentIcon';
const API_URL = 'https://localhost:7027/api/items';
const MATERIAL_UNITS_URL = 'https://localhost:7027/api/material-units';
const MATERIAL_SCOPES_URL = 'https://localhost:7027/api/material-scopes';
const MATERIAL_GROUPS_URL = 'https://localhost:7027/api/material-groups';
const MATERIAL_SUBGROUPS_URL = 'https://localhost:7027/api/material-subgroups';
const MATERIAL_SPECIAL_CODES_URL = 'https://localhost:7027/api/material-special-codes';
const MATERIAL_CATEGORIES_URL = 'https://localhost:7027/api/material-categories';
const MOVEMENTS_BY_ITEM_URL = 'https://localhost:7027/api/itemmovements/by-item';
const RECIPES_BY_ITEM_URL = 'https://localhost:7027/api/material-recipes/by-item';
const DETAIL_MOVEMENT_WIDTHS = {
    documentNo: 130,
    movementDate: 115,
    movementType: 105,
    warehouse: 180,
    quantity: 100,
    unitPrice: 110,
    totalAmount: 110,
    description: 200,
};
const DETAIL_MOVEMENT_COLUMNS = [
    { key: 'documentNo', label: 'Fiş No' },
    { key: 'movementDate', label: 'Tarih' },
    { key: 'movementType', label: 'Tür' },
    { key: 'warehouse', label: 'Depo' },
    { key: 'quantity', label: 'Miktar' },
    { key: 'unitPrice', label: 'Birim Fiyat' },
    { key: 'totalAmount', label: 'Tutar' },
    { key: 'description', label: 'Açıklama' },
];
const DETAIL_RECIPE_WIDTHS = {
    componentItemCode: 140,
    componentItemName: 220,
    quantity: 120,
    unit: 100,
};
const DETAIL_RECIPE_COLUMNS = [
    { key: 'componentItemCode', label: 'Malzeme Kodu' },
    { key: 'componentItemName', label: 'Malzeme Adı' },
    { key: 'quantity', label: 'Miktar' },
    { key: 'unit', label: 'Birim' },
];

const SOURCE_LABELS = {
    1: 'Manuel (Arayüz)',
    2: 'Excel / CSV',
    3: 'Dış ERP Veritabanı',
    4: 'Dış API',
    5: 'Yapay Zekâ',
};

const SPECIAL_CODE_FIELDS = Array.from({ length: 12 }, (_, index) => ({
    key: `specialCode${index + 1}`,
    label: `Özel Kod ${index + 1}`,
}));
const CUSTOM_ITEM_CODE_FIELDS = [
    { key: 'manufacturerCode', label: 'Üretici Kodu' },
    ...SPECIAL_CODE_FIELDS,
];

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
    unit: 'Adet',
    category: 'Sarf Malzeme',
    materialCategoryId: '',
    materialScopeId: '',
    materialGroupId: '',
    materialSubgroupId: '',
    materialSpecialCodeId: '',
    ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, ''])),
    minimumStockLevel: 0,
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

function ItemsPage({ shortcutMap, isShortcutModalOpen, onOpenMovement }) {
    const [items, setItems] = useState([]);
    const [materialUnits, setMaterialUnits] = useState([]);
    const [materialScopes, setMaterialScopes] = useState([]);
    const [materialGroups, setMaterialGroups] = useState([]);
    const [materialSubgroups, setMaterialSubgroups] = useState([]);
    const [materialSpecialCodes, setMaterialSpecialCodes] = useState([]);
    const [materialCategories, setMaterialCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState(null);

    // Ana tablo sıralama & sayfalama
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [columnWidths, setColumnWidths] = useTablePreferences('items', {
        id: 70,
        image: 54,
        code: 120,
        name: 200,
        unit: 90,
        category: 160,
        materialCategory: 170,
        materialScope: 150,
        materialGroup: 150,
        materialSubgroup: 160,
        materialSpecialCode: 180,
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, 140])),
        totalStock: 120,
        minimumStockLevel: 120,
        sourceType: 160,
        externalReferenceId: 150,
        isActive: 95,
    });
    const iconColumnMinWidth = getPageIconColumnMinWidth(usePageIconSize('items'));
    const itemColumnKeys = [
        'id',
        'image',
        'code',
        'name',
        'unit',
        'category',
        'materialCategory',
        'materialScope',
        'materialGroup',
        'materialSubgroup',
        'materialSpecialCode',
        ...CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => key),
        'totalStock',
        'minimumStockLevel',
        'sourceType',
        'externalReferenceId',
        'isActive',
    ];
    const itemGrouping = useTableGrouping('items', itemColumnKeys);
    const [columnOrder, setColumnOrder] = useState(() => {
        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-column-order-items')
            );

            if (!Array.isArray(saved)) return itemColumnKeys;

            return [
                ...saved.filter((key) => itemColumnKeys.includes(key)),
                ...itemColumnKeys.filter((key) => !saved.includes(key)),
            ];
        } catch {
            return itemColumnKeys;
        }
    });
    const itemColumnLabels = {
        id: 'ID',
        image: 'Görsel',
        code: 'Kod',
        name: 'Malzeme Adı',
        unit: 'Birim',
        category: 'Tür',
        materialCategory: 'Kategori',
        materialScope: 'Kapsam',
        materialGroup: 'Grup',
        materialSubgroup: 'Alt Grup',
        materialSpecialCode: 'Özel Kod',
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key, label }) => [key, label])),
        totalStock: 'Toplam Stok',
        minimumStockLevel: 'Kritik Sınır',
        sourceType: 'Kaynak',
        externalReferenceId: 'Dış Ref',
        isActive: 'Durum',
    };
    const itemFilterFields = {
        id: 'id',
        image: 'image',
        code: 'code',
        name: 'name',
        unit: 'unit',
        category: 'category',
        materialCategory: 'materialCategory',
        materialScope: 'materialScope',
        materialGroup: 'materialGroup',
        materialSubgroup: 'materialSubgroup',
        materialSpecialCode: 'materialSpecialCode',
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, key])),
        totalStock: 'totalStock',
        minimumStockLevel: 'minStock',
        sourceType: 'source',
        externalReferenceId: 'externalRef',
        isActive: 'status',
    };

    const itemFilterPlaceholders = {
        id: 'Ara',
        image: 'Var/Yok',
        code: 'İçerir...',
        name: 'İçerir...',
        unit: 'İçerir...',
        category: 'İçerir...',
        materialCategory: 'İçerir...',
        materialScope: 'İçerir...',
        materialGroup: 'İçerir...',
        materialSubgroup: 'İçerir...',
        materialSpecialCode: 'İçerir...',
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, 'İçerir...'])),
        totalStock: 'Ara...',
        minimumStockLevel: 'Ara...',
        sourceType: 'İçerir...',
        externalReferenceId: 'İçerir...',
        isActive: 'Aktif/Pasif',
    };
    const itemFilterOptionGetters = {
        image: (item) => item.defaultImageDataUrl ? 'Var' : 'Yok',
        code: (item) => item.code,
        name: (item) => item.name,
        unit: (item) => item.unit,
        category: (item) => item.category,
        materialCategory: (item) => item.materialCategory,
        materialScope: (item) => item.materialScope,
        materialGroup: (item) => item.materialGroup,
        materialSubgroup: (item) => item.materialSubgroup,
        materialSpecialCode: (item) => item.materialSpecialCode,
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, (item) => item[key]])),
        sourceType: (item) => SOURCE_LABELS[item.sourceType] || String(item.sourceType),
        externalReferenceId: (item) => item.externalReferenceId || '',
        isActive: (item) => item.isActive ? 'Aktif' : 'Pasif',
    };
    const [hiddenColumns, setHiddenColumns] = useState(() => {
        try {
            const saved = JSON.parse(
                localStorage.getItem('hys-hidden-columns-items')
            );

            return Array.isArray(saved)
                ? saved.filter((key) => itemColumnKeys.includes(key))
                : [];
        } catch {
            return [];
        }
    });

    const [draggedColumn, setDraggedColumn] = useState(null);
    const [columnPopupOffset, setColumnPopupOffset] = useState({ x: 0, y: 0 });
    const popupDragStart = useRef(null);
    const columnsMenuRef = useRef(null);

    useEffect(() => {
        localStorage.setItem(
            'hys-hidden-columns-items',
            JSON.stringify(hiddenColumns)
        );
    }, [hiddenColumns]);
    useEffect(() => {
        localStorage.setItem(
            'hys-column-order-items',
            JSON.stringify(columnOrder)
        );
    }, [columnOrder]);
    useEffect(() => {
        const closeMenuOnOutsideClick = (event) => {
            if (
                columnsMenuRef.current &&
                !columnsMenuRef.current.contains(event.target) &&
                !event.target.closest('[data-column-header="true"]')
            ) {
                columnsMenuRef.current.open = false;
            }
        };

        document.addEventListener('mousedown', closeMenuOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeMenuOnOutsideClick);
    }, []);

    //const visibleItemColumnCount = itemColumnKeys.length - hiddenColumns.length;
    // Detay paneli (Sunucu taraflı sayfalı hareketler)
    const [detailWarehouseId, setDetailWarehouseId] = useState(null);
    const [detailPage, setDetailPage] = useState(1);
    const [detailPageSize, setDetailPageSize] = useState(10);
    const [detailSortConfig, setDetailSortConfig] = useState({ key: null, direction: 'asc' });
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState('');
    const [detailData, setDetailData] = useState({ totalCount: 0, page: 1, pageSize: 10, totalPages: 0, items: [] });
    const [detailMovementColumnWidths, setDetailMovementColumnWidths] = useTablePreferences('item-detail-movements', DETAIL_MOVEMENT_WIDTHS);
    const [detailRecipeColumnWidths, setDetailRecipeColumnWidths] = useTablePreferences('item-detail-recipes', DETAIL_RECIPE_WIDTHS);
    const [detailTab, setDetailTab] = useState('movements');
    const [detailRecipe, setDetailRecipe] = useState(null);
    const [detailRecipeLoading, setDetailRecipeLoading] = useState(false);
    const [detailRecipeError, setDetailRecipeError] = useState('');

    const [filters, setFilters] = useState({
        id: '', image: '', code: '', name: '', unit: '', category: '', materialCategory: '',
        totalStock: '', minStock: '', source: '', externalRef: '', status: '',
        materialScope: '', materialGroup: '', materialSubgroup: '', materialSpecialCode: '',
        ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, ''])),
    });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editorTab, setEditorTab] = useState('details');
    const [formData, setFormData] = useState(emptyForm);
    const [contextMenu, setContextMenu] = useState(null);
    const [recipeLines, setRecipeLines] = useState([]);
    const [recipeLoaded, setRecipeLoaded] = useState(false);

    const retryTimerRef = useRef(null);
    const formRef = useRef(null);
    const attachmentSaveRef = useRef(null);

    const selectedItem = items.find((i) => i.id === selectedId);
    const availableScopes = materialScopes.filter((scope) => scope.isActive || String(scope.id) === formData.materialScopeId);
    const availableGroups = materialGroups.filter((group) =>
        group.materialScopeId === Number(formData.materialScopeId)
        && (group.isActive || String(group.id) === formData.materialGroupId));
    const availableSubgroups = materialSubgroups.filter((subgroup) =>
        subgroup.materialGroupId === Number(formData.materialGroupId)
        && (subgroup.isActive || String(subgroup.id) === formData.materialSubgroupId));
    const availableSpecialCodes = materialSpecialCodes.filter((specialCode) =>
        specialCode.isActive || String(specialCode.id) === formData.materialSpecialCodeId);
    const availableCategories = materialCategories.filter((category) =>
        category.isActive || String(category.id) === formData.materialCategoryId);

    const openAddModal = () => {
        if (!hasPermission('items.create')) return;
        setError('');
        setEditingId(null);
        setEditorTab('details');
        setFormData(emptyForm);
        setRecipeLines([]);
        setRecipeLoaded(false);
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        if (!item || !hasPermission('items.update')) return;
        setError('');
        setEditingId(item.id);
        setEditorTab('details');
        setFormData({
            code: item.code || '',
            name: item.name || '',
            unit: item.unit || 'Adet',
            category: item.category || 'Sarf Malzeme',
            materialCategoryId: item.materialCategoryId ? String(item.materialCategoryId) : '',
            ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, item[key] || ''])),
            materialScopeId: item.materialScopeId ? String(item.materialScopeId) : '',
            materialGroupId: item.materialGroupId ? String(item.materialGroupId) : '',
            materialSubgroupId: item.materialSubgroupId ? String(item.materialSubgroupId) : '',
            materialSpecialCodeId: item.materialSpecialCodeId ? String(item.materialSpecialCodeId) : '',
            minimumStockLevel: item.minimumStockLevel ?? 0,
            sourceType: item.sourceType || 1,
            externalReferenceId: item.externalReferenceId || '',
            isActive: item.isActive ?? true,
            isDefault: item.isDefault ?? false,
        });
        setRecipeLines([]);
        setRecipeLoaded(false);
        setIsModalOpen(true);
        const category = item.category || '';
        if (/mamül|mamul/iu.test(category)) {
            apiFetch(`https://localhost:7027/api/material-recipes/by-item/${item.id}`)
                .then((response) => response.ok ? response.json() : null)
                .then((recipe) => {
                    setRecipeLoaded(true);
                    setRecipeLines(recipe?.lines?.map((line) => ({
                        componentItemId: String(line.componentItemId),
                        quantity: String(line.quantity),
                        unit: line.unit || 'Adet',
                    })) || []);
                })
                .catch(() => setRecipeLoaded(true));
        }
    };
    const resizeColumn = (event, key, widths = columnWidths, setWidths = setColumnWidths) => {
        event.preventDefault();
        event.stopPropagation();

        const startX = event.clientX;
        const startWidth = widths[key] ?? 100;
        const scrollContainer = event.currentTarget.closest('[data-column-resize-container="true"]');
        const startScrollLeft = scrollContainer?.scrollLeft ?? 0;

        const handleMove = (moveEvent) => {
            if (scrollContainer) {
                const bounds = scrollContainer.getBoundingClientRect();
                const maxScrollLeft = scrollContainer.scrollWidth - scrollContainer.clientWidth;
                if (moveEvent.clientX > bounds.right - 28 && scrollContainer.scrollLeft < maxScrollLeft) {
                    scrollContainer.scrollLeft = Math.min(maxScrollLeft, scrollContainer.scrollLeft + 20);
                } else if (moveEvent.clientX < bounds.left + 28 && scrollContainer.scrollLeft > 0) {
                    scrollContainer.scrollLeft = Math.max(0, scrollContainer.scrollLeft - 20);
                }
            }
            const scrollDelta = scrollContainer ? scrollContainer.scrollLeft - startScrollLeft : 0;
            const nextWidth = Math.max(70, startWidth + moveEvent.clientX - startX + scrollDelta);
            setWidths((previous) => ({ ...previous, [key]: nextWidth }));
        };

        const handleUp = () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
    };
    const moveItemColumn = (targetKey, sourceKey = draggedColumn, insertBefore = false) => {
        if (!sourceKey || sourceKey === targetKey) {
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
        setHiddenColumns((current) =>
            current.filter((key) => key !== sourceKey)
        );
        setDraggedColumn(null);
    };
    const hideDraggedColumn = (event) => {
        event.preventDefault();

        if (!draggedColumn || visibleItemColumnKeys.length <= 1) return;

        setHiddenColumns((current) =>
            current.includes(draggedColumn)
                ? current
                : [...current, draggedColumn]
        );

        setDraggedColumn(null);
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
                    if (selectedItem) {
                        openEditModal(selectedItem);
                    } else {
                        setError('Düzenlemek için önce tablodan bir malzeme satırına tıklayıp seçin.');
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isModalOpen, isShortcutModalOpen, selectedItem, contextMenu, shortcutMap]);

    const fetchItems = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);

        try {
            setLoading(true);
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error('Malzemeler getirilirken sunucu hatası oluştu.');
            setItems(await response.json());
            setLoading(false);
        } catch (err) {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchItems(retryAttempt + 1), 1500);
            } else {
                setError('Backend sunucusuna bağlanılamadı: ' + err.message);
                setLoading(false);
            }
        }
    };

    const fetchItemsRef = useRef(fetchItems);
    useEffect(() => {
        fetchItemsRef.current = fetchItems;
    });

    useEffect(() => {
        fetchItemsRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const loadMaterialUnits = async () => {
            try {
                const response = await apiFetch(MATERIAL_UNITS_URL);
                if (!response.ok) throw new Error('Malzeme birimleri yüklenemedi.');
                const data = await response.json();
                if (!cancelled) setMaterialUnits(data);
            } catch (loadError) {
                if (!cancelled) setError(loadError.message);
            }
        };
        loadMaterialUnits();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const loadMaterialClassifications = async () => {
            try {
                const endpoints = [
                    [MATERIAL_SCOPES_URL, 'Kapsam tanımları'],
                    [MATERIAL_GROUPS_URL, 'Grup tanımları'],
                    [MATERIAL_SUBGROUPS_URL, 'Alt grup tanımları'],
                    [MATERIAL_SPECIAL_CODES_URL, 'Özel kod tanımları'],
                    [MATERIAL_CATEGORIES_URL, 'Kategori tanımları'],
                ];
                const results = await Promise.all(endpoints.map(async ([url, label]) => {
                    const response = await apiFetch(url);
                    if (!response.ok) throw new Error(`${label} yüklenemedi.`);
                    return response.json();
                }));
                if (!cancelled) {
                    setMaterialScopes(results[0]);
                    setMaterialGroups(results[1]);
                    setMaterialSubgroups(results[2]);
                    setMaterialSpecialCodes(results[3]);
                    setMaterialCategories(results[4]);
                }
            } catch (loadError) {
                if (!cancelled) setError(`Malzeme tanımları yüklenemedi: ${loadError.message}`);
            }
        };
        loadMaterialClassifications();
        return () => { cancelled = true; };
    }, []);

    // Seçili malzemenin hareketlerini SAYFA SAYFA (Varsayılan 10, Max 100) çek
    useEffect(() => {
        if (!selectedId) return;

        let cancelled = false;
        const loadDetailMovements = async () => {
            try {
                setDetailLoading(true);
                setDetailError('');
                const whParam = detailWarehouseId !== null ? `&warehouseId=${detailWarehouseId}` : '';
                const url = `${MOVEMENTS_BY_ITEM_URL}/${selectedId}?page=${detailPage}&pageSize=${detailPageSize}${whParam}`;
                const res = await apiFetch(url);
                if (!res.ok) throw new Error(await readApiError(res, 'Hareketler alınamadı.'));
                const data = await res.json();
                if (!cancelled) {
                    setDetailData(data);
                }
            } catch (loadError) {
                if (!cancelled) {
                    setDetailError(loadError.message || 'Hareketler alınamadı.');
                    setDetailData({ totalCount: 0, page: 1, pageSize: detailPageSize, totalPages: 0, items: [] });
                }
            } finally {
                if (!cancelled) setDetailLoading(false);
            }
        };

        loadDetailMovements();
        return () => { cancelled = true; };
    }, [selectedId, detailWarehouseId, detailPage, detailPageSize]);

    useEffect(() => {
        if (!selectedId) return;

        let cancelled = false;
        const loadDetailRecipe = async () => {
            try {
                setDetailRecipeLoading(true);
                setDetailRecipeError('');
                const response = await apiFetch(`${RECIPES_BY_ITEM_URL}/${selectedId}`);
                if (!response.ok) throw new Error(await readApiError(response, 'Reçete alınamadı.'));
                const recipe = await response.json();
                if (!cancelled) {
                    setDetailRecipe(recipe);
                    if (!recipe) setDetailTab('movements');
                }
            } catch (loadError) {
                if (!cancelled) setDetailRecipeError(loadError.message || 'Reçete alınamadı.');
            } finally {
                if (!cancelled) setDetailRecipeLoading(false);
            }
        };

        loadDetailRecipe();
        return () => { cancelled = true; };
    }, [selectedId]);

    const handleRowClick = (item) => {
        setError('');
        if (selectedId === item.id) {
            setSelectedId(null);
            setDetailRecipe(null);
            setDetailRecipeError('');
        } else {
            setSelectedId(item.id);
            setDetailWarehouseId(null);
            setDetailPage(1);
            setDetailSortConfig({ key: null, direction: 'asc' });
            setDetailTab('movements');
            setDetailRecipe(null);
            setDetailRecipeError('');
        }
    };

    const handleFilterChange = (field, value) => {
        setFilters((prev) => ({ ...prev, [field]: value }));
        setPage(1);
    };

    const filteredItems = items.filter((item) => {
        const match = (val, filterVal, partial = false) => {
            const value = String(val ?? '').toLocaleLowerCase('tr-TR');
            const filter = filterVal.trim().toLocaleLowerCase('tr-TR');
            return !filter || (partial ? value.includes(filter) : value === filter);
        };

        const sourceText = SOURCE_LABELS[item.sourceType] || String(item.sourceType);
        const statusText = item.isActive ? 'Aktif' : 'Pasif';

        return (
            match(item.id, filters.id, true) &&
            match(item.defaultImageDataUrl ? 'Var' : 'Yok', filters.image) &&
            match(item.code, filters.code) &&
            match(item.name, filters.name) &&
            match(item.unit, filters.unit) &&
            match(item.category, filters.category) &&
            match(item.materialCategory, filters.materialCategory) &&
            match(item.materialScope, filters.materialScope) &&
            match(item.materialGroup, filters.materialGroup) &&
            match(item.materialSubgroup, filters.materialSubgroup) &&
            match(item.materialSpecialCode, filters.materialSpecialCode) &&
            CUSTOM_ITEM_CODE_FIELDS.every(({ key }) => match(item[key], filters[key])) &&
            match(item.totalStock ?? 0, filters.totalStock, true) &&
            match(item.minimumStockLevel, filters.minStock, true) &&
            match(sourceText, filters.source) &&
            match(item.externalReferenceId || '-', filters.externalRef) &&
            match(statusText, filters.status)
        );
    });

    const sortedItems = sortRows(filteredItems, sortConfig, (row, key) => {
        if (key === 'image') return row.defaultImageDataUrl ? 1 : 0;
        if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || String(row.sourceType);
        if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
        return row[key];
    });

    const { pagedRows, safePage, totalPages, totalCount, safeSize } = paginateRows(sortedItems, page, pageSize);

    const sortedDetailMovements = sortRows(detailData.items || [], detailSortConfig, (row, key) => {
        if (key === 'movementType') return row.movementType === 1 ? 'Giriş' : 'Çıkış';
        if (key === 'warehouse') return `${row.warehouseCode} - ${row.warehouseName}`;
        return row[key];
    });

    const hasActiveFilter = Object.values(filters).some((v) => v.trim() !== '');

    const clearFilters = () => {
        setFilters({
            id: '', image: '', code: '', name: '', unit: '', category: '', materialCategory: '',
            totalStock: '', minStock: '', source: '', externalRef: '', status: '',
            materialScope: '', materialGroup: '', materialSubgroup: '', materialSpecialCode: '',
            ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, ''])),
        });
        setPage(1);
    };

    if (isFilterView) {
        return (
            <PageFilterView
                title="Malzeme Listesi"
                onApply={() => setIsFilterView(false)}
                onClear={clearFilters}
            >
                {itemColumnKeys.map((key) => {
                    const filterField = itemFilterFields[key];
                    return (
                        <label className="hys-page-filter-field" key={key}>
                            {itemColumnLabels[key]}
                            {['id', 'totalStock', 'minimumStockLevel'].includes(key)
                                ? <input type="number" step="any" value={filters[filterField]} placeholder={itemFilterPlaceholders[key]} onChange={(event) => handleFilterChange(filterField, event.target.value)} />
                                : <ExistingDataSelect
                                    value={filters[filterField]}
                                    options={getExistingDataOptions(items, itemFilterOptionGetters[key])}
                                    onChange={(value) => handleFilterChange(filterField, value)}
                                />}
                        </label>
                    );
                })}
            </PageFilterView>
        );
    }

    const handleRowContextMenu = (e, item) => {
        e.preventDefault();
        setSelectedId(item.id);
        setDetailWarehouseId(null);
        setDetailPage(1);
        setDetailTab('movements');
        setDetailRecipe(null);
        setDetailRecipeError('');
        setError('');
        setContextMenu({ x: e.clientX, y: e.clientY, item });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setError('');
        if (!formData.code.trim() || !formData.name.trim()) {
            setEditorTab('details');
            setError('Malzeme kodu ve adı zorunludur.');
            return;
        }

        const payload = {
            code: formData.code.trim(),
            name: formData.name.trim(),
            unit: formData.unit,
            category: formData.category,
            materialCategoryId: Number(formData.materialCategoryId) || null,
            ...Object.fromEntries(CUSTOM_ITEM_CODE_FIELDS.map(({ key }) => [key, formData[key].trim() || null])),
            materialScopeId: Number(formData.materialScopeId) || null,
            materialGroupId: Number(formData.materialGroupId) || null,
            materialSubgroupId: Number(formData.materialSubgroupId) || null,
            materialSpecialCodeId: Number(formData.materialSpecialCodeId) || null,
            minimumStockLevel: Number(formData.minimumStockLevel) || 0,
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

            if (!response.ok) {
                throw new Error(
                    isEdit ? 'Malzeme güncellenemedi.' : 'Malzeme kaydedilemedi.'
                );
            }

            const savedItem = await response.json();
            const isRecipeOutput = /mamül|mamul/iu.test(formData.category);
            if (isRecipeOutput) {
                const recipeResponse = await apiFetch(`https://localhost:7027/api/material-recipes/by-item/${savedItem.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: formData.name.trim(),
                        outputQuantity: 1,
                        isActive: formData.isActive,
                        lines: recipeLines.map((line) => ({
                            componentItemId: Number(line.componentItemId),
                            quantity: Number(line.quantity),
                            unit: line.unit,
                        })).filter((line) => line.componentItemId > 0 && line.quantity > 0),
                    }),
                });
                if (!recipeResponse.ok) {
                    throw new Error('Malzeme kaydedildi ancak reçete kaydedilemedi.');
                }
            }

            if (isEdit) await attachmentSaveRef.current?.();
            setIsModalOpen(false);
            await fetchItems();
        } catch (err) {
            setError('İşlem hatası: ' + err.message);
        }
    };

    const visibleItemColumnKeys = columnOrder.filter(
        (key) => !hiddenColumns.includes(key)
    );
    const tableRows = itemGrouping.groupKeys.length > 0 ? sortedItems : pagedRows;
    const getColumnWidth = (key) => key === 'image'
        ? Math.max(columnWidths[key] ?? 100, iconColumnMinWidth)
        : columnWidths[key] ?? 100;

    const totalColumnWidth = visibleItemColumnKeys.reduce(
        (total, key) => total + getColumnWidth(key),
        0
    );

    return (
        <div className="hys-items-page" style={{ padding: '24px 32px', backgroundColor: '#ffffff', minHeight: 'calc(100vh - 58px)', textAlign: 'left' }}>
            <div style={{ marginBottom: '12px' }}>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>
            <ListToolbarPortal>
                <details ref={columnsMenuRef} style={{ position: 'relative' }}>
                    <summary
                        title="Gizli sütunları görmek için aç"
                        style={{ cursor: 'pointer', listStyle: 'none' }}
                    >
                        ☷
                    </summary>

                    <div
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={hideDraggedColumn}
                        style={{
                            position: 'absolute',
                            top: '30px',
                            left: 0,
                            zIndex: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            width: '210px',
                            minHeight: hiddenColumns.length === 0 ? '110px' : undefined,
                            maxHeight: '260px',
                            overflowY: 'auto',
                            padding: '0 10px 10px',
                            background: '#fff',
                            border: '1px dashed #cbd5e1',
                            borderRadius: '6px',
                            boxShadow: '0 4px 12px #0002',
                            transform: `translate(${columnPopupOffset.x}px, ${columnPopupOffset.y}px)`,
                        }}
                    >
                        <div
                            onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                popupDragStart.current = {
                                    pointerId: event.pointerId,
                                    x: event.clientX,
                                    y: event.clientY,
                                    offsetX: columnPopupOffset.x,
                                    offsetY: columnPopupOffset.y,
                                };
                                event.currentTarget.setPointerCapture(event.pointerId);
                            }}
                            onPointerMove={(event) => {
                                const start = popupDragStart.current;
                                if (!start || start.pointerId !== event.pointerId) return;
                                setColumnPopupOffset({
                                    x: start.offsetX + event.clientX - start.x,
                                    y: start.offsetY + event.clientY - start.y,
                                });
                            }}
                            onPointerUp={(event) => {
                                if (popupDragStart.current?.pointerId === event.pointerId) {
                                    popupDragStart.current = null;
                                    event.currentTarget.releasePointerCapture(event.pointerId);
                                }
                            }}
                            style={{
                                margin: '0 -10px 2px',
                                padding: '8px 10px',
                                background: '#f8fafc',
                                borderBottom: '1px solid #e2e8f0',
                                cursor: 'move',
                                touchAction: 'none',
                                fontSize: '12px',
                                fontWeight: 600,
                                color: '#475569',
                            }}
                            title="Popup'ı taşımak için sürükle"
                        >
                            Gizli sütunlar · taşımak için sürükle
                        </div>
                        {hiddenColumns
                            .slice()
                            .sort((a, b) =>
                                itemColumnLabels[a].localeCompare(itemColumnLabels[b], 'tr')
                            )
                            .length === 0 ? (
                                <div style={{ display: 'grid', placeItems: 'center', flex: 1, minHeight: '64px', padding: '8px', color: '#64748b', fontSize: '12px', textAlign: 'center' }}>
                                    Gizli sütun yok. Bir sütunu buraya sürükleyerek gizleyebilirsin.
                                </div>
                            ) : hiddenColumns
                            .slice()
                            .sort((a, b) =>
                                itemColumnLabels[a].localeCompare(itemColumnLabels[b], 'tr')
                            )
                            .map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    draggable
                                    onDragStart={() => setDraggedColumn(key)}
                                    onClick={() =>
                                        setHiddenColumns((current) =>
                                            current.filter((item) => item !== key)
                                        )
                                    }
                                    title="Tabloya geri eklemek için başlığa sürükle veya tıkla"
                                    style={{
                                        padding: '6px 9px',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '5px',
                                        background: '#f1f5f9',
                                        cursor: 'grab',
                                        textAlign: 'left',
                                    }}
                                >
                                    {itemColumnLabels[key]}
                                </button>
                            ))}
                    </div>
                </details>
            </ListToolbarPortal>
            <DefinitionExcelTransfer screenId="items" />

            {error && (
                <div style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <p style={{ color: '#475569' }}>Malzemeler yükleniyor...</p>
            ) : (
                <>
                    <div className="hys-table-actions" role="toolbar" aria-label="Malzeme tablosu işlemleri">
                        <ActionButton action="add" onClick={openAddModal} disabled={!hasPermission('items.create')}>Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                        <ActionButton action="edit" variant="edit" onClick={() => openEditModal(selectedItem)} disabled={!selectedItem || !hasPermission('items.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                        <EntityAttachments entityType="items" entityId={selectedItem?.id} permissionModule="items" />
                        <ListToolbarCount>
                            Filtrelenen: <strong>{totalCount}</strong> / Toplam: <strong>{items.length}</strong>
                            {hasActiveFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
                        </ListToolbarCount>
                        <span className="hys-table-actions__hint">Satıra tek tıkla depo detayı ve hareketler açılır; çift tık düzenler.</span>
                    </div>
                    <ColumnGroupingBar
                        permissionModule="items"
                        columns={itemColumnKeys.map((key) => ({ key, label: itemColumnLabels[key] }))}
                        groupKeys={itemGrouping.groupKeys}
                        setGroupKeys={itemGrouping.setGroupKeys}
                    />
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
                                    {visibleItemColumnKeys.map((key) => (
                                        <col
                                            key={key}
                                            style={{
                                                width: `${getColumnWidth(key)}px`,
                                            }}
                                        />
                                    ))}
                                </colgroup>
                            <thead>
                                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                        {visibleItemColumnKeys.map((key) => (
                                            <SortableTh
                                                key={key}
                                                label={itemColumnLabels[key]}
                                                sortKey={key}
                                                sortConfig={sortConfig}
                                                onSort={(sortKey, event) =>
                                                    setSortConfig((previous) => toggleSort(previous, sortKey, event.shiftKey))
                                                }
                                                onResizeStart={(event) => resizeColumn(event, key)}
                                                onColumnDragStart={setDraggedColumn}
                                                onColumnDrop={moveItemColumn}
                                                style={{ width: `${getColumnWidth(key)}px` }}
                                            />
                                        ))}
                                    </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                            <td colSpan={Math.max(1, visibleItemColumnKeys.length)} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {items.length === 0
                                                ? `Henüz kayıtlı malzeme yok. Tablonun üzerindeki "Ekle" butonunu veya ${shortcutMap.NEW_RECORD} kısayolunu kullanabilirsin.`
                                                : 'Arama kriterine uygun malzeme bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={itemGrouping.groupKeys}
                                        columns={itemColumnKeys.map((key) => ({ key, label: itemColumnLabels[key] }))}
                                        getGroupValue={(row, key) => {
                                            if (key === 'totalStock') return `${row.totalStock ?? 0} ${row.unit}`;
                                            if (key === 'sourceType') return SOURCE_LABELS[row.sourceType] || row.sourceType;
                                            if (key === 'externalReferenceId') return row.externalReferenceId || '-';
                                            if (key === 'isActive') return row.isActive ? 'Aktif' : 'Pasif';
                                            return row[key];
                                        }}
                                        colSpan={visibleItemColumnKeys.length}
                                        renderRow={(item) => {
                                        const isSelected = item.id === selectedId;
                                        const total = item.totalStock ?? 0;
                                        const isLow = total <= (item.minimumStockLevel ?? 0) && (item.minimumStockLevel ?? 0) > 0;
                                        return (
                                            <Fragment key={item.id}>
                                                <tr
                                                    onClick={() => handleRowClick(item)}
                                                    onDoubleClick={() => openEditModal(item)}
                                                    onContextMenu={(e) => handleRowContextMenu(e, item)}
                                                    title="Detayları ve hareketleri görmek için tek tıkla, düzenlemek için çift tıkla / sağ tıkla"
                                                    style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isSelected ? '#dbeafe' : '#ffffff', cursor: 'pointer', userSelect: 'none' }}
                                                >
                                                    {visibleItemColumnKeys.map((key) => {
                                                        if (key === 'image') {
                                                            return (
                                                                <td key={key} style={{ padding: '4px', textAlign: 'center' }}>
                                                                    <DefaultAttachmentIcon src={item.defaultImageDataUrl} alt={`${item.code} görseli`} pageId="items" />
                                                                </td>
                                                            );
                                                        }

                                                        if (key === 'totalStock') {
                                                            return (
                                                                <td
                                                                    key={key}
                                                                    style={{
                                                                        padding: '10px',
                                                                        fontWeight: '700',
                                                                        color: isLow ? '#dc2626' : '#0f766e',
                                                                    }}
                                                                >
                                                                    {total} {item.unit}
                                                                </td>
                                                            );
                                                        }

                                                        if (key === 'isActive') {
                                                            return (
                                                                <td key={key} style={{ padding: '10px' }}>
                                                                    <span
                                                                        style={{
                                                                            padding: '2px 8px',
                                                                            borderRadius: '999px',
                                                                            fontSize: '12px',
                                                                            backgroundColor: item.isActive ? '#dcfce7' : '#fee2e2',
                                                                            color: item.isActive ? '#166534' : '#991b1b',
                                                                        }}
                                                                    >
                                                                        {item.isActive ? 'Aktif' : 'Pasif'}
                                                                    </span>
                                                                </td>
                                                            );
                                                        }

                                                        let value = item[key];
                                                        if (key === 'sourceType') {
                                                            value = SOURCE_LABELS[item.sourceType] || item.sourceType;
                                                        } else if (key === 'externalReferenceId') {
                                                            value = item.externalReferenceId || '-';
                                                        }

                                                        return (
                                                            <td
                                                                key={key}
                                                                style={{
                                                                    padding: '10px',
                                                                    fontWeight: key === 'code' ? '600' : 'normal',
                                                                }}
                                                            >
                                                                {value}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>

                                                {/* Seçili Satırın Alt Detayı: Depo Dağılımı + Sayfalı & Sıralanabilir Hareketler */}
                                                {isSelected && (
                                                    <tr style={{ backgroundColor: '#f0f9ff', borderBottom: '2px solid #93c5fd' }}>
                                                        <td colSpan={Math.max(1, visibleItemColumnKeys.length)} style={{ padding: '14px 18px' }}>
                                                            <div role="tablist" aria-label={`${item.code} malzeme detayları`} style={{ display: 'flex', gap: 8, marginBottom: 14, borderBottom: '1px solid #bae6fd' }}>
                                                                <button
                                                                    type="button"
                                                                    role="tab"
                                                                    aria-selected={detailTab === 'movements'}
                                                                    aria-controls={`item-detail-movements-${item.id}`}
                                                                    onClick={() => setDetailTab('movements')}
                                                                    style={{ padding: '8px 12px', border: 0, borderBottom: detailTab === 'movements' ? '2px solid #0284c7' : '2px solid transparent', background: 'transparent', color: detailTab === 'movements' ? '#0369a1' : '#475569', fontWeight: 600, cursor: 'pointer' }}
                                                                >
                                                                    Hareketler
                                                                </button>
                                                                {(detailRecipeLoading || detailRecipeError || detailRecipe) && (
                                                                    <button
                                                                        type="button"
                                                                        role="tab"
                                                                        aria-selected={detailTab === 'recipe'}
                                                                        aria-controls={`item-detail-recipe-${item.id}`}
                                                                        onClick={() => setDetailTab('recipe')}
                                                                        style={{ padding: '8px 12px', border: 0, borderBottom: detailTab === 'recipe' ? '2px solid #0284c7' : '2px solid transparent', background: 'transparent', color: detailTab === 'recipe' ? '#0369a1' : '#475569', fontWeight: 600, cursor: 'pointer' }}
                                                                    >
                                                                        Reçete
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {detailTab === 'movements' && (
                                                                <div role="tabpanel" id={`item-detail-movements-${item.id}`}>
                                                            <div style={{ fontSize: '13px', fontWeight: '600', color: '#0369a1', marginBottom: '8px' }}>
                                                                📦 {item.code} - {item.name} | Depo Bazlı Stok Dağılımı (Tıklayarak depo hareketlerini süzebilirsin):
                                                            </div>

                                                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => { setDetailWarehouseId(null); setDetailPage(1); }}
                                                                    style={{
                                                                        padding: '6px 12px',
                                                                        borderRadius: '6px',
                                                                        fontSize: '13px',
                                                                        fontWeight: '600',
                                                                        cursor: 'pointer',
                                                                        border: detailWarehouseId === null ? '2px solid #0284c7' : '1px solid #bae6fd',
                                                                        backgroundColor: detailWarehouseId === null ? '#0284c7' : '#ffffff',
                                                                        color: detailWarehouseId === null ? '#ffffff' : '#0369a1',
                                                                    }}
                                                                >
                                                                    Tüm Depolar ({total} {item.unit})
                                                                </button>

                                                                {item.warehouseStocks?.map((ws) => {
                                                                    const activeWh = detailWarehouseId === ws.warehouseId;
                                                                    return (
                                                                        <button
                                                                            key={ws.warehouseId}
                                                                            type="button"
                                                                            onClick={() => { setDetailWarehouseId(ws.warehouseId); setDetailPage(1); }}
                                                                            style={{
                                                                                padding: '6px 12px',
                                                                                borderRadius: '6px',
                                                                                fontSize: '13px',
                                                                                cursor: 'pointer',
                                                                                border: activeWh ? '2px solid #0284c7' : '1px solid #bae6fd',
                                                                                backgroundColor: activeWh ? '#0284c7' : '#ffffff',
                                                                                color: activeWh ? '#ffffff' : '#1e293b',
                                                                            }}
                                                                        >
                                                                            <strong>{ws.warehouseCode} - {ws.warehouseName}:</strong>{' '}
                                                                            <span style={{ fontWeight: '700', color: activeWh ? '#ffffff' : '#0369a1' }}>
                                                                                {ws.stock} {item.unit}
                                                                            </span>
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>

                                                            <div data-column-resize-container="true" style={{ backgroundColor: '#ffffff', border: '1px solid #bae6fd', borderRadius: '6px', overflowX: 'auto', paddingBottom: '8px' }}>
                                                                {detailLoading ? (
                                                                    <p style={{ padding: '12px', margin: 0, fontSize: '13px', color: '#475569' }}>Hareketler yükleniyor...</p>
                                                                ) : detailError ? (
                                                                    <p role="alert" style={{ padding: '12px', margin: 0, fontSize: '13px', color: '#b91c1c' }}>{detailError}</p>
                                                                ) : sortedDetailMovements.length === 0 ? (
                                                                    <p style={{ padding: '12px', margin: 0, fontSize: '13px', color: '#64748b' }}>Bu malzeme için hareket kaydı bulunmuyor.</p>
                                                                    ) : (

                                                                    <table style={{ width: `${DETAIL_MOVEMENT_COLUMNS.reduce((totalWidth, column) => totalWidth + (detailMovementColumnWidths[column.key] ?? DETAIL_MOVEMENT_WIDTHS[column.key]), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                                                                        <colgroup>{DETAIL_MOVEMENT_COLUMNS.map((column) => <col key={column.key} style={{ width: `${detailMovementColumnWidths[column.key] ?? DETAIL_MOVEMENT_WIDTHS[column.key]}px` }} />)}</colgroup>
                                                                        <thead>
                                                                            <tr style={{ backgroundColor: '#e0f2fe', borderBottom: '1px solid #bae6fd', color: '#0c4a6e' }}>
                                                                                {DETAIL_MOVEMENT_COLUMNS.map((column) => (
                                                                                    <SortableTh
                                                                                        key={column.key}
                                                                                        label={column.label}
                                                                                        sortKey={column.key}
                                                                                        sortConfig={detailSortConfig}
                                                                                        onSort={(key, event) => setDetailSortConfig((previous) => toggleSort(previous, key, event.shiftKey))}
                                                                                        onResizeStart={(event) => resizeColumn(event, column.key, detailMovementColumnWidths, setDetailMovementColumnWidths)}
                                                                                        style={{ padding: '8px', width: `${detailMovementColumnWidths[column.key] ?? DETAIL_MOVEMENT_WIDTHS[column.key]}px` }}
                                                                                    />
                                                                                ))}
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody>
                                                                            {sortedDetailMovements.map((mov) => {
                                                                                const isIn = mov.movementType === 1;
                                                                                return (
                                                                                    <tr
                                                                                        key={mov.id}
                                                                                        onDoubleClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            onOpenMovement?.(mov);
                                                                                        }}
                                                                                        title="İlgili hareketi açmak için çift tıkla"
                                                                                        style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                                                                                    >
                                                                                        <td style={{ padding: '8px', fontWeight: '600' }}>{mov.documentNo}</td>
                                                                                        <td style={{ padding: '8px' }}>{String(mov.movementDate || '').slice(0, 10)}</td>
                                                                                        <td style={{ padding: '8px' }}>
                                                                                            <span style={{ padding: '2px 7px', borderRadius: '999px', fontSize: '11px', fontWeight: '600', backgroundColor: isIn ? '#dcfce7' : '#fee2e2', color: isIn ? '#166534' : '#991b1b' }}>
                                                                                                {isIn ? '+ Giriş' : '- Çıkış'}
                                                                                            </span>
                                                                                        </td>
                                                                                        <td style={{ padding: '8px' }}>{mov.warehouseCode} - {mov.warehouseName}</td>
                                                                                        <td style={{ padding: '8px', fontWeight: '600' }}>{mov.quantity} {item.unit}</td>
                                                                                        <td style={{ padding: '8px' }}>{Number(mov.unitPrice).toFixed(2)}</td>
                                                                                        <td style={{ padding: '8px' }}>{Number(mov.totalAmount).toFixed(2)}</td>
                                                                                        <td style={{ padding: '8px', color: '#475569' }}>{mov.description || '-'}</td>
                                                                                    </tr>
                                                                                );
                                                                            })}
                                                                        </tbody>
                                                                    </table>
                                                                )}

                                                                {detailData.totalCount > 0 && (
                                                                    <div style={{ padding: '0 10px' }}>
                                                                        <PaginationBar
                                                                            page={detailData.page || detailPage}
                                                                            totalPages={detailData.totalPages || 1}
                                                                            totalCount={detailData.totalCount || 0}
                                                                            pageSize={detailPageSize}
                                                                            onPageChange={setDetailPage}
                                                                            onPageSizeChange={(newSize) => {
                                                                                setDetailPageSize(newSize);
                                                                                setDetailPage(1);
                                                                            }}
                                                                        />
                                                                    </div>
                                                                )}
                                                            </div>
                                                                </div>
                                                            )}
                                                            {detailTab === 'recipe' && (
                                                                <section role="tabpanel" id={`item-detail-recipe-${item.id}`} style={{ padding: 12, border: '1px solid #bae6fd', borderRadius: 6, background: '#fff' }}>
                                                                    {detailRecipeLoading ? (
                                                                        <p style={{ margin: 0, color: '#475569' }}>Reçete yükleniyor...</p>
                                                                    ) : detailRecipeError ? (
                                                                        <p role="alert" style={{ margin: 0, color: '#b91c1c' }}>{detailRecipeError}</p>
                                                                    ) : detailRecipe ? (
                                                                        <>
                                                                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                                                                                <strong>{detailRecipe.name || detailRecipe.outputItemName || 'Reçete'}</strong>
                                                                                <span style={{ color: '#475569' }}>Çıktı miktarı: {detailRecipe.outputQuantity} {item.unit}</span>
                                                                            </div>
                                                                            {detailRecipe.lines?.length ? (
                                                                                <div data-column-resize-container="true" style={{ overflowX: 'auto' }}>
                                                                                    <table style={{ width: `${DETAIL_RECIPE_COLUMNS.reduce((totalWidth, column) => totalWidth + (detailRecipeColumnWidths[column.key] ?? DETAIL_RECIPE_WIDTHS[column.key]), 0)}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
                                                                                        <colgroup>{DETAIL_RECIPE_COLUMNS.map((column) => <col key={column.key} style={{ width: `${detailRecipeColumnWidths[column.key] ?? DETAIL_RECIPE_WIDTHS[column.key]}px` }} />)}</colgroup>
                                                                                        <thead><tr style={{ background: '#f1f5f9' }}>{DETAIL_RECIPE_COLUMNS.map((column) => (
                                                                                            <ResizableTh
                                                                                                key={column.key}
                                                                                                label={column.label}
                                                                                                onResizeStart={(event) => resizeColumn(event, column.key, detailRecipeColumnWidths, setDetailRecipeColumnWidths)}
                                                                                                style={{ padding: 8, width: `${detailRecipeColumnWidths[column.key] ?? DETAIL_RECIPE_WIDTHS[column.key]}px` }}
                                                                                            />
                                                                                        ))}</tr></thead>
                                                                                        <tbody>{detailRecipe.lines.map((line) => (
                                                                                            <tr key={line.id || line.componentItemId} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                                                                <td style={{ padding: 8 }}>{line.componentItemCode || '-'}</td>
                                                                                                <td style={{ padding: 8 }}>{line.componentItemName || '-'}</td>
                                                                                                <td style={{ padding: 8 }}>{line.quantity}</td>
                                                                                                <td style={{ padding: 8 }}>{line.unit}</td>
                                                                                            </tr>
                                                                                        ))}</tbody>
                                                                                    </table>
                                                                                </div>
                                                                            ) : (
                                                                                <p style={{ margin: 0, color: '#64748b' }}>Reçetede malzeme satırı bulunmuyor.</p>
                                                                            )}
                                                                        </>
                                                                    ) : null}
                                                                </section>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    }}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>

                    {itemGrouping.groupKeys.length === 0 && <PaginationBar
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
                    <ActionButton action="edit" variant="secondary" disabled={!hasPermission('items.update')} onClick={() => openEditModal(contextMenu.item)} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Düzenle ({contextMenu.item.code}) - {shortcutMap.EDIT_RECORD}</ActionButton>
                    <ActionButton action="add" variant="secondary" disabled={!hasPermission('items.create')} onClick={openAddModal} style={{ display: 'block', width: '100%', justifyContent: 'flex-start', borderRadius: 0 }}>Yeni Malzeme Ekle ({shortcutMap.NEW_RECORD})</ActionButton>
                </div>
            )}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(760px, 96vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', textAlign: 'left', maxHeight: '92vh', overflowY: 'auto' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '16px', fontSize: '18px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                            {editingId !== null ? `Malzeme Düzenle (ID: ${editingId})` : 'Yeni Malzeme Kartı Ekle'}
                        </h2>

                        <div role="tablist" aria-label="Malzeme düzenleme sekmeleri" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px', borderBottom: '1px solid #e2e8f0' }}>
                            {[
                                ['details', 'Malzeme Bilgileri'],
                                ['recipe', 'Reçete'],
                                ['attachments', 'Dosyalar'],
                            ].map(([tab, label]) => (
                                <button
                                    key={tab}
                                    type="button"
                                    role="tab"
                                    id={`item-editor-tab-${tab}`}
                                    aria-selected={editorTab === tab}
                                    aria-controls={`item-editor-panel-${tab}`}
                                    onClick={() => setEditorTab(tab)}
                                    style={{
                                        padding: '9px 12px',
                                        border: 0,
                                        borderBottom: editorTab === tab ? '2px solid #2563eb' : '2px solid transparent',
                                        background: 'transparent',
                                        color: editorTab === tab ? '#1d4ed8' : '#475569',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <form ref={formRef} noValidate onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <ActiveCancelActions
                                submitAction={<button type="submit" style={{ padding: '9px 22px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>Tamam ({shortcutMap.SAVE_RECORD})</button>}
                                checked={formData.isActive}
                                onChange={(isActive) => setFormData((current) => ({ ...current, isActive, isDefault: isActive ? current.isDefault : false }))}
                                onCancel={() => setIsModalOpen(false)}
                                cancelLabel={`İptal (${shortcutMap.CLOSE_MODAL})`}
                            />
                            <div
                                role="tabpanel"
                                id="item-editor-panel-details"
                                aria-labelledby="item-editor-tab-details"
                                hidden={editorTab !== 'details'}
                                style={{ display: editorTab === 'details' ? 'flex' : 'none', flexDirection: 'column', gap: '12px' }}
                            >
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Malzeme Kodu *</label>
                                    <input type="text" autoFocus placeholder="Örn: MLZ-001" value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Üretici Kodu</label>
                                    <input type="text" maxLength={100} value={formData.manufacturerCode || ''} onChange={(event) => setFormData({ ...formData, manufacturerCode: event.target.value })} style={inputStyle} />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Malzeme Adı *</label>
                                    <input type="text" placeholder="Örn: Dizüstü Bilgisayar / İnşaat Demiri" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required style={inputStyle} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Birim *</label>
                                    <select value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} style={inputStyle}>
                                        {!materialUnits.some((unit) => unit.isActive && unit.name === formData.unit) && (
                                            <option value={formData.unit}>{formData.unit} (mevcut)</option>
                                        )}
                                        {materialUnits.filter((unit) => unit.isActive).map((unit) => (
                                            <option key={unit.id} value={unit.name}>{unit.name} ({unit.code})</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Tür</label>
                                    <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} style={inputStyle}>
                                        <option value="Sarf Malzeme">Sarf Malzeme</option>
                                        <option value="Demirbaş">Demirbaş</option>
                                        <option value="Hammadde">Hammadde</option>
                                        <option value="Ticari Mal">Ticari Mal</option>
                                        <option value="Yarı Mamül">Yarı Mamül</option>
                                        <option value="Mamül">Mamül</option>
                                        <option value="Hizmet / Hakediş">Hizmet / Hakediş</option>
                                        <option value="Genel">Genel</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kategori</label>
                                    <select value={formData.materialCategoryId} onChange={(event) => setFormData({ ...formData, materialCategoryId: event.target.value })} style={inputStyle}>
                                        <option value="">Seçiniz</option>
                                        {availableCategories.map((category) => (
                                            <option key={category.id} value={category.id}>{category.code} - {category.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kapsam</label>
                                    <select value={formData.materialScopeId} onChange={(event) => setFormData({
                                        ...formData,
                                        materialScopeId: event.target.value,
                                        materialGroupId: '',
                                        materialSubgroupId: '',
                                    })} style={inputStyle}>
                                        <option value="">Seçiniz</option>
                                        {availableScopes.map((scope) => (
                                            <option key={scope.id} value={scope.id}>{scope.code} - {scope.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Grup</label>
                                    <select value={formData.materialGroupId} onChange={(event) => setFormData({
                                        ...formData,
                                        materialGroupId: event.target.value,
                                        materialSubgroupId: '',
                                    })} style={inputStyle} disabled={!formData.materialScopeId}>
                                        <option value="">Seçiniz</option>
                                        {availableGroups.map((group) => (
                                            <option key={group.id} value={group.id}>{group.code} - {group.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Alt Grup</label>
                                    <select value={formData.materialSubgroupId} onChange={(event) => setFormData({ ...formData, materialSubgroupId: event.target.value })} style={inputStyle} disabled={!formData.materialGroupId}>
                                        <option value="">Seçiniz</option>
                                        {availableSubgroups.map((subgroup) => (
                                            <option key={subgroup.id} value={subgroup.id}>{subgroup.code} - {subgroup.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', textAlign: 'left' }}>Kritik Stok Sınırı</label>
                                    <input type="number" step="0.01" min="0" value={formData.minimumStockLevel} onChange={(e) => setFormData({ ...formData, minimumStockLevel: e.target.value })} style={inputStyle} />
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

                            <section style={{ display: 'grid', gap: '10px', padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px' }}>
                                    <label style={{ display: 'grid', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
                                        Özel Kod
                                        <select value={formData.materialSpecialCodeId} onChange={(event) => setFormData({ ...formData, materialSpecialCodeId: event.target.value })} style={inputStyle}>
                                            <option value="">Seçiniz</option>
                                            {availableSpecialCodes.map((specialCode) => (
                                                <option key={specialCode.id} value={specialCode.id}>{specialCode.groupCode} · {specialCode.code} - {specialCode.name}</option>
                                            ))}
                                        </select>
                                    </label>
                                    <div />
                                    <div />
                                    <div />
                                </div>
                                {[SPECIAL_CODE_FIELDS.slice(0, 4), SPECIAL_CODE_FIELDS.slice(4, 8), SPECIAL_CODE_FIELDS.slice(8, 12)].map((row, rowIndex) => (
                                    <div key={rowIndex} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px' }}>
                                        {row.map(({ key, label }) => (
                                            <label key={key} style={{ display: 'grid', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
                                                {label}
                                                <input
                                                    type="text"
                                                    maxLength={100}
                                                    value={formData[key] || ''}
                                                    onChange={(event) => setFormData({ ...formData, [key]: event.target.value })}
                                                    style={inputStyle}
                                                />
                                            </label>
                                        ))}
                                    </div>
                                ))}
                            </section>
                            </div>

                            <div
                                role="tabpanel"
                                id="item-editor-panel-recipe"
                                aria-labelledby="item-editor-tab-recipe"
                                hidden={editorTab !== 'recipe'}
                                style={{ display: editorTab === 'recipe' ? 'block' : 'none' }}
                            >
                                {/mamül|mamul/iu.test(formData.category) ? (
                                <section style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                        <div>
                                            <strong style={{ fontSize: '14px' }}>Reçete</strong>
                                            <div style={{ marginTop: '2px', fontSize: '12px', color: '#64748b' }}>Bu mamülün/yarı mamülün kullanılan malzemelerini belirleyin.</div>
                                        </div>
                                        <ActionButton
                                            action="add"
                                            variant="secondary"
                                            onClick={() => setRecipeLines((current) => [...current, { componentItemId: '', quantity: '1', unit: 'Adet' }])}
                                        >
                                            Malzeme Satırı Ekle
                                        </ActionButton>
                                    </div>
                                    {recipeLoaded === false && editingId !== null && (
                                        <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>Reçete yükleniyor...</div>
                                    )}
                                    {recipeLines.length === 0 ? (
                                        <div style={{ padding: '12px', textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: '6px', fontSize: '13px' }}>
                                            Reçete satırı eklenmedi.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'grid', gap: '8px' }}>
                                            {recipeLines.map((line, index) => (
                                                <div key={index} style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 2fr) 110px 100px auto', gap: '8px', alignItems: 'center' }}>
                                                    <select
                                                        value={line.componentItemId}
                                                        onChange={(event) => setRecipeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, componentItemId: event.target.value } : item))}
                                                        style={inputStyle}
                                                    >
                                                        <option value="">Malzeme seçin</option>
                                                        {items.filter((item) => item.isActive && (editingId === null || Number(item.id) !== Number(editingId))).map((item) => (
                                                            <option key={item.id} value={item.id}>{item.code} - {item.name}</option>
                                                        ))}
                                                    </select>
                                                    <input
                                                        type="number"
                                                        min="0.000001"
                                                        step="0.000001"
                                                        value={line.quantity}
                                                        onChange={(event) => setRecipeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))}
                                                        style={inputStyle}
                                                    />
                                                    <select
                                                        value={line.unit}
                                                        onChange={(event) => setRecipeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unit: event.target.value } : item))}
                                                        style={inputStyle}
                                                    >
                                                        {!materialUnits.some((unit) => unit.isActive && unit.name === line.unit) && (
                                                            <option value={line.unit}>{line.unit} (mevcut)</option>
                                                        )}
                                                        {materialUnits.filter((unit) => unit.isActive).map((unit) => (
                                                            <option key={unit.id} value={unit.name}>{unit.name} ({unit.code})</option>
                                                        ))}
                                                    </select>
                                                    <ActionButton
                                                        action="delete"
                                                        variant="danger"
                                                        onClick={() => setRecipeLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                                                    >
                                                        Sil
                                                    </ActionButton>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                                ) : (
                                    <p style={{ margin: 0, padding: '14px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc', color: '#64748b' }}>
                                        Reçete yalnızca mamül ve yarı mamül malzemeler için kullanılabilir.
                                    </p>
                                )}
                            </div>

                            <div
                                role="tabpanel"
                                id="item-editor-panel-attachments"
                                aria-labelledby="item-editor-tab-attachments"
                                hidden={editorTab !== 'attachments'}
                                style={{ display: editorTab === 'attachments' ? 'block' : 'none' }}
                            >
                                {editingId !== null ? (
                                    <EntityAttachments entityType="items" entityId={editingId} permissionModule="items" embedded onSaveRef={attachmentSaveRef} />
                                ) : (
                                    <p style={{ margin: 0, padding: '14px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc', color: '#64748b' }}>
                                        Dosya eklemek için önce malzeme kartını kaydedin, ardından düzenleme ekranını açın.
                                    </p>
                                )}
                            </div>

                            {error && <div role="alert" style={{ color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ItemsPage;
