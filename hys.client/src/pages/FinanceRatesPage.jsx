import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ListToolbarCount from '../components/ListToolbarCount';

const RATES_URL = 'https://localhost:7027/api/finance-rates';
const DEFINITIONS_URL = 'https://localhost:7027/api/finance-definitions';
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const emptyForm = () => ({
    code: '',
    name: '',
    sourceCurrencyCode: '',
    targetCurrencyCode: '',
    rateDate: new Date().toISOString().slice(0, 10),
    buyRate: '',
    sellRate: '',
    isActive: true,
});

export default function FinanceRatesPage() {
    const [rates, setRates] = useState([]);
    const [currencies, setCurrencies] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(emptyForm);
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
            const [ratesResponse, definitionsResponse] = await Promise.all([
                apiFetch(RATES_URL),
                apiFetch(DEFINITIONS_URL),
            ]);
            const ratesData = await readApiJson(ratesResponse, 'Kur listesi yüklenemedi.');
            if (!ratesResponse.ok) throw new Error(getApiErrorMessage(ratesData, 'Kur listesi yüklenemedi.', ratesResponse.status));
            const definitions = await readApiJson(definitionsResponse, 'Döviz cinsleri yüklenemedi.');
            if (!definitionsResponse.ok) throw new Error(getApiErrorMessage(definitions, 'Döviz cinsleri yüklenemedi.', definitionsResponse.status));
            setRates(ratesData);
            setCurrencies(definitions.filter((definition) => definition.kind === 'currency' && definition.isActive));
        } catch (loadError) {
            setError(loadError.message || 'Kur listesi yüklenemedi.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(load, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const openNew = () => {
        if (!canCreate) return;
        setEditingId(null);
        setForm(emptyForm());
        setError('');
        setMessage('');
        setEditorOpen(true);
    };

    const openEdit = (rate) => {
        if (!rate || !canUpdate) return;
        setEditingId(rate.id);
        setForm({
            code: rate.code,
            name: rate.name,
            sourceCurrencyCode: rate.sourceCurrencyCode,
            targetCurrencyCode: rate.targetCurrencyCode,
            rateDate: rate.rateDate.slice(0, 10),
            buyRate: rate.buyRate,
            sellRate: rate.sellRate,
            isActive: rate.isActive,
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
                ...form,
                code: form.code.trim(),
                name: form.name.trim(),
                buyRate: Number(form.buyRate),
                sellRate: Number(form.sellRate),
                rateDate: form.rateDate,
            };
            const response = await apiFetch(editingId ? `${RATES_URL}/${editingId}` : RATES_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const result = await readApiJson(response, 'Kur kaydedilemedi.');
            if (!response.ok) throw new Error(getApiErrorMessage(result, 'Kur kaydedilemedi.', response.status));
            setEditorOpen(false);
            setSelectedId(result.id);
            setMessage(editingId ? 'Kur güncellendi.' : 'Kur eklendi.');
            await load();
        } catch (saveError) {
            setError(saveError.message || 'Kur kaydedilemedi.');
        } finally {
            setSaving(false);
        }
    };

    const columns = [
        ['id', 'ID', (rate) => rate.id],
        ['code', 'Kod', (rate) => rate.code],
        ['name', 'Tanım', (rate) => rate.name],
        ['sourceCurrencyCode', 'Kaynak Döviz', (rate) => rate.sourceCurrencyCode],
        ['targetCurrencyCode', 'Hedef Döviz', (rate) => rate.targetCurrencyCode],
        ['rateDate', 'Kur Tarihi', (rate) => new Date(rate.rateDate).toLocaleDateString('tr-TR')],
        ['buyRate', 'Alış Kur', (rate) => rate.buyRate],
        ['sellRate', 'Satış Kur', (rate) => rate.sellRate],
        ['isActive', 'Aktif', (rate) => rate.isActive ? 'Aktif' : 'Pasif'],
    ];
    const selected = rates.find((rate) => rate.id === selectedId) || null;

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '24px 32px', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '23px' }}>Kur Listesi</h1>
                <ListToolbarCount>Kur sayısı: <strong>{rates.length}</strong></ListToolbarCount>
            </header>
            {error && <div role="alert" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label="Kur listesi işlemleri">
                {canCreate && <ActionButton action="add" onClick={openNew}>Yeni Kur</ActionButton>}
                {canUpdate && <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected}>Düzenle</ActionButton>}
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <thead><tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                        {columns.map(([key, label]) => <th key={key} style={{ padding: '10px' }}>{label}</th>)}
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={columns.length} style={{ padding: '20px' }}>Kurlar yükleniyor...</td></tr>
                            : rates.length === 0 ? <tr><td colSpan={columns.length} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>Kur kaydı bulunamadı.</td></tr>
                                : rates.map((rate) => (
                                    <tr key={rate.id} onClick={() => setSelectedId(rate.id)} onDoubleClick={() => openEdit(rate)}
                                        style={{ cursor: 'pointer', background: selectedId === rate.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0' }}>
                                        {columns.map(([key, , value]) => (
                                            <td key={key} style={{ padding: '9px 10px', color: key === 'isActive' ? rate.isActive ? '#166534' : '#991b1b' : undefined }}>{value(rate)}</td>
                                        ))}
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
            {editorOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(500px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? 'Kuru Düzenle' : 'Yeni Kur'}</h2>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Kod
                            <input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Tanım
                            <input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        {[
                            ['sourceCurrencyCode', 'Kaynak Döviz'],
                            ['targetCurrencyCode', 'Hedef Döviz'],
                        ].map(([key, label]) => (
                            <label key={key} style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>{label}
                                <select required value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                    <option value="">Döviz seçin</option>
                                    {currencies.map((currency) => <option key={currency.id} value={currency.code}>{currency.code} - {currency.name}</option>)}
                                </select>
                            </label>
                        ))}
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Kur Tarihi
                            <input required type="date" value={form.rateDate} onChange={(event) => setForm((current) => ({ ...current, rateDate: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Alış Kur
                            <input required type="number" min="0.000001" step="0.000001" value={form.buyRate} onChange={(event) => setForm((current) => ({ ...current, buyRate: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Satış Kur
                            <input required type="number" min="0.000001" step="0.000001" value={form.sellRate} onChange={(event) => setForm((current) => ({ ...current, sellRate: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} />
                        </label>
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
