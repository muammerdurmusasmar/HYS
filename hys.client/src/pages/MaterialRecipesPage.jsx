import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import DefinitionExcelTransfer from '../components/DefinitionExcelTransfer';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import { hasPermission } from '../auth/permissionAccess';

const RECIPES_URL = 'https://localhost:7027/api/material-recipes';
const ITEMS_URL = 'https://localhost:7027/api/items';
const MATERIAL_UNITS_URL = 'https://localhost:7027/api/material-units';

const emptyForm = {
    outputItemId: '',
    name: '',
    outputQuantity: '1',
    isActive: true,
    lines: [],
};

function isRecipeOutputCategory(category) {
    const normalized = String(category || '').toLocaleLowerCase('tr-TR');
    return normalized.includes('mamül') || normalized.includes('mamul');
}

export default function MaterialRecipesPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D' } }) {
    const [recipes, setRecipes] = useState([]);
    const [items, setItems] = useState([]);
    const [units, setUnits] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyForm);

    const canCreate = hasPermission('items.create');
    const canUpdate = hasPermission('items.update');
    const selected = recipes.find((recipe) => recipe.id === selectedId) || null;
    const recipeOutputItems = useMemo(
        () => items.filter((item) => item.isActive && isRecipeOutputCategory(item.category)),
        [items],
    );

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [recipeResponse, itemResponse, unitResponse] = await Promise.all([
                apiFetch(RECIPES_URL),
                apiFetch(ITEMS_URL),
                apiFetch(MATERIAL_UNITS_URL),
            ]);
            const [recipeData, itemData, unitData] = await Promise.all([
                readApiJson(recipeResponse, 'Reçeteler yüklenemedi.'),
                readApiJson(itemResponse, 'Malzemeler yüklenemedi.'),
                readApiJson(unitResponse, 'Malzeme birimleri yüklenemedi.'),
            ]);
            if (!recipeResponse.ok) throw new Error(getApiErrorMessage(recipeData, 'Reçeteler yüklenemedi.', recipeResponse.status));
            if (!itemResponse.ok) throw new Error(getApiErrorMessage(itemData, 'Malzemeler yüklenemedi.', itemResponse.status));
            if (!unitResponse.ok) throw new Error(getApiErrorMessage(unitData, 'Malzeme birimleri yüklenemedi.', unitResponse.status));
            setRecipes(recipeData);
            setItems(itemData);
            setUnits(unitData);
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

    const openNew = () => {
        if (!canCreate) return;
        setEditingId(null);
        setForm(emptyForm);
        setError('');
        setModalOpen(true);
    };

    const openEdit = (recipe) => {
        if (!recipe || !canUpdate) return;
        setEditingId(recipe.outputItemId);
        setForm({
            outputItemId: String(recipe.outputItemId),
            name: recipe.name || recipe.outputItemName || '',
            outputQuantity: String(recipe.outputQuantity || 1),
            isActive: recipe.isActive,
            lines: recipe.lines.map((line) => ({
                componentItemId: String(line.componentItemId),
                quantity: String(line.quantity),
                unit: line.unit || 'Adet',
            })),
        });
        setError('');
        setModalOpen(true);
    };

    const addLine = () => {
        setForm((current) => ({
            ...current,
            lines: [...current.lines, { componentItemId: '', quantity: '1', unit: units.find((unit) => unit.isActive)?.name || 'Adet' }],
        }));
    };

    const updateLine = (index, field, value) => {
        setForm((current) => ({
            ...current,
            lines: current.lines.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line),
        }));
    };

    const save = async (event) => {
        event.preventDefault();
        setError('');
        try {
            const payload = {
                name: form.name.trim(),
                outputQuantity: Number(form.outputQuantity) || 1,
                isActive: form.isActive,
                lines: form.lines.map((line) => ({
                    componentItemId: Number(line.componentItemId),
                    quantity: Number(line.quantity),
                    unit: line.unit,
                })),
            };
            const response = await apiFetch(`${RECIPES_URL}/by-item/${form.outputItemId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const result = await readApiJson(response, 'Reçete kaydedilemedi.');
            if (!response.ok) throw new Error(getApiErrorMessage(result, 'Reçete kaydedilemedi.', response.status));
            setModalOpen(false);
            await load();
            setSelectedId(result.id);
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    return (
        <div style={{ minHeight: 'calc(100vh - 56px)', padding: '24px 32px', background: '#fff', color: '#1e293b' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: '23px' }}>07 Reçete Listesi</h1>
                    <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '13px' }}>Mamül ve yarı mamüllerin kullanılan malzeme reçetelerini yönetin.</p>
                </div>
                <DefinitionExcelTransfer screenId="material-recipes" />
            </header>

            {error && <div role="alert" style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}

            <div className="hys-table-actions" role="toolbar" aria-label="Reçete işlemleri">
                {canCreate && <ActionButton action="add" onClick={openNew}>Yeni Reçete ({shortcutMap.NEW_RECORD})</ActionButton>}
                {canUpdate && <ActionButton action="edit" variant="edit" onClick={() => openEdit(selected)} disabled={!selected}>Düzenle ({shortcutMap.EDIT_RECORD})</ActionButton>}
            </div>

            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                    <thead><tr style={{ background: '#f1f5f9' }}>
                        <th style={{ padding: '10px', textAlign: 'left' }}>ID</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Kodu</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Tanımı</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Reçete</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Çıktı Miktarı</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Satır Sayısı</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>Aktif</th>
                    </tr></thead>
                    <tbody>
                        {loading ? <tr><td colSpan={7} style={{ padding: '24px' }}>Reçeteler yükleniyor...</td></tr>
                            : recipes.length === 0 ? <tr><td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Reçete bulunamadı.</td></tr>
                                : recipes.map((recipe) => (
                                    <tr
                                        key={recipe.id}
                                        onClick={() => setSelectedId(recipe.id)}
                                        onDoubleClick={() => openEdit(recipe)}
                                        style={{ cursor: 'pointer', background: selectedId === recipe.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0' }}
                                    >
                                        <td style={{ padding: '10px' }}>{recipe.id}</td>
                                        <td style={{ padding: '10px' }}>{recipe.outputItemCode}</td>
                                        <td style={{ padding: '10px' }}>{recipe.outputItemName}</td>
                                        <td style={{ padding: '10px' }}>{recipe.name || '-'}</td>
                                        <td style={{ padding: '10px' }}>{recipe.outputQuantity}</td>
                                        <td style={{ padding: '10px' }}>{recipe.lines.length}</td>
                                        <td style={{ padding: '10px' }}>{recipe.isActive ? 'Aktif' : 'Pasif'}</td>
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={save} style={{ width: 'min(760px, 96vw)', maxHeight: '92vh', overflowY: 'auto', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>{editingId ? 'Reçeteyi Düzenle' : 'Yeni Reçete'}</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                            <label style={{ display: 'grid', gap: '6px', fontSize: '13px', fontWeight: 600 }}>Mamül / Yarı Mamül *
                                <select required disabled={Boolean(editingId)} value={form.outputItemId} onChange={(event) => setForm((current) => ({ ...current, outputItemId: event.target.value }))}>
                                    <option value="">Malzeme seçin</option>
                                    {recipeOutputItems.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                                </select>
                            </label>
                            <label style={{ display: 'grid', gap: '6px', fontSize: '13px', fontWeight: 600 }}>Çıktı Miktarı *
                                <input required type="number" min="0.000001" step="0.000001" value={form.outputQuantity} onChange={(event) => setForm((current) => ({ ...current, outputQuantity: event.target.value }))} />
                            </label>
                        </div>
                        <label style={{ display: 'grid', gap: '6px', marginTop: '12px', fontSize: '13px', fontWeight: 600 }}>Reçete Adı
                            <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                        </label>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0 8px' }}>
                            <h3 style={{ margin: 0, fontSize: '15px' }}>Kullanılan Malzemeler</h3>
                            <ActionButton action="add" variant="secondary" onClick={addLine}>Satır Ekle</ActionButton>
                        </div>
                        <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <thead><tr style={{ background: '#f1f5f9' }}><th style={{ padding: '8px', textAlign: 'left' }}>Malzeme</th><th style={{ padding: '8px', textAlign: 'left' }}>Miktar</th><th style={{ padding: '8px', textAlign: 'left' }}>Birim</th><th style={{ padding: '8px', textAlign: 'left' }}>İşlem</th></tr></thead>
                                <tbody>
                                    {form.lines.length === 0 ? <tr><td colSpan={4} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>Reçete satırı eklenmedi.</td></tr> : form.lines.map((line, index) => (
                                        <tr key={index}>
                                            <td style={{ padding: '6px' }}>
                                                <select required value={line.componentItemId} onChange={(event) => updateLine(index, 'componentItemId', event.target.value)}>
                                                    <option value="">Malzeme seçin</option>
                                                    {items.filter((item) => item.isActive && Number(item.id) !== Number(form.outputItemId)).map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                                                </select>
                                            </td>
                                            <td style={{ padding: '6px' }}><input required type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} /></td>
                                            <td style={{ padding: '6px' }}><select value={line.unit} onChange={(event) => updateLine(index, 'unit', event.target.value)}>
                                                {!units.some((unit) => unit.isActive && unit.name === line.unit) && <option value={line.unit}>{line.unit} (mevcut)</option>}
                                                {units.filter((unit) => unit.isActive).map((unit) => <option key={unit.id} value={unit.name}>{unit.name} ({unit.code})</option>)}
                                            </select></td>
                                            <td style={{ padding: '6px' }}><ActionButton action="delete" variant="danger" onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((_, lineIndex) => lineIndex !== index) }))}>Sil</ActionButton></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <ActiveCancelActions checked={form.isActive} onChange={(isActive) => setForm((current) => ({ ...current, isActive }))} onCancel={() => setModalOpen(false)} cancelLabel="Vazgeç" />
                        {error && <div role="alert" style={{ marginTop: '12px', color: '#b91c1b' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <ActionButton action="save" variant="secondary" type="submit">Kaydet</ActionButton>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
