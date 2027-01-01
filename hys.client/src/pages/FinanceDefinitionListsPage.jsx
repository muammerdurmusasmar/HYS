import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ListToolbarCount from '../components/ListToolbarCount';

const API_URL = 'https://localhost:7027/api/finance-definitions';
const PERSONNEL_URL = `${API_URL}/personnel-lookups`;
const TITLES = {
    bank: 'Banka Listesi',
    card: 'Kart Listesi',
    currency: 'Döviz Cinsi',
    'document-type': 'Evrak Tipi',
};
const EMPTY_FORM = {
    code: '',
    name: '',
    isActive: true,
    responsiblePersonnelId: '',
    income: '',
    expense: '',
    balance: '',
};
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };

export default function FinanceDefinitionListsPage({ kind }) {
    const title = TITLES[kind] || 'Finans Tanımları';
    const hasResponsible = kind === 'bank' || kind === 'card';
    const isCard = kind === 'card';
    const [definitions, setDefinitions] = useState([]);
    const [personnel, setPersonnel] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const canCreate = hasPermission('finance.create');
    const canUpdate = hasPermission('finance.update');

    const load = useCallback(async () => {
        setError('');
        try {
            const [definitionsResponse, personnelResponse] = await Promise.all([
                apiFetch(API_URL),
                hasResponsible ? apiFetch(PERSONNEL_URL) : Promise.resolve(null),
            ]);
            const data = await readApiJson(definitionsResponse, `${title} yüklenemedi.`);
            if (!definitionsResponse.ok) throw new Error(getApiErrorMessage(data, `${title} yüklenemedi.`, definitionsResponse.status));
            let people = [];
            if (personnelResponse) {
                people = await readApiJson(personnelResponse, 'Sorumlu personel listesi yüklenemedi.');
                if (!personnelResponse.ok) throw new Error(getApiErrorMessage(people, 'Sorumlu personel listesi yüklenemedi.', personnelResponse.status));
            }
            setDefinitions(data.filter((definition) => definition.kind === kind));
            setPersonnel(people);
        } catch (loadError) {
            setError(loadError.message || `${title} yüklenemedi.`);
        } finally {
            setLoading(false);
        }
    }, [hasResponsible, kind, title]);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const rows = useMemo(() => definitions, [definitions]);
    const selected = rows.find((row) => row.id === selectedId) || null;

    const openNew = () => {
        if (!canCreate) return;
        setEditingId(null);
        setForm({ ...EMPTY_FORM });
        setError('');
        setMessage('');
        setEditorOpen(true);
    };

    const openEdit = (row) => {
        if (!row || !canUpdate) return;
        setEditingId(row.id);
        setForm({
            code: row.code,
            name: row.name,
            isActive: row.isActive,
            responsiblePersonnelId: row.responsiblePersonnelId ? String(row.responsiblePersonnelId) : '',
            income: row.income ?? '',
            expense: row.expense ?? '',
            balance: row.balance ?? '',
        });
        setError('');
        setMessage('');
        setEditorOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        setMessage('');
        try {
            const payload = {
                kind,
                code: form.code.trim(),
                name: form.name.trim(),
                currencyCode: null,
                warehouseId: null,
                inventoryDirection: null,
                isActive: form.isActive,
                isDefault: false,
                responsiblePersonnelId: hasResponsible && form.responsiblePersonnelId
                    ? Number(form.responsiblePersonnelId)
                    : null,
                income: isCard && form.income !== '' ? Number(form.income) : null,
                expense: isCard && form.expense !== '' ? Number(form.expense) : null,
                balance: isCard && form.balance !== '' ? Number(form.balance) : null,
            };
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const result = await readApiJson(response, `${title} kaydedilemedi.`);
            if (!response.ok) throw new Error(getApiErrorMessage(result, `${title} kaydedilemedi.`, response.status));
            setEditorOpen(false);
            setMessage(editingId ? 'Tanım güncellendi.' : 'Tanım eklendi.');
            setSelectedId(result.id);
            await load();
        } catch (saveError) {
            setError(saveError.message || `${title} kaydedilemedi.`);
        } finally {
            setSaving(false);
        }
    };

    const columns = [
        { key: 'id', label: 'ID', value: (row) => row.id },
        { key: 'code', label: 'Kod', value: (row) => row.code },
        { key: 'name', label: 'Tanım', value: (row) => row.name },
        ...(isCard ? [
            { key: 'income', label: 'Gelir', value: (row) => row.income ?? '-' },
            { key: 'expense', label: 'Gider', value: (row) => row.expense ?? '-' },
            { key: 'balance', label: 'Bakiye', value: (row) => row.balance ?? '-' },
        ] : []),
        ...(hasResponsible ? [{ key: 'responsible', label: 'Sorumlu Personel', value: (row) => row.responsiblePersonnelName || '-' }] : []),
        { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Aktif' : 'Pasif' },
    ];

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '24px 32px', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '23px' }}>{title}</h1>
                <ListToolbarCount>Tanım sayısı: <strong>{rows.length}</strong></ListToolbarCount>
            </header>
            {error && <div role="alert" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label={`${title} işlemleri`}>
                {canCreate && <ActionButton action="add" onClick={openNew}>Yeni Tanım</ActionButton>}
                {canUpdate && <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected}>Düzenle</ActionButton>}
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: `${columns.length * 130}px`, borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <thead><tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                        {columns.map((column) => <th key={column.key} style={{ padding: '10px' }}>{column.label}</th>)}
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={columns.length} style={{ padding: '20px' }}>Tanımlar yükleniyor...</td></tr>
                            : rows.length === 0 ? <tr><td colSpan={columns.length} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Tanım bulunamadı.</td></tr>
                                : rows.map((row) => (
                                    <tr key={row.id} onClick={() => setSelectedId(row.id)} onDoubleClick={() => openEdit(row)}
                                        style={{ cursor: 'pointer', background: selectedId === row.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0' }}>
                                        {columns.map((column) => (
                                            <td key={column.key} style={{ padding: '9px 10px', color: column.key === 'isActive' ? row.isActive ? '#166534' : '#991b1b' : undefined }}>
                                                {column.value(row)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
            {editorOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(480px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? `${title} düzenle` : `Yeni ${title}`}</h2>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Kod
                            <input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Tanım
                            <input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        {hasResponsible && (
                            <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Sorumlu Personel
                                <select value={form.responsiblePersonnelId} onChange={(event) => setForm((current) => ({ ...current, responsiblePersonnelId: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                    <option value="">Personel seçilmedi</option>
                                    {personnel.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                                </select>
                            </label>
                        )}
                        {isCard && ['income', 'expense', 'balance'].map((key) => (
                            <label key={key} style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
                                {key === 'income' ? 'Gelir' : key === 'expense' ? 'Gider' : 'Bakiye'}
                                <input type="number" step="0.01" value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                            </label>
                        ))}
                        <ActiveCancelActions checked={form.isActive} onChange={(isActive) => setForm((current) => ({ ...current, isActive }))} onCancel={() => setEditorOpen(false)} cancelLabel="Vazgeç" />
                        {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <button type="submit" disabled={saving} style={{ padding: '8px 12px', border: 0, borderRadius: '6px', background: '#2563eb', color: '#fff', fontWeight: 600 }}>
                                {saving ? 'Kaydediliyor...' : 'Kaydet'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
