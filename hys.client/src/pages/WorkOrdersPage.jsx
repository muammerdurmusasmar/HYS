import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, localizeApiMessage } from '../apiClient';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import ExcelExportButton from '../components/ExcelExportButton';
import GroupedTableRows from '../components/GroupedTableRows';
import PaginationBar, { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import useColumnLayout from '../hooks/useColumnLayout';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView, { PageFilterGroup } from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import { filterWorkOrders } from '../utils/workOrderFilters';
import { fetchWorkOrderData } from '../utils/workOrderData';

const API_URL = 'https://localhost:7027/api/work-orders';
const ITEMS_API_URL = 'https://localhost:7027/api/items';
const WAREHOUSES_API_URL = 'https://localhost:7027/api/warehouses';
const PERSONNEL_API_URL = 'https://localhost:7027/api/personnel';

const columns = [
    { key: 'number', label: 'İş Emri No', value: (row) => row.number },
    { key: 'title', label: 'Konu', value: (row) => row.title },
    { key: 'typeName', label: 'İş Emri Türü', value: (row) => row.type?.name || '-' },
    { key: 'workTypeName', label: 'İş Tipi', value: (row) => row.workType?.name || '-' },
    { key: 'priorityName', label: 'İş Önceliği', value: (row) => row.priority?.name || '-' },
    { key: 'statusName', label: 'Durum', value: (row) => row.status?.name || '-' },
    { key: 'assetCode', label: 'Varlık Kodu', value: (row) => row.asset?.code || '-' },
    { key: 'assetName', label: 'Varlık', value: (row) => row.asset?.name || 'Genel bakım' },
    { key: 'assetCategory', label: 'Kategori', value: (row) => row.asset?.category || '-' },
    { key: 'assetBrand', label: 'Marka', value: (row) => row.asset?.brand || '-' },
    { key: 'assetModel', label: 'Model', value: (row) => row.asset?.model || '-' },
    { key: 'assetPlate', label: 'Araç Plaka', value: (row) => row.asset?.plateNumber || '-' },
    { key: 'assetEngineNumber', label: 'Motor No', value: (row) => row.asset?.engineNumber || '-' },
    { key: 'assetChassisNumber', label: 'Şase No', value: (row) => row.asset?.chassisNumber || '-' },
    { key: 'assetOwner', label: 'Sahip', value: (row) => row.asset?.ownerName || '-' },
    { key: 'requestedAtUtc', label: 'Talep Tarihi', value: (row) => formatDate(row.requestedAtUtc) },
    { key: 'plannedStartAtUtc', label: 'Planlanan Başlangıç', value: (row) => formatDate(row.plannedStartAtUtc) },
    { key: 'plannedEndAtUtc', label: 'Planlanan Bitiş', value: (row) => formatDate(row.plannedEndAtUtc) },
    { key: 'waitingReasonName', label: 'Bekleme Nedeni', value: (row) => row.waitingReason?.name || '-' },
    { key: 'description', label: 'Talep Açıklaması', value: (row) => row.description || '-' },
];
const COLUMN_KEYS = columns.map((column) => column.key);
const DEFAULT_WIDTHS = {
    number: 140, title: 220, typeName: 150, workTypeName: 130,
    priorityName: 130, statusName: 140, assetCode: 130, assetName: 180,
    assetCategory: 130, assetBrand: 120, assetModel: 120, assetPlate: 130,
    assetEngineNumber: 140, assetChassisNumber: 140, assetOwner: 160,
    requestedAtUtc: 140, plannedStartAtUtc: 160, plannedEndAtUtc: 150,
    waitingReasonName: 150, description: 240,
};
const EMPTY_FILTERS = {
    search: '',
    statusId: '',
    typeId: '',
    workTypeId: '',
    priorityId: '',
    assetCategory: '',
    assetBrand: '',
    assetModel: '',
    requestedFrom: '',
    requestedTo: '',
};

const emptyForm = {
    title: '',
    description: '',
    assetId: '',
    statusId: '',
    priorityId: '',
    typeId: '',
    workTypeId: '',
    waitingReasonId: '',
    requestedAtUtc: todayDateInput(),
    plannedStartAtUtc: '',
    plannedEndAtUtc: '',
};
const emptyMaterialForm = { itemId: '', warehouseId: '', quantity: '', unitPrice: '0', description: '' };
const emptyPersonnelForm = { personnelId: '', hoursWorked: '', description: '' };
const emptyServiceForm = { name: '', quantity: '1', unitPrice: '0', description: '' };

function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('tr-TR');
}

function asDateInput(value) {
    return value ? String(value).slice(0, 10) : '';
}

function todayDateInput() {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
}

function dateToUtc(value) {
    return value ? `${value}T00:00:00.000Z` : null;
}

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

