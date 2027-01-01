import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import usePageIconSize from '../hooks/usePageIconSize';
import { getPageIconColumnMinWidth } from '../data/pageIconSizes';
import { paginateRows, sortRows, toggleSort } from '../utils/tableUtils';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import EntityAttachments from '../components/EntityAttachments';
import DefaultAttachmentIcon from '../components/DefaultAttachmentIcon';

const API_URL = 'https://localhost:7027/api/currents';
const DEFINITIONS_URL = 'https://localhost:7027/api/current-definitions';
const fields = [
    { key: 'id', label: 'ID', value: (row) => row.id },
    { key: 'image', label: 'Görsel', value: (row) => row.defaultImageDataUrl ? 'Var' : 'Yok' },
    { key: 'code', label: 'KODU', value: (row) => row.code },
    { key: 'name', label: 'TANIMI', value: (row) => row.name },
    { key: 'typeName', label: 'Cari Tip', value: (row) => row.type?.name || '-' },
    { key: 'phone1', label: 'Telefon No', value: (row) => row.phone1 || '-' },
    { key: 'phone2', label: 'Telefon No2', value: (row) => row.phone2 || '-' },
    { key: 'faxNumber', label: 'Fax', value: (row) => row.faxNumber || '-' },
    { key: 'email', label: 'Mail Adresi', value: (row) => row.email || '-' },
    { key: 'district', label: 'İlçe', value: (row) => row.district || '-' },
    { key: 'city', label: 'Şehir', value: (row) => row.city || '-' },
    { key: 'countryId', label: 'ÜlkeID', value: (row) => row.countryId ?? '-' },
    { key: 'country', label: 'Ülke', value: (row) => row.country || '-' },
    { key: 'paymentMethodId', label: 'Ödeme Şekli Kodu', value: (row) => row.paymentMethodId ?? '-' },
    { key: 'paymentMethodName', label: 'Ödeme Şekli', value: (row) => row.paymentMethodName || row.paymentMethod?.name || '-' },
    { key: 'paymentTermId', label: 'Ödeme Vadesi Kodu', value: (row) => row.paymentTermId ?? '-' },
    { key: 'paymentTermName', label: 'Ödeme Vadesi', value: (row) => row.paymentTermName || row.paymentTerm?.name || '-' },
    { key: 'responsibleName', label: 'Aracı', value: (row) => row.responsibleName || '-' },
    { key: 'taxNumber', label: 'Vergi No', value: (row) => row.taxNumber || '-' },
    { key: 'taxOffice', label: 'Vergi Dairesi', value: (row) => row.taxOffice || '-' },
    { key: 'address', label: 'Adres', value: (row) => row.address || '-' },
    { key: 'categoryName', label: 'Yetki Tip', value: (row) => row.category?.name || '-' },
    { key: 'section', label: 'Kısım', value: (row) => row.section || '-' },
    { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
];
const FIELD_KEYS = fields.map((field) => field.key);
const DEFAULT_WIDTHS = {
    id: 80, image: 54, code: 130, name: 200, typeName: 130, phone1: 130, phone2: 130,
    faxNumber: 110, email: 180, district: 120, city: 120, countryId: 90, country: 120,
    paymentMethodId: 150, paymentMethodName: 150, paymentTermId: 150, paymentTermName: 150,
    responsibleName: 140, taxNumber: 130, taxOffice: 150, address: 220, categoryName: 140,
    section: 110, isActive: 100,
};
const emptyForm = {
    code: '', name: '', typeId: '', categoryId: '', paymentMethodId: '', paymentTermId: '',
    taxNumber: '', taxOffice: '', phone1: '', phone2: '', faxNumber: '', email: '',
    address: '', countryId: '', country: '', city: '', district: '', responsibleName: '', section: '', isActive: true,
};
const inputStyle = {
    display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '5px', padding: '8px',
    border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b', font: 'inherit',
};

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

function CurrentsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+N', EDIT_RECORD: 'Ctrl+D' } }) {
    const [currents, setCurrents] = useState([]);
    const [definitions, setDefinitions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [modalOpen, setModalOpen] = useState(false);
    const [isFilterView, setIsFilterView] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [sortConfig, setSortConfig] = useState({ key: 'code', direction: 'asc' });
    const [columnWidths, setColumnWidths] = useTablePreferences('currents', DEFAULT_WIDTHS);
    const iconColumnMinWidth = getPageIconColumnMinWidth(usePageIconSize('currents'));
    const attachmentSaveRef = useRef(null);
    const columnLayout = useColumnLayout('currents', FIELD_KEYS);
    const grouping = useTableGrouping('currents', FIELD_KEYS);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [currentsResponse, definitionsResponse] = await Promise.all([
                apiFetch(API_URL),
                apiFetch(DEFINITIONS_URL),
            ]);
            if (!currentsResponse.ok) throw new Error(await errorMessage(currentsResponse, 'Cari listesi yüklenemedi.'));
            if (!definitionsResponse.ok) throw new Error(await errorMessage(definitionsResponse, 'Cari tanımları yüklenemedi.'));
            const [currentData, definitionData] = await Promise.all([currentsResponse.json(), definitionsResponse.json()]);
            setCurrents(currentData);
            setDefinitions(definitionData);
        } catch (loadError) {
            setError(loadError.message || 'Cari kayıtları yüklenemedi.');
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
        return currents.filter((current) => !needle || fields.some((field) =>
            String(field.value(current) ?? '').toLocaleLowerCase('tr-TR').includes(needle)));
    }, [currents, filter]);
    const sortedRows = useMemo(() => sortRows(filteredRows, sortConfig, (row, key) => {
        const field = fields.find((item) => item.key === key);
        return field ? field.value(row) : row[key];
    }), [filteredRows, sortConfig]);
    const pagination = paginateRows(sortedRows, page, pageSize);
    const selected = currents.find((current) => current.id === selectedId);
    const orderedFields = columnLayout.columnOrder
        .map((key) => fields.find((field) => field.key === key))
        .filter(Boolean);
    const visibleFields = orderedFields.filter((field) => !columnLayout.hiddenColumns.includes(field.key));
    const getColumnWidth = (key) => key === 'image'
        ? Math.max(columnWidths[key] ?? 120, iconColumnMinWidth)
        : columnWidths[key] ?? 120;
    const totalColumnWidth = visibleFields.reduce((total, field) => total + getColumnWidth(field.key), 0);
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

    const openNew = () => {
        if (!hasPermission('currents.create')) return;
        setError('');
        setEditingId(null);
        const defaultFor = (kind) => definitions.find((definition) => definition.kind === kind && definition.isActive && definition.isDefault);
        setForm({
            ...emptyForm,
            typeId: defaultFor('type') ? String(defaultFor('type').id) : '',
            categoryId: defaultFor('category') ? String(defaultFor('category').id) : '',
            paymentMethodId: defaultFor('payment-method') ? String(defaultFor('payment-method').id) : '',
            paymentTermId: defaultFor('payment-term') ? String(defaultFor('payment-term').id) : '',
        });
        setModalOpen(true);
    };

    const openEdit = (current) => {
        if (!current || !hasPermission('currents.update')) return;
        setError('');
        setEditingId(current.id);
        setForm({
            ...emptyForm,
            ...current,
            typeId: current.typeId ? String(current.typeId) : '',
            categoryId: current.categoryId ? String(current.categoryId) : '',
            paymentMethodId: current.paymentMethodId ? String(current.paymentMethodId) : '',
            paymentTermId: current.paymentTermId ? String(current.paymentTermId) : '',
        });
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (editingId ? !hasPermission('currents.update') : !hasPermission('currents.create')) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        setError('');
        const payload = {
            ...form,
            typeId: form.typeId ? Number(form.typeId) : null,
            categoryId: form.categoryId ? Number(form.categoryId) : null,
            paymentMethodId: form.paymentMethodId ? Number(form.paymentMethodId) : null,
            paymentTermId: form.paymentTermId ? Number(form.paymentTermId) : null,
            countryId: form.countryId ? Number(form.countryId) : null,
        };
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await errorMessage(response, 'Cari kaydedilemedi.'));
            const saved = await response.json();
            if (editingId !== null) await attachmentSaveRef.current?.();
            setCurrents((items) => editingId
                ? items.map((item) => item.id === saved.id ? saved : item)
                : [...items, saved]);
            setSelectedId(saved.id);
            if (!editingId) await load();
            setModalOpen(false);
        } catch (saveError) {
            setError(saveError.message || 'Cari kaydedilemedi.');
        }
    };

    const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const optionsFor = (kind) => definitions.filter((definition) => definition.kind === kind && definition.isActive);
    const setSelect = (key, label, kind) => (
        <label key={key} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <select value={form[key]} onChange={(event) => updateForm(key, event.target.value)} style={inputStyle}>
                <option value="">Seçilmedi</option>
                {optionsFor(kind).map((definition) => <option key={definition.id} value={definition.id}>{definition.code} - {definition.name}</option>)}
            </select>
        </label>
    );
    const setInput = (key, label, maxLength, type = 'text') => (
        <label key={key} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <input type={type} maxLength={maxLength} value={form[key] || ''} onChange={(event) => updateForm(key, event.target.value)} style={inputStyle} />
        </label>
    );
    const setReadOnly = (label, value) => (
        <label key={label} style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            {label}
            <input readOnly value={value || ''} style={{ ...inputStyle, background: '#f8fafc' }} />
        </label>
    );

    if (isFilterView) {
        return (
            <PageFilterView
                title="Cari Kartları"
                onApply={() => setIsFilterView(false)}
                onClear={() => { setFilter(''); setPage(1); }}
            >
                <label className="hys-page-filter-field">
                    Cari alanlarında ara
                    <input type="search" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }} />
                </label>
            </PageFilterView>
        );
    }

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', background: '#fff', color: '#1e293b', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>Cari Kartları</h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
                <ExcelExportButton
                    permissionModule="currents"
                    rows={sortedRows}
                    fileName="Cari_Listesi"
                    sheetName="Cari Kartları"
                    columns={visibleFields.map((field) => ({ key: field.key, header: field.label, value: field.value }))}
                />
                <ColumnVisibilityMenu
                    columns={fields}
                    hiddenColumns={columnLayout.hiddenColumns}
                    setHiddenColumns={columnLayout.setHiddenColumns}
                    draggedColumn={columnLayout.draggedColumn}
                    setDraggedColumn={columnLayout.setDraggedColumn}
                />
            </div>
            {error && <div role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fee2e2', color: '#991b1b', borderRadius: '6px' }}>{error}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label="Cari tablosu işlemleri">
                <ActionButton action="add" onClick={openNew} disabled={!hasPermission('currents.create')}>Yeni Cari ({shortcutMap.NEW_RECORD})</ActionButton>
                <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected || !hasPermission('currents.update')}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>
                <EntityAttachments entityType="currents" entityId={selected?.id} permissionModule="currents" />
                <ListToolbarCount>Filtrelenen: <strong>{pagination.totalCount}</strong> / Toplam: <strong>{currents.length}</strong></ListToolbarCount>
            </div>
            <ColumnGroupingBar columns={fields} groupKeys={grouping.groupKeys} setGroupKeys={grouping.setGroupKeys} permissionModule="currents" />
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: `${totalColumnWidth}px`, minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <colgroup>{visibleFields.map((field) => <col key={field.key} style={{ width: `${getColumnWidth(field.key)}px` }} />)}</colgroup>
                    <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                            {visibleFields.map((field) => <SortableTh key={field.key} label={field.label} sortKey={field.key} sortConfig={sortConfig} onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))} onResizeStart={(event) => resizeColumn(event, field.key)} onColumnDragStart={columnLayout.setDraggedColumn} onColumnDrop={columnLayout.moveColumn} style={{ width: `${getColumnWidth(field.key)}px` }} />)}
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? <tr><td colSpan={visibleFields.length} style={{ padding: '24px', color: '#64748b' }}>Cari kayıtları yükleniyor...</td></tr>
                            : tableRows.length === 0 ? <tr><td colSpan={visibleFields.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>{currents.length ? 'Arama kriterine uygun cari bulunamadı.' : 'Henüz cari kaydı yok.'}</td></tr>
                                : <GroupedTableRows
                                    rows={tableRows}
                                    groupKeys={grouped ? grouping.groupKeys : []}
                                    columns={fields}
                                    getGroupValue={(row, key) => fields.find((field) => field.key === key)?.value(row)}
                                    colSpan={visibleFields.length}
                                    renderRow={(current) => (
                                        <tr key={current.id} onClick={() => setSelectedId(current.id)} onDoubleClick={() => openEdit(current)} style={{ borderBottom: '1px solid #e2e8f0', background: selectedId === current.id ? '#dbeafe' : '#fff', cursor: 'pointer' }}>
                                            {visibleFields.map((field) => <td key={field.key} style={{ padding: field.key === 'image' ? '4px' : '10px', textAlign: field.key === 'image' ? 'center' : undefined }}>{field.key === 'image'
                                                ? <DefaultAttachmentIcon src={current.defaultImageDataUrl} alt={`${current.code} görseli`} pageId="currents" />
                                                : field.key === 'isActive'
                                                ? <span style={{ padding: '2px 8px', borderRadius: '999px', background: current.isActive ? '#dcfce7' : '#fee2e2', color: current.isActive ? '#166534' : '#991b1b', fontSize: '12px' }}>{field.value(current)}</span>
                                                : field.value(current)}</td>)}
                                        </tr>
                                    )}
                                />}
                    </tbody>
                </table>
            </div>
            {!grouped && <PaginationBar page={pagination.safePage} totalPages={pagination.totalPages} totalCount={pagination.totalCount} pageSize={pagination.safeSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />}

            {modalOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(900px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Cari Kartını Düzenle' : 'Yeni Cari Kartı'}</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                            {editingId && setReadOnly('ID', form.id)}
                            {setInput('code', 'KODU *', 40)}
                            {setInput('name', 'TANIMI *', 150)}
                            {setSelect('typeId', 'Cari Tip', 'type')}
                            {setInput('phone1', 'Telefon No', 40, 'tel')}
                            {setInput('phone2', 'Telefon No2', 40, 'tel')}
                            {setInput('faxNumber', 'Fax', 40, 'tel')}
                            {setInput('email', 'Mail Adresi', 254, 'email')}
                            {setInput('district', 'İlçe', 100)}
                            {setInput('city', 'Şehir', 100)}
                            {setInput('countryId', 'ÜlkeID', 10, 'number')}
                            {setInput('country', 'Ülke', 100)}
                            {setSelect('paymentMethodId', 'Ödeme Şekli Kodu', 'payment-method')}
                            {setReadOnly('Ödeme Şekli', definitions.find((definition) => definition.kind === 'payment-method' && String(definition.id) === form.paymentMethodId)?.name || form.paymentMethodName)}
                            {setSelect('paymentTermId', 'Ödeme Vadesi Kodu', 'payment-term')}
                            {setReadOnly('Ödeme Vadesi', definitions.find((definition) => definition.kind === 'payment-term' && String(definition.id) === form.paymentTermId)?.name || form.paymentTermName)}
                            {setInput('responsibleName', 'Aracı', 150)}
                            {setInput('taxNumber', 'Vergi No', 30)}
                            {setInput('taxOffice', 'Vergi Dairesi', 100)}
                            {setInput('address', 'Adres', 500)}
                            {setSelect('categoryId', 'Yetki Tip', 'category')}
                            {setInput('section', 'Kısım', 100)}
                            <label style={{ gridColumn: '1 / -1', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                                Adres
                                <textarea maxLength={500} rows={3} value={form.address || ''} onChange={(event) => updateForm('address', event.target.value)} style={{ ...inputStyle, resize: 'vertical' }} />
                            </label>
                        </div>
                        <ActiveCancelActions checked={!!form.isActive} onChange={(isActive) => updateForm('isActive', isActive)} onCancel={() => setModalOpen(false)} />
                        {editingId && <EntityAttachments entityType="currents" entityId={editingId} permissionModule="currents" embedded onSaveRef={attachmentSaveRef} />}
                        {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <button type="submit" style={{ padding: '8px 16px', border: 0, borderRadius: '6px', background: '#2563eb', color: '#fff', fontWeight: 600 }}>Kaydet</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default CurrentsPage;