function WorkOrdersPage() {
    const [orders, setOrders] = useState([]);
    const [lookups, setLookups] = useState({ definitions: [], assets: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [sortConfig, setSortConfig] = useState({ key: 'requestedAtUtc', direction: 'desc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [selectedId, setSelectedId] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyForm);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [detailTab, setDetailTab] = useState('main');
    const [detailError, setDetailError] = useState('');
    const [detailLoading, setDetailLoading] = useState(false);
    const [orderMaterials, setOrderMaterials] = useState([]);
    const [orderPersonnel, setOrderPersonnel] = useState([]);
    const [orderServices, setOrderServices] = useState([]);
    const [detailLookups, setDetailLookups] = useState({ items: [], warehouses: [], personnel: [] });
    const [materialForm, setMaterialForm] = useState(emptyMaterialForm);
    const [editingMaterialId, setEditingMaterialId] = useState(null);
    const [addingMaterialLine, setAddingMaterialLine] = useState(false);
    const [personnelForm, setPersonnelForm] = useState(emptyPersonnelForm);
    const [editingPersonnelId, setEditingPersonnelId] = useState(null);
    const [addingPersonnelLine, setAddingPersonnelLine] = useState(false);
    const [serviceForm, setServiceForm] = useState(emptyServiceForm);
    const [editingServiceId, setEditingServiceId] = useState(null);
    const [addingServiceLine, setAddingServiceLine] = useState(false);
    const [draftMaterials, setDraftMaterials] = useState([]);
    const [draftServices, setDraftServices] = useState([]);
    const [columnWidths, setColumnWidths] = useTablePreferences('work-orders', DEFAULT_WIDTHS);
    const columnLayout = useColumnLayout('work-orders', COLUMN_KEYS);
    const grouping = useTableGrouping('work-orders', COLUMN_KEYS);
    const canCreate = hasPermission('work-orders.create');
    const canUpdate = hasPermission('work-orders.update');
    const canViewCosts = hasPermission('work-orders.cost.read');
    const canManageMaterials = hasPermission('work-orders.material-issue');
    const statuses = lookups.definitions
        .filter((definition) => definition.kind === 'status' && definition.isActive !== false)
        .sort((left, right) => {
            if (Boolean(left.isDefault) !== Boolean(right.isDefault)) return left.isDefault ? -1 : 1;
            return String(left.name).localeCompare(String(right.name), 'tr');
        });
    const selectedOrder = orders.find((order) => order.id === selectedId);
    const selectedAsset = lookups.assets.find((asset) => String(asset.id) === formData.assetId);

    const applyLoadedData = useCallback((result) => {
        setOrders(result.orders);
        setLookups(result.lookups);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const result = await fetchWorkOrderData(apiFetch, API_URL, getErrorMessage, false);
                if (!cancelled) applyLoadedData(result);
            } catch (loadError) {
                if (!cancelled) setError(`İş emirleri yüklenemedi: ${loadError.message}`);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [applyLoadedData]);

    const refresh = async () => {
        setLoading(true);
        setError('');
        try {
            const result = await fetchWorkOrderData(apiFetch, API_URL, getErrorMessage, false);
            applyLoadedData(result);
        } catch (loadError) {
            setError(`İş emirleri yüklenemedi: ${loadError.message}`);
        } finally {
            setLoading(false);
        }
    };

    const filteredRows = useMemo(() => filterWorkOrders(orders, filters), [filters, orders]);

    const sortedRows = useMemo(
        () => sortRows(filteredRows, sortConfig, (row, key) => {
            if (key === 'assetCode') return row.asset?.code || '';
            if (key === 'assetName') return row.asset?.name || '';
            if (key === 'assetCategory') return row.asset?.category || '';
            if (key === 'assetBrand') return row.asset?.brand || '';
            if (key === 'assetModel') return row.asset?.model || '';
            if (key === 'assetPlate') return row.asset?.plateNumber || '';
            if (key === 'assetEngineNumber') return row.asset?.engineNumber || '';
            if (key === 'assetChassisNumber') return row.asset?.chassisNumber || '';
            if (key === 'assetOwner') return row.asset?.ownerName || '';
            if (key === 'statusName') return row.status?.name || '';
            if (key === 'priorityName') return row.priority?.name || '';
            if (key === 'typeName') return row.type?.name || '';
            if (key === 'workTypeName') return row.workType?.name || '';
            if (key === 'waitingReasonName') return row.waitingReason?.name || '';
            return row[key];
        }),
        [filteredRows, sortConfig]
    );
    const pagination = paginateRows(sortedRows, page, pageSize);
    const grouped = hasPermission('work-orders.report') && grouping.groupKeys.length > 0;
    const tableRows = grouped ? sortedRows : pagination.pagedRows;
    const orderedColumns = columnLayout.columnOrder
        .map((key) => columns.find((column) => column.key === key))
        .filter(Boolean);
    const visibleColumns = orderedColumns.filter((column) => !columnLayout.hiddenColumns.includes(column.key));
    const totalColumnWidth = visibleColumns.reduce((total, column) => total + (columnWidths[column.key] ?? 120), 0);
    const hasStatusDefinitions = statuses.length > 0;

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

    const openNew = async () => {
        if (!canCreate) return;
        setError('');
        setEditingId(null);
        setDraftMaterials([]);
        setDraftServices([]);
        setMaterialForm(emptyMaterialForm);
        setServiceForm(emptyServiceForm);
        setFormData({
            ...emptyForm,
            statusId: (() => {
                const defaultStatus = statuses.find((status) => status.isActive && status.isDefault);
                const activeStatus = statuses.find((status) => status.isActive);
                return String((defaultStatus || activeStatus)?.id || '');
            })(),
            requestedAtUtc: todayDateInput(),
        });
        setIsModalOpen(true);
        try {
            const [itemsResponse, warehousesResponse] = await Promise.all([
                apiFetch(ITEMS_API_URL),
                apiFetch(WAREHOUSES_API_URL),
            ]);
            if (itemsResponse.ok && warehousesResponse.ok) {
                const [items, warehouses] = await Promise.all([itemsResponse.json(), warehousesResponse.json()]);
                setDetailLookups((current) => ({ ...current, items, warehouses }));
            }
        } catch {
            setError('Malzeme ve depo seçim listeleri yüklenemedi.');
        }
    };

    const openEdit = (order) => {
        if (!order || !canUpdate) return;
        setError('');
        setEditingId(order.id);
        setDraftMaterials([]);
        setDraftServices([]);
        setFormData({
            title: order.title || '',
            description: order.description || '',
            assetId: order.assetId ? String(order.assetId) : '',
            statusId: String(order.statusId),
            priorityId: order.priorityId ? String(order.priorityId) : '',
            typeId: order.typeId ? String(order.typeId) : '',
            workTypeId: order.workTypeId ? String(order.workTypeId) : '',
            waitingReasonId: order.waitingReasonId ? String(order.waitingReasonId) : '',
            requestedAtUtc: asDateInput(order.requestedAtUtc),
            plannedStartAtUtc: asDateInput(order.plannedStartAtUtc),
            plannedEndAtUtc: asDateInput(order.plannedEndAtUtc),
        });
        setSelectedId(order.id);
        setDetailError('');
        setDetailTab('main');
        setIsDetailsOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        const isEdit = editingId !== null;
        if (isEdit ? !canUpdate : !canCreate) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        const payload = {
            ...formData,
            assetId: formData.assetId ? Number(formData.assetId) : null,
            statusId: Number(formData.statusId),
            priorityId: formData.priorityId ? Number(formData.priorityId) : null,
            typeId: formData.typeId ? Number(formData.typeId) : null,
            workTypeId: formData.workTypeId ? Number(formData.workTypeId) : null,
            waitingReasonId: formData.waitingReasonId ? Number(formData.waitingReasonId) : null,
            requestedAtUtc: dateToUtc(formData.requestedAtUtc),
            plannedStartAtUtc: dateToUtc(formData.plannedStartAtUtc),
            plannedEndAtUtc: dateToUtc(formData.plannedEndAtUtc),
            ...(isEdit ? {} : {
                materialLines: draftMaterials.map((line) => ({
                    itemId: Number(line.itemId),
                    warehouseId: Number(line.warehouseId),
                    quantity: Number(line.quantity),
                    unitPrice: canViewCosts ? Number(line.unitPrice || 0) : 0,
                    description: line.description || null,
                })),
                serviceLines: draftServices.map((line) => ({
                    name: line.name.trim(),
                    quantity: Number(line.quantity),
                    unitPrice: canViewCosts ? Number(line.unitPrice || 0) : 0,
                    description: line.description || null,
                })),
            }),
        };
        try {
            const response = await apiFetch(isEdit ? `${API_URL}/${editingId}` : API_URL, {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri kaydedilemedi.'));
            const saved = await response.json();
            setOrders((current) => {
                const next = isEdit
                    ? current.map((order) => order.id === saved.id ? saved : order)
                    : [saved, ...current];
                return next.sort((left, right) => new Date(right.requestedAtUtc) - new Date(left.requestedAtUtc));
            });
            setSelectedId(saved.id);
            if (isEdit) {
                setIsDetailsOpen(false);
            } else {
                setIsModalOpen(false);
            }
            if (!isEdit) await refresh();
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const updateForm = (field, value) => setFormData((current) => ({ ...current, [field]: value }));
    const addDraftMaterial = () => {
        if (!materialForm.itemId || !materialForm.warehouseId || Number(materialForm.quantity) <= 0) {
            setError('Malzeme, depo ve pozitif miktar seçilmelidir.');
            return;
        }
        setDraftMaterials((current) => [...current, { ...materialForm }]);
        setMaterialForm(emptyMaterialForm);
        setError('');
    };
    const addDraftService = () => {
        if (!serviceForm.name.trim() || Number(serviceForm.quantity) <= 0) {
            setError('Hizmet adı ve pozitif miktar girilmelidir.');
            return;
        }
        setDraftServices((current) => [...current, { ...serviceForm }]);
        setServiceForm(emptyServiceForm);
        setError('');
    };
    const groups = [
        { key: 'assetName', label: 'Varlık' },
        { key: 'statusName', label: 'Durum' },
        { key: 'priorityName', label: 'Öncelik' },
        { key: 'typeName', label: 'Tür' },
        { key: 'workTypeName', label: 'İş Tipi' },
    ];
    const uniqueAssetValues = (key) => [...new Set(lookups.assets.map((asset) => asset[key]).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, 'tr-TR'));
    const availableModels = uniqueAssetValues('model')
        .filter((model) => !filters.assetBrand || lookups.assets.some((asset) => asset.model === model && asset.brand === filters.assetBrand));
    const definitionsOf = (kind) => lookups.definitions.filter((definition) => definition.kind === kind);
    const updateFilter = (field, value) => {
        setFilters((current) => ({ ...current, [field]: value, ...(field === 'assetBrand' ? { assetModel: '' } : {}) }));
        setPage(1);
    };
    const loadOrderDetails = async (orderId, tab = detailTab) => {
        setDetailLoading(true);
        setDetailError('');
        try {
            if (tab === 'materials') {
                const [linesResponse, itemsResponse, warehousesResponse] = await Promise.all([
                    apiFetch(`${API_URL}/${orderId}/material-issue`),
                    apiFetch(ITEMS_API_URL),
                    apiFetch(WAREHOUSES_API_URL),
                ]);
                if (!linesResponse.ok) throw new Error(await getErrorMessage(linesResponse, 'İş emri malzemeleri yüklenemedi.'));
                if (!itemsResponse.ok) throw new Error(await getErrorMessage(itemsResponse, 'Malzeme listesi yüklenemedi.'));
                if (!warehousesResponse.ok) throw new Error(await getErrorMessage(warehousesResponse, 'Depo listesi yüklenemedi.'));
                setOrderMaterials(await linesResponse.json());
                const [items, warehouses] = await Promise.all([itemsResponse.json(), warehousesResponse.json()]);
                setDetailLookups((current) => ({ ...current, items, warehouses }));
            } else if (tab === 'personnel') {
                const [linesResponse, personnelResponse] = await Promise.all([
                    apiFetch(`${API_URL}/${orderId}/personnel`),
                    apiFetch(`${PERSONNEL_API_URL}`),
                ]);
                if (!linesResponse.ok) throw new Error(await getErrorMessage(linesResponse, 'İş emri çalışanları yüklenemedi.'));
                if (!personnelResponse.ok) throw new Error(await getErrorMessage(personnelResponse, 'Personel listesi yüklenemedi.'));
                const [lines, personnel] = await Promise.all([linesResponse.json(), personnelResponse.json()]);
                setOrderPersonnel(lines);
                setDetailLookups((current) => ({ ...current, personnel }));
            } else {
                const response = await apiFetch(`${API_URL}/${orderId}/services`);
                if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri hizmetleri yüklenemedi.'));
                setOrderServices(await response.json());
            }
        } catch (loadError) {
            setDetailError(loadError.message);
        } finally {
            setDetailLoading(false);
        }
    };
    const switchDetailTab = async (tab) => {
        setDetailTab(tab);
        setMaterialForm(emptyMaterialForm);
        setPersonnelForm(emptyPersonnelForm);
        setServiceForm(emptyServiceForm);
        setEditingMaterialId(null);
        setAddingMaterialLine(false);
        setEditingPersonnelId(null);
        setAddingPersonnelLine(false);
        setEditingServiceId(null);
        setAddingServiceLine(false);
        if (tab !== 'main' && selectedOrder) await loadOrderDetails(selectedOrder.id, tab);
    };
    const saveMaterialLine = async (event) => {
        event.preventDefault();
        if (!selectedOrder || !canManageMaterials) return;
        const payload = {
            itemId: Number(materialForm.itemId),
            warehouseId: Number(materialForm.warehouseId),
            quantity: Number(materialForm.quantity),
            unitPrice: canViewCosts ? Number(materialForm.unitPrice || 0) : 0,
            description: materialForm.description || null,
        };
        try {
            const response = await apiFetch(
                `${API_URL}/${selectedOrder.id}/material-issue${editingMaterialId ? `/${editingMaterialId}` : ''}`,
                {
                    method: editingMaterialId ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Malzeme satırı kaydedilemedi.'));
            setMaterialForm(emptyMaterialForm);
            setEditingMaterialId(null);
            setAddingMaterialLine(false);
            await loadOrderDetails(selectedOrder.id, 'materials');
        } catch (saveError) {
            setDetailError(saveError.message);
        }
    };
    const deleteMaterialLine = async (lineId) => {
        if (!selectedOrder || !canManageMaterials) return;
        try {
            const response = await apiFetch(`${API_URL}/${selectedOrder.id}/material-issue/${lineId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Malzeme satırı silinemedi.'));
            await loadOrderDetails(selectedOrder.id, 'materials');
        } catch (deleteError) {
            setDetailError(deleteError.message);
        }
    };
    const savePersonnelLine = async (event) => {
        event.preventDefault();
        if (!selectedOrder || !canUpdate) return;
        const payload = editingPersonnelId
            ? { hoursWorked: personnelForm.hoursWorked === '' ? null : Number(personnelForm.hoursWorked), description: personnelForm.description || null }
            : { personnelId: Number(personnelForm.personnelId), hoursWorked: personnelForm.hoursWorked === '' ? null : Number(personnelForm.hoursWorked), description: personnelForm.description || null };
        try {
            const response = await apiFetch(
                `${API_URL}/${selectedOrder.id}/personnel${editingPersonnelId ? `/${editingPersonnelId}` : ''}`,
                {
                    method: editingPersonnelId ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri personeli kaydedilemedi.'));
            setPersonnelForm(emptyPersonnelForm);
            setEditingPersonnelId(null);
            setAddingPersonnelLine(false);
            await loadOrderDetails(selectedOrder.id, 'personnel');
        } catch (saveError) {
            setDetailError(saveError.message);
        }
    };
    const deletePersonnelLine = async (lineId) => {
        if (!selectedOrder || !canUpdate) return;
        try {
            const response = await apiFetch(`${API_URL}/${selectedOrder.id}/personnel/${lineId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri personeli kaldırılamadı.'));
            await loadOrderDetails(selectedOrder.id, 'personnel');
        } catch (deleteError) {
            setDetailError(deleteError.message);
        }
    };
    const saveServiceLine = async (event) => {
        event.preventDefault();
        if (!selectedOrder || !canUpdate) return;
        const payload = {
            name: serviceForm.name.trim(),
            quantity: Number(serviceForm.quantity),
            unitPrice: canViewCosts ? Number(serviceForm.unitPrice || 0) : 0,
            description: serviceForm.description || null,
        };
        try {
            const response = await apiFetch(
                `${API_URL}/${selectedOrder.id}/services${editingServiceId ? `/${editingServiceId}` : ''}`,
                {
                    method: editingServiceId ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri hizmeti kaydedilemedi.'));
            setServiceForm(emptyServiceForm);
            setEditingServiceId(null);
            setAddingServiceLine(false);
            await loadOrderDetails(selectedOrder.id, 'services');
        } catch (saveError) {
            setDetailError(saveError.message);
        }
    };
    const deleteServiceLine = async (lineId) => {
        if (!selectedOrder || !canUpdate) return;
        try {
            const response = await apiFetch(`${API_URL}/${selectedOrder.id}/services/${lineId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'İş emri hizmeti kaldırılamadı.'));
            await loadOrderDetails(selectedOrder.id, 'services');
        } catch (deleteError) {
            setDetailError(deleteError.message);
        }
    };
    if (isFilterView) {
        return (
            <PageFilterView
                title="İş Emirleri"
                onApply={() => { setPage(1); setIsFilterView(false); }}
                onClear={() => { setFilters(EMPTY_FILTERS); setPage(1); }}
            >
                <PageFilterGroup title="İş Emri">
                    <label className="hys-page-filter-field">
                        İş emri no, konu veya açıklama
                        <input type="search" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} />
                    </label>
                    <FilterSelect
                        label="İş Emri Durumu"
                        value={filters.statusId}
                        onChange={(value) => updateFilter('statusId', value)}
                        options={definitionsOf('status').map((item) => ({ value: item.id, label: item.name }))}
                    />
                    <FilterSelect
                        label="İş Emri Türü"
                        value={filters.typeId}
                        onChange={(value) => updateFilter('typeId', value)}
                        options={definitionsOf('type').map((item) => ({ value: item.id, label: item.name }))}
                    />
                    <FilterSelect
                        label="İş Tipi"
                        value={filters.workTypeId}
                        onChange={(value) => updateFilter('workTypeId', value)}
                        options={definitionsOf('work-type').map((item) => ({ value: item.id, label: item.name }))}
                    />
                    <FilterSelect
                        label="İş Önceliği"
                        value={filters.priorityId}
                        onChange={(value) => updateFilter('priorityId', value)}
                        options={definitionsOf('priority').map((item) => ({ value: item.id, label: item.name }))}
                    />
                    <label className="hys-page-filter-field">
                        Talep Tarihi Başlangıç
                        <input type="date" value={filters.requestedFrom} onChange={(event) => updateFilter('requestedFrom', event.target.value)} />
                    </label>
                    <label className="hys-page-filter-field">
                        Talep Tarihi Bitiş
                        <input type="date" value={filters.requestedTo} onChange={(event) => updateFilter('requestedTo', event.target.value)} />
                    </label>
                </PageFilterGroup>
                <PageFilterGroup title="Varlık">
                    <FilterSelect
                        label="Kategori"
                        value={filters.assetCategory}
                        onChange={(value) => updateFilter('assetCategory', value)}
                        options={uniqueAssetValues('category').map((value) => ({ value, label: value }))}
                    />
                    <FilterSelect
                        label="Marka"
                        value={filters.assetBrand}
                        onChange={(value) => updateFilter('assetBrand', value)}
                        options={uniqueAssetValues('brand').map((value) => ({ value, label: value }))}
                    />
                    <FilterSelect
                        label="Model"
                        value={filters.assetModel}
                        onChange={(value) => updateFilter('assetModel', value)}
                        options={availableModels.map((value) => ({ value, label: value }))}
                    />
                </PageFilterGroup>
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', backgroundColor: '#ffffff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>İş Emirleri</h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>

            {error && <div role="alert" style={{ padding: '12px', marginBottom: '16px' }}>{error}</div>}
            {!error && !hasStatusDefinitions && !loading && (
                <div role="status" style={{ padding: '12px', marginBottom: '16px', backgroundColor: '#fef3c7', color: '#92400e' }}>
                    İş emri oluşturmadan önce Bakım Yönetimi &gt; Tanımlar &gt; İş Emri Durumları listesini tanımlayın.
                </div>
            )}
            {!loading && (
                <>
                    <div className="hys-table-actions" role="toolbar" aria-label="İş emirleri tablosu işlemleri">
                        <ActionButton action="add" disabled={!canCreate || !hasStatusDefinitions} onClick={openNew}>Yeni İş Emri</ActionButton>
                        <ActionButton action="edit" variant="edit" disabled={!selectedOrder || !canUpdate} onClick={() => openEdit(selectedOrder)}>Düzenle</ActionButton>
                        <ExcelExportButton
                            permissionModule="work-orders"
                            rows={sortedRows}
                            fileName="Is_Emirleri"
                            sheetName="İş Emirleri"
                            columns={visibleColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))}
                        />
                        <ColumnVisibilityMenu
                            columns={columns}
                            hiddenColumns={columnLayout.hiddenColumns}
                            setHiddenColumns={columnLayout.setHiddenColumns}
                            draggedColumn={columnLayout.draggedColumn}
                            setDraggedColumn={columnLayout.setDraggedColumn}
                        />
                        <ListToolbarCount>Filtrelenen: <strong>{pagination.totalCount}</strong> / Toplam: <strong>{orders.length}</strong></ListToolbarCount>
                    </div>
                    <ColumnGroupingBar
                        permissionModule="work-orders"
                        columns={groups}
                        groupKeys={grouping.groupKeys}
                        setGroupKeys={grouping.setGroupKeys}
                    />
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                        <table style={{ width: `${totalColumnWidth}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                            <colgroup>{visibleColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}</colgroup>
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                                    {visibleColumns.map((column) => (
                                        <SortableTh
                                            key={column.key}
                                            label={column.label}
                                            sortKey={column.key}
                                            sortConfig={sortConfig}
                                            onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))}
                                            onResizeStart={(event) => resizeColumn(event, column.key)}
                                            onColumnDragStart={columnLayout.setDraggedColumn}
                                            onColumnDrop={columnLayout.moveColumn}
                                            style={{ width: `${columnWidths[column.key] ?? 120}px` }}
                                        />
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {tableRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={visibleColumns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                            {orders.length === 0 ? 'Henüz iş emri yok.' : 'Arama kriterine uygun iş emri bulunamadı.'}
                                        </td>
                                    </tr>
                                ) : (
                                    <GroupedTableRows
                                        rows={tableRows}
                                        groupKeys={grouped ? grouping.groupKeys : []}
                                        columns={groups}
                                        getGroupValue={(row, key) => {
                                            if (key === 'assetName') return row.asset?.name || 'Genel bakım';
                                            if (key === 'statusName') return row.status?.name || '-';
                                            if (key === 'priorityName') return row.priority?.name || '-';
                                            if (key === 'workTypeName') return row.workType?.name || '-';
                                            return row.type?.name || '-';
                                        }}
                                        colSpan={visibleColumns.length}
                                        renderRow={(order) => (
                                            <tr
                                                key={order.id}
                                                onClick={() => setSelectedId(order.id === selectedId ? null : order.id)}
                                                onDoubleClick={() => openEdit(order)}
                                                style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: order.id === selectedId ? '#dbeafe' : '#ffffff', cursor: 'pointer' }}
                                            >
                                                {visibleColumns.map((column) => (
                                                    <td key={column.key} title={String(column.value(order))} style={{ padding: '10px', fontWeight: column.key === 'number' ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {column.key === 'statusName'
                                                            ? <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#dbeafe', color: '#1e40af', fontSize: '12px' }}>{column.value(order)}</span>
                                                            : column.value(order)}
                                                    </td>
                                                ))}
                                            </tr>
                                        )}
                                    />
                                )}
                            </tbody>
                        </table>
                    </div>
                    {!grouped && (
                        <PaginationBar
                            page={pagination.safePage}
                            totalPages={pagination.totalPages}
                            totalCount={pagination.totalCount}
                            pageSize={pagination.safeSize}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                        />
                    )}
                </>
            )}
            {loading && <p style={{ color: '#64748b' }}>İş emirleri yükleniyor...</p>}

            {isModalOpen && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(680px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '24px', borderRadius: '12px', backgroundColor: '#ffffff', color: '#1e293b', boxShadow: '0 12px 32px rgba(0,0,0,0.2)' }}>
                        <h2 style={{ margin: '0 0 16px', paddingBottom: '10px', borderBottom: '1px solid #e2e8f0', fontSize: '18px' }}>
                            {editingId ? `İş Emri Düzenle (${orders.find((order) => order.id === editingId)?.number})` : 'Yeni İş Emri'}
                        </h2>
                        <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                            <ActiveCancelActions
                                submitAction={<ActionButton action="save" type="submit">Kaydet</ActionButton>}
                                onCancel={() => setIsModalOpen(false)}
                            />
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                Konu *
                                <input required maxLength={150} value={formData.title} onChange={(event) => updateForm('title', event.target.value)} style={fieldStyle} />
                            </label>
                            <SelectField label="Durum *" required value={formData.statusId} onChange={(value) => updateForm('statusId', value)} options={statuses} />
                            <SelectField label="Öncelik" value={formData.priorityId} onChange={(value) => updateForm('priorityId', value)} options={definitionsOf('priority')} />
                            <SelectField label="İş Emri Türü" value={formData.typeId} onChange={(value) => updateForm('typeId', value)} options={definitionsOf('type')} />
                            <SelectField label="İş Tipi" value={formData.workTypeId} onChange={(value) => updateForm('workTypeId', value)} options={definitionsOf('work-type')} />
                            <SelectField label="Bekleme Nedeni" value={formData.waitingReasonId} onChange={(value) => updateForm('waitingReasonId', value)} options={definitionsOf('waiting-reason')} />
                            <SelectField label="Varlık" value={formData.assetId} onChange={(value) => updateForm('assetId', value)} options={lookups.assets.map((asset) => ({ id: asset.id, name: `${asset.code} - ${asset.name}${asset.plateNumber ? ` (${asset.plateNumber})` : ''}` }))} />
                            {selectedAsset && (
                                <div style={{ gridColumn: '1 / -1', padding: '12px', border: '1px solid #cbd5e1', borderRadius: '8px', backgroundColor: '#f8fafc' }}>
                                    <strong style={{ display: 'block', marginBottom: '8px', fontSize: '13px' }}>Varlık Bilgileri</strong>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px 14px', fontSize: '12px', color: '#475569' }}>
                                        {[
                                            ['Kategori', selectedAsset.category],
                                            ['Marka / Model', [selectedAsset.brand, selectedAsset.model].filter(Boolean).join(' / ')],
                                            ['Kapı / Plaka No', selectedAsset.plateNumber],
                                            ['Şase No', selectedAsset.chassisNumber],
                                            ['Motor No', selectedAsset.engineNumber],
                                            ['Seri No', selectedAsset.serialNumber],
                                            ['Renk', selectedAsset.color],
                                            ['Araç Sahibi', selectedAsset.ownerName],
                                            ['Sorumlu', selectedAsset.responsibleName],
                                            ['Telefon', selectedAsset.responsiblePhone],
                                        ].filter(([, value]) => value).map(([label, value]) => (
                                            <div key={label}><span style={{ color: '#64748b' }}>{label}: </span><strong>{value}</strong></div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <DateField label="Talep Tarihi *" required value={formData.requestedAtUtc} onChange={(value) => updateForm('requestedAtUtc', value)} />
                            <DateField label="Planlanan Başlangıç" value={formData.plannedStartAtUtc} onChange={(value) => updateForm('plannedStartAtUtc', value)} />
                            <DateField label="Planlanan Bitiş" value={formData.plannedEndAtUtc} onChange={(value) => updateForm('plannedEndAtUtc', value)} />
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                Açıklama
                                <textarea maxLength={2000} rows={4} value={formData.description} onChange={(event) => updateForm('description', event.target.value)} style={{ ...fieldStyle, resize: 'vertical' }} />
                            </label>
                            {!editingId && (
                                <>
                                    <fieldset style={{ gridColumn: '1 / -1', margin: 0, border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                                        <legend style={{ padding: '0 6px', fontWeight: 700, fontSize: '13px' }}>Malzemeler</legend>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                                            <label style={detailLabelStyle}>Malzeme *
                                                <select value={materialForm.itemId} onChange={(event) => setMaterialForm((current) => ({ ...current, itemId: event.target.value }))} style={fieldStyle}>
                                                    <option value="">Malzeme seçin</option>
                                                    {detailLookups.items.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                                                </select>
                                            </label>
                                            <label style={detailLabelStyle}>Depo *
                                                <select value={materialForm.warehouseId} onChange={(event) => setMaterialForm((current) => ({ ...current, warehouseId: event.target.value }))} style={fieldStyle}>
                                                    <option value="">Depo seçin</option>
                                                    {detailLookups.warehouses.filter((warehouse) => warehouse.isActive).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} - {warehouse.name}</option>)}
                                                </select>
                                            </label>
                                            <label style={detailLabelStyle}>Miktar *
                                                <input min="0.01" step="0.01" type="number" value={materialForm.quantity} onChange={(event) => setMaterialForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} />
                                            </label>
                                            {canViewCosts && <label style={detailLabelStyle}>Birim Maliyet
                                                <input min="0" step="0.01" type="number" value={materialForm.unitPrice} onChange={(event) => setMaterialForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} />
                                            </label>}
                                            <label style={{ ...detailLabelStyle, gridColumn: '1 / -1' }}>Açıklama
                                                <input maxLength={500} value={materialForm.description} onChange={(event) => setMaterialForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} />
                                            </label>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                                            <ActionButton action="add" variant="secondary" onClick={addDraftMaterial}>Malzeme Satırı Ekle</ActionButton>
                                        </div>
                                        {draftMaterials.map((line, index) => {
                                            const item = detailLookups.items.find((item) => String(item.id) === String(line.itemId));
                                            const warehouse = detailLookups.warehouses.find((warehouse) => String(warehouse.id) === String(line.warehouseId));
                                            return <div key={`${line.itemId}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '6px 0', borderTop: '1px solid #f1f5f9', fontSize: '12px' }}>
                                                <span>{item ? `${item.code} - ${item.name}` : line.itemId} · {warehouse ? `${warehouse.code} - ${warehouse.name}` : line.warehouseId} · {line.quantity}</span>
                                                <button type="button" onClick={() => setDraftMaterials((current) => current.filter((_, lineIndex) => lineIndex !== index))} style={{ border: 0, background: 'transparent', color: '#991b1b', cursor: 'pointer' }}>Kaldır</button>
                                            </div>;
                                        })}
                                    </fieldset>
                                    <fieldset style={{ gridColumn: '1 / -1', margin: 0, border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                                        <legend style={{ padding: '0 6px', fontWeight: 700, fontSize: '13px' }}>Hizmetler</legend>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                                            <label style={{ ...detailLabelStyle, gridColumn: '1 / -1' }}>Hizmet Adı *
                                                <input value={serviceForm.name} onChange={(event) => setServiceForm((current) => ({ ...current, name: event.target.value }))} style={fieldStyle} />
                                            </label>
                                            <label style={detailLabelStyle}>Miktar *
                                                <input min="0.01" step="0.01" type="number" value={serviceForm.quantity} onChange={(event) => setServiceForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} />
                                            </label>
                                            {canViewCosts && <label style={detailLabelStyle}>Birim Fiyat
                                                <input min="0" step="0.01" type="number" value={serviceForm.unitPrice} onChange={(event) => setServiceForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} />
                                            </label>}
                                            <label style={{ ...detailLabelStyle, gridColumn: '1 / -1' }}>Açıklama
                                                <input maxLength={500} value={serviceForm.description} onChange={(event) => setServiceForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} />
                                            </label>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                                            <ActionButton action="add" variant="secondary" onClick={addDraftService}>Hizmet Satırı Ekle</ActionButton>
                                        </div>
                                        {draftServices.map((line, index) => (
                                            <div key={`${line.name}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '6px 0', borderTop: '1px solid #f1f5f9', fontSize: '12px' }}>
                                                <span>{line.name} · {line.quantity}</span>
                                                <button type="button" onClick={() => setDraftServices((current) => current.filter((_, lineIndex) => lineIndex !== index))} style={{ border: 0, background: 'transparent', color: '#991b1b', cursor: 'pointer' }}>Kaldır</button>
                                            </div>
                                        ))}
                                    </fieldset>
                                </>
                            )}
                            {canViewCosts && (
                                <div style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '7px', backgroundColor: '#eff6ff', color: '#1e40af', fontSize: '13px' }}>
                                    Maliyet alanı bu izne bağlıdır; hesaplama malzeme ve işçilik bağlantıları tamamlandığında etkinleşecektir.
                                </div>
                            )}
                            {error && <div role="alert" style={{ gridColumn: '1 / -1', padding: '10px' }}>{error}</div>}
                        </form>
                    </div>
                </div>
            )}
            {isDetailsOpen && selectedOrder && (
                <div className="hys-full-page-editor">
                    <div style={{ width: 'min(1050px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '24px', borderRadius: '12px', backgroundColor: '#ffffff', color: '#1e293b', boxShadow: '0 12px 32px rgba(0,0,0,0.2)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: '18px' }}>İş Emri Düzenle ({selectedOrder.number})</h2>
                                {detailTab !== 'main' && (
                                    <span style={{ fontSize: '12px', color: '#64748b' }}>Malzeme stok hareketi {selectedOrder.materialIssueTiming === 'on-save' ? 'satır kaydedildiğinde' : 'iş emri kapatıldığında'} oluşur.</span>
                                )}
                            </div>
                            <ActionButton action="cancel" variant="secondary" onClick={() => setIsDetailsOpen(false)}>Kapat</ActionButton>
                        </div>
                        <div role="tablist" aria-label="İş emri düzenleme sekmeleri" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px', borderBottom: '1px solid #e2e8f0' }}>
                            {[
                                ['main', 'Ana Veriler'],
                                ['materials', 'Malzemeler'],
                                ['services', 'Hizmetler'],
                                ['personnel', 'Personel'],
                            ].map(([tab, label]) => (
                                <button
                                    key={tab}
                                    type="button"
                                    role="tab"
                                    id={`work-order-editor-tab-${tab}`}
                                    aria-selected={detailTab === tab}
                                    aria-controls={`work-order-editor-panel-${tab}`}
                                    onClick={() => switchDetailTab(tab)}
                                    style={editorTabButtonStyle(detailTab === tab)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        {detailError && <div role="alert" style={{ padding: '10px', marginBottom: '12px', borderRadius: '7px', background: '#fee2e2', color: '#991b1b' }}>{detailError}</div>}
                        <div
                            role="tabpanel"
                            id={`work-order-editor-panel-${detailTab}`}
                            aria-labelledby={`work-order-editor-tab-${detailTab}`}
                        >
                        {detailTab === 'main' ? (
                            <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                                <ActiveCancelActions
                                    submitAction={<ActionButton action="save" type="submit">Kaydet</ActionButton>}
                                    onCancel={() => setIsDetailsOpen(false)}
                                />
                                <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                    Konu *
                                    <input required maxLength={150} value={formData.title} onChange={(event) => updateForm('title', event.target.value)} style={fieldStyle} />
                                </label>
                                <SelectField label="Durum *" required value={formData.statusId} onChange={(value) => updateForm('statusId', value)} options={statuses} />
                                <SelectField label="Öncelik" value={formData.priorityId} onChange={(value) => updateForm('priorityId', value)} options={definitionsOf('priority')} />
                                <SelectField label="İş Emri Türü" value={formData.typeId} onChange={(value) => updateForm('typeId', value)} options={definitionsOf('type')} />
                                <SelectField label="İş Tipi" value={formData.workTypeId} onChange={(value) => updateForm('workTypeId', value)} options={definitionsOf('work-type')} />
                                <SelectField label="Bekleme Nedeni" value={formData.waitingReasonId} onChange={(value) => updateForm('waitingReasonId', value)} options={definitionsOf('waiting-reason')} />
                                <SelectField label="Varlık" value={formData.assetId} onChange={(value) => updateForm('assetId', value)} options={lookups.assets.map((asset) => ({ id: asset.id, name: `${asset.code} - ${asset.name}${asset.plateNumber ? ` (${asset.plateNumber})` : ''}` }))} />
                                {selectedAsset && (
                                    <div style={{ gridColumn: '1 / -1', padding: '12px', border: '1px solid #cbd5e1', borderRadius: '8px', backgroundColor: '#f8fafc' }}>
                                        <strong style={{ display: 'block', marginBottom: '8px', fontSize: '13px' }}>Varlık Bilgileri</strong>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px 14px', fontSize: '12px', color: '#475569' }}>
                                            {[
                                                ['Kategori', selectedAsset.category],
                                                ['Marka / Model', [selectedAsset.brand, selectedAsset.model].filter(Boolean).join(' / ')],
                                                ['Kapı / Plaka No', selectedAsset.plateNumber],
                                                ['Şase No', selectedAsset.chassisNumber],
                                                ['Motor No', selectedAsset.engineNumber],
                                                ['Seri No', selectedAsset.serialNumber],
                                                ['Renk', selectedAsset.color],
                                                ['Araç Sahibi', selectedAsset.ownerName],
                                                ['Sorumlu', selectedAsset.responsibleName],
                                                ['Telefon', selectedAsset.responsiblePhone],
                                            ].filter(([, value]) => value).map(([label, value]) => (
                                                <div key={label}><span style={{ color: '#64748b' }}>{label}: </span><strong>{value}</strong></div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                <DateField label="Talep Tarihi *" required value={formData.requestedAtUtc} onChange={(value) => updateForm('requestedAtUtc', value)} />
                                <DateField label="Planlanan Başlangıç" value={formData.plannedStartAtUtc} onChange={(value) => updateForm('plannedStartAtUtc', value)} />
                                <DateField label="Planlanan Bitiş" value={formData.plannedEndAtUtc} onChange={(value) => updateForm('plannedEndAtUtc', value)} />
                                <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600 }}>
                                    Açıklama
                                    <textarea maxLength={2000} rows={4} value={formData.description} onChange={(event) => updateForm('description', event.target.value)} style={{ ...fieldStyle, resize: 'vertical' }} />
                                </label>
                                {canViewCosts && (
                                    <div style={{ gridColumn: '1 / -1', padding: '10px', borderRadius: '7px', backgroundColor: '#eff6ff', color: '#1e40af', fontSize: '13px' }}>
                                        Maliyet alanı bu izne bağlıdır; hesaplama malzeme ve işçilik bağlantıları tamamlandığında etkinleşecektir.
                                    </div>
                                )}
                                {error && <div role="alert" style={{ gridColumn: '1 / -1', padding: '10px' }}>{error}</div>}
                            </form>
                        ) : detailLoading ? <p>Detaylar yükleniyor...</p> : detailTab === 'materials' ? (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                                    <strong>Malzemeler</strong>
                                    {canManageMaterials && !addingMaterialLine && editingMaterialId === null && (
                                        <ActionButton action="add" variant="secondary" onClick={() => { setMaterialForm(emptyMaterialForm); setAddingMaterialLine(true); }}>Satır Ekle</ActionButton>
                                    )}
                                </div>
                                <form onSubmit={saveMaterialLine}>
                                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                            <thead><tr style={{ textAlign: 'left', background: '#f1f5f9' }}>
                                                {['Malzeme', 'Depo', 'Miktar', ...(canViewCosts ? ['Birim Maliyet'] : []), 'Açıklama', ...(canManageMaterials ? ['İşlem'] : [])].map((label) => <th key={label} style={{ padding: '9px' }}>{label}</th>)}
                                            </tr></thead>
                                            <tbody>
                                                {orderMaterials.map((line) => editingMaterialId === line.id ? (
                                                    <tr key={line.id}>
                                                        <td style={detailCellStyle}>
                                                            <select aria-label="Malzeme" required value={materialForm.itemId} onChange={(event) => setMaterialForm((current) => ({ ...current, itemId: event.target.value }))} style={fieldStyle}>
                                                                <option value="">Malzeme seçin</option>
                                                                {detailLookups.items.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                                                            </select>
                                                        </td>
                                                        <td style={detailCellStyle}>
                                                            <select aria-label="Depo" required value={materialForm.warehouseId} onChange={(event) => setMaterialForm((current) => ({ ...current, warehouseId: event.target.value }))} style={fieldStyle}>
                                                                <option value="">Depo seçin</option>
                                                                {detailLookups.warehouses.filter((warehouse) => warehouse.isActive).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} - {warehouse.name}</option>)}
                                                            </select>
                                                        </td>
                                                        <td style={detailCellStyle}><input aria-label="Miktar" required min="0.01" step="0.01" type="number" value={materialForm.quantity} onChange={(event) => setMaterialForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} /></td>
                                                        {canViewCosts && <td style={detailCellStyle}><input aria-label="Birim Maliyet" min="0" step="0.01" type="number" value={materialForm.unitPrice} onChange={(event) => setMaterialForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} /></td>}
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={materialForm.description} onChange={(event) => setMaterialForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Kaydet</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setEditingMaterialId(null); setMaterialForm(emptyMaterialForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    <tr key={line.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                        <td style={detailCellStyle}>{line.itemCode} - {line.itemName}</td>
                                                        <td style={detailCellStyle}>{line.warehouseCode} - {line.warehouseName}</td>
                                                        <td style={detailCellStyle}>{line.quantity}</td>
                                                        {canViewCosts && <td style={detailCellStyle}>{line.unitPrice ?? '-'}</td>}
                                                        <td style={detailCellStyle}>{line.description || '-'}</td>
                                                        {canManageMaterials && <td style={detailCellStyle}>
                                                            <ActionButton action="edit" variant="secondary" onClick={() => { setAddingMaterialLine(false); setEditingMaterialId(line.id); setMaterialForm({ itemId: String(line.itemId), warehouseId: String(line.warehouseId), quantity: String(line.quantity), unitPrice: String(line.unitPrice ?? 0), description: line.description || '' }); }}>Düzenle</ActionButton>
                                                            <ActionButton action="delete" variant="secondary" onClick={() => deleteMaterialLine(line.id)}>Kaldır</ActionButton>
                                                        </td>}
                                                    </tr>
                                                ))}
                                                {addingMaterialLine && (
                                                    <tr key="new-material">
                                                        <td style={detailCellStyle}>
                                                            <select aria-label="Malzeme" required value={materialForm.itemId} onChange={(event) => setMaterialForm((current) => ({ ...current, itemId: event.target.value }))} style={fieldStyle}>
                                                                <option value="">Malzeme seçin</option>
                                                                {detailLookups.items.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                                                            </select>
                                                        </td>
                                                        <td style={detailCellStyle}>
                                                            <select aria-label="Depo" required value={materialForm.warehouseId} onChange={(event) => setMaterialForm((current) => ({ ...current, warehouseId: event.target.value }))} style={fieldStyle}>
                                                                <option value="">Depo seçin</option>
                                                                {detailLookups.warehouses.filter((warehouse) => warehouse.isActive).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.code} - {warehouse.name}</option>)}
                                                            </select>
                                                        </td>
                                                        <td style={detailCellStyle}><input aria-label="Miktar" required min="0.01" step="0.01" type="number" value={materialForm.quantity} onChange={(event) => setMaterialForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} /></td>
                                                        {canViewCosts && <td style={detailCellStyle}><input aria-label="Birim Maliyet" min="0" step="0.01" type="number" value={materialForm.unitPrice} onChange={(event) => setMaterialForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} /></td>}
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={materialForm.description} onChange={(event) => setMaterialForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Ekle</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setAddingMaterialLine(false); setMaterialForm(emptyMaterialForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                                {orderMaterials.length === 0 && !addingMaterialLine && <tr><td colSpan={canManageMaterials ? (canViewCosts ? 6 : 5) : (canViewCosts ? 5 : 4)} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Bu iş emrinde malzeme yok.</td></tr>}
                                            </tbody>
                                        </table>
                                    </div>
                                </form>
                            </>
                        ) : detailTab === 'services' ? (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                                    <strong>Hizmetler</strong>
                                    {canUpdate && !addingServiceLine && editingServiceId === null && (
                                        <ActionButton action="add" variant="secondary" onClick={() => { setServiceForm(emptyServiceForm); setAddingServiceLine(true); }}>Satır Ekle</ActionButton>
                                    )}
                                </div>
                                <form onSubmit={saveServiceLine}>
                                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                            <thead><tr style={{ textAlign: 'left', background: '#f1f5f9' }}>
                                                {['Hizmet', 'Miktar', ...(canViewCosts ? ['Birim Fiyat', 'Toplam'] : []), 'Açıklama', ...(canUpdate ? ['İşlem'] : [])].map((label) => <th key={label} style={{ padding: '9px' }}>{label}</th>)}
                                            </tr></thead>
                                            <tbody>
                                                {orderServices.map((line) => editingServiceId === line.id ? (
                                                    <tr key={line.id}>
                                                        <td style={detailCellStyle}><input aria-label="Hizmet Adı" required maxLength={150} value={serviceForm.name} onChange={(event) => setServiceForm((current) => ({ ...current, name: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}><input aria-label="Miktar" required min="0.01" step="0.01" type="number" value={serviceForm.quantity} onChange={(event) => setServiceForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} /></td>
                                                        {canViewCosts && <><td style={detailCellStyle}><input aria-label="Birim Fiyat" min="0" step="0.01" type="number" value={serviceForm.unitPrice} onChange={(event) => setServiceForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} /></td><td style={detailCellStyle}>{line.totalPrice ?? '-'}</td></>}
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={serviceForm.description} onChange={(event) => setServiceForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Kaydet</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setEditingServiceId(null); setServiceForm(emptyServiceForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    <tr key={line.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                        <td style={detailCellStyle}>{line.name}</td>
                                                        <td style={detailCellStyle}>{line.quantity}</td>
                                                        {canViewCosts && <><td style={detailCellStyle}>{line.unitPrice ?? '-'}</td><td style={detailCellStyle}>{line.totalPrice ?? '-'}</td></>}
                                                        <td style={detailCellStyle}>{line.description || '-'}</td>
                                                        {canUpdate && <td style={detailCellStyle}>
                                                            <ActionButton action="edit" variant="secondary" onClick={() => { setAddingServiceLine(false); setEditingServiceId(line.id); setServiceForm({ name: line.name, quantity: String(line.quantity), unitPrice: String(line.unitPrice ?? 0), description: line.description || '' }); }}>Düzenle</ActionButton>
                                                            <ActionButton action="delete" variant="secondary" onClick={() => deleteServiceLine(line.id)}>Kaldır</ActionButton>
                                                        </td>}
                                                    </tr>
                                                ))}
                                                {addingServiceLine && (
                                                    <tr key="new-service">
                                                        <td style={detailCellStyle}><input aria-label="Hizmet Adı" required maxLength={150} value={serviceForm.name} onChange={(event) => setServiceForm((current) => ({ ...current, name: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}><input aria-label="Miktar" required min="0.01" step="0.01" type="number" value={serviceForm.quantity} onChange={(event) => setServiceForm((current) => ({ ...current, quantity: event.target.value }))} style={fieldStyle} /></td>
                                                        {canViewCosts && <><td style={detailCellStyle}><input aria-label="Birim Fiyat" min="0" step="0.01" type="number" value={serviceForm.unitPrice} onChange={(event) => setServiceForm((current) => ({ ...current, unitPrice: event.target.value }))} style={fieldStyle} /></td><td style={detailCellStyle}>-</td></>}
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={serviceForm.description} onChange={(event) => setServiceForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Ekle</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setAddingServiceLine(false); setServiceForm(emptyServiceForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                                {orderServices.length === 0 && !addingServiceLine && <tr><td colSpan={canUpdate ? (canViewCosts ? 6 : 4) : (canViewCosts ? 5 : 3)} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Bu iş emrine hizmet eklenmemiş.</td></tr>}
                                            </tbody>
                                        </table>
                                    </div>
                                </form>
                            </>
                        ) : (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                                    <strong>Personel</strong>
                                    {canUpdate && !addingPersonnelLine && editingPersonnelId === null && (
                                        <ActionButton action="add" variant="secondary" onClick={() => { setPersonnelForm(emptyPersonnelForm); setAddingPersonnelLine(true); }}>Satır Ekle</ActionButton>
                                    )}
                                </div>
                                <form onSubmit={savePersonnelLine}>
                                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                            <thead><tr style={{ textAlign: 'left', background: '#f1f5f9' }}>
                                                {['Personel', 'Çalışma Saati', 'Açıklama', ...(canUpdate ? ['İşlem'] : [])].map((label) => <th key={label} style={{ padding: '9px' }}>{label}</th>)}
                                            </tr></thead>
                                            <tbody>
                                                {orderPersonnel.map((line) => editingPersonnelId === line.id ? (
                                                    <tr key={line.id}>
                                                        <td style={detailCellStyle}>{line.personnelName}</td>
                                                        <td style={detailCellStyle}><input aria-label="Çalışma Saati" min="0" max="10000" step="0.25" type="number" value={personnelForm.hoursWorked} onChange={(event) => setPersonnelForm((current) => ({ ...current, hoursWorked: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={personnelForm.description} onChange={(event) => setPersonnelForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Kaydet</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setEditingPersonnelId(null); setPersonnelForm(emptyPersonnelForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    <tr key={line.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                        <td style={detailCellStyle}>{line.personnelName}</td>
                                                        <td style={detailCellStyle}>{line.hoursWorked ?? '-'}</td>
                                                        <td style={detailCellStyle}>{line.description || '-'}</td>
                                                        {canUpdate && <td style={detailCellStyle}>
                                                            <ActionButton action="edit" variant="secondary" onClick={() => { setAddingPersonnelLine(false); setEditingPersonnelId(line.id); setPersonnelForm({ personnelId: String(line.personnelId), hoursWorked: String(line.hoursWorked ?? ''), description: line.description || '' }); }}>Düzenle</ActionButton>
                                                            <ActionButton action="delete" variant="secondary" onClick={() => deletePersonnelLine(line.id)}>Kaldır</ActionButton>
                                                        </td>}
                                                    </tr>
                                                ))}
                                                {addingPersonnelLine && (
                                                    <tr key="new-personnel">
                                                        <td style={detailCellStyle}>
                                                            <select aria-label="Personel" required value={personnelForm.personnelId} onChange={(event) => setPersonnelForm((current) => ({ ...current, personnelId: event.target.value }))} style={fieldStyle}>
                                                                <option value="">Personel seçin</option>
                                                                {detailLookups.personnel.filter((person) => person.isActive && !orderPersonnel.some((line) => line.personnelId === person.id)).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                                                            </select>
                                                        </td>
                                                        <td style={detailCellStyle}><input aria-label="Çalışma Saati" min="0" max="10000" step="0.25" type="number" value={personnelForm.hoursWorked} onChange={(event) => setPersonnelForm((current) => ({ ...current, hoursWorked: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}><input aria-label="Açıklama" maxLength={500} value={personnelForm.description} onChange={(event) => setPersonnelForm((current) => ({ ...current, description: event.target.value }))} style={fieldStyle} /></td>
                                                        <td style={detailCellStyle}>
                                                            <div className="hys-editor-action-buttons">
                                                                <ActionButton action="save" type="submit">Ekle</ActionButton>
                                                                <ActionButton action="cancel" variant="secondary" onClick={() => { setAddingPersonnelLine(false); setPersonnelForm(emptyPersonnelForm); }}>Vazgeç</ActionButton>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                                {orderPersonnel.length === 0 && !addingPersonnelLine && <tr><td colSpan={canUpdate ? 4 : 3} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Bu iş emrine çalışan eklenmemiş.</td></tr>}
                                            </tbody>
                                        </table>
                                    </div>
                                </form>
                            </>
                        )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

const fieldStyle = {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: '5px',
    padding: '8px',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    backgroundColor: '#ffffff',
    color: '#1e293b',
    font: 'inherit',
};
const detailLabelStyle = { display: 'grid', gap: '5px', fontSize: '12px', fontWeight: 600 };
const detailCellStyle = { padding: '9px', borderTop: '1px solid #e2e8f0' };
const editorTabButtonStyle = (active) => ({ padding: '8px 12px', border: 0, borderBottom: active ? '2px solid #0284c7' : '2px solid transparent', background: 'transparent', color: active ? '#0369a1' : '#475569', fontWeight: 600, cursor: 'pointer' });

function FilterSelect({ label, value, onChange, options }) {
    return (
        <label className="hys-page-filter-field">
            {label}
            <select value={value} onChange={(event) => onChange(event.target.value)}>
                <option value="">Tümü</option>
                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
        </label>
    );
}

function SelectField({ label, value, onChange, options, required = false }) {
    return (
        <label style={{ fontSize: '13px', fontWeight: 600 }}>
            {label}
            <select required={required} value={value} onChange={(event) => onChange(event.target.value)} style={fieldStyle}>
                {!required && <option value="">Seçilmedi</option>}
                {options.map((option) => <option key={option.id} value={option.id}>{option.code ? `${option.code} - ` : ''}{option.name}</option>)}
            </select>
        </label>
    );
}

function DateField({ label, value, onChange, required = false }) {
    return (
        <label style={{ fontSize: '13px', fontWeight: 600 }}>
            {label}
            <input type="date" required={required} value={value} onChange={(event) => onChange(event.target.value)} style={fieldStyle} />
        </label>
    );
}

export default WorkOrdersPage;
