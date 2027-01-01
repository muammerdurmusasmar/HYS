import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, readApiError } from '../apiClient';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import ListToolbarCount from '../components/ListToolbarCount';
import { FIXED_ASSET_DEFINITION_SCREENS } from '../data/menuRegistry';

const API_URL = 'https://localhost:7027/api/fixed-asset-definitions';
const EMPTY_FORM = { code: '', name: '', isActive: true, projectId: '', categoryDefinitionId: '', brandDefinitionId: '' };
const INPUT_STYLE = { width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#1e293b' };
const BUTTON_STYLE = { padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' };

function FixedAssetDefinitionsPage({ kind = FIXED_ASSET_DEFINITION_SCREENS[0].kind }) {
    const [definitions, setDefinitions] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const fetchDefinitions = useCallback(async () => {
        try {
            setError('');
            const response = await apiFetch(API_URL);
            if (!response.ok) throw new Error(await readApiError(response, 'Varlık tanımları alınamadı.'));
            setDefinitions(await response.json());
        } catch (fetchError) {
            setError(fetchError.message || 'Varlık tanımları alınamadı.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timeoutId = window.setTimeout(fetchDefinitions, 0);
        return () => window.clearTimeout(timeoutId);
    }, [fetchDefinitions]);

    const rows = useMemo(
        () => definitions.filter((definition) => definition.kind === kind),
        [definitions, kind]
    );
    const selected = rows.find((definition) => definition.id === selectedId) || null;
    const definitionScreen = FIXED_ASSET_DEFINITION_SCREENS.find((definitionKind) => definitionKind.kind === kind);
    const activeLabel = definitionScreen?.definitionLabel || definitionScreen?.label || 'Varlık Tanımı';
    const pageTitle = ['operation', 'project', 'brand', 'model'].includes(kind) ? definitionScreen?.label : `${activeLabel} Tanımları`;
    const showProjectColumn = kind === 'section';
    const showCategoryColumn = kind === 'brand';
    const showBrandColumn = kind === 'model';
    const parentKind = showCategoryColumn ? 'type' : showBrandColumn ? 'brand' : null;
    const parentField = showCategoryColumn ? 'categoryDefinitionId' : 'brandDefinitionId';
    const parentLabel = showCategoryColumn ? 'Kategori' : 'Marka';
    const projectOptions = definitions.filter((definition) => definition.kind === 'project' && definition.isActive);
    const parentOptions = definitions.filter((definition) => definition.kind === parentKind && definition.isActive);
    const hasRelationColumn = showProjectColumn || showCategoryColumn || showBrandColumn;

    const openNew = () => {
        setEditingId(null);
        setForm({ ...EMPTY_FORM });
        setError('');
        setMessage('');
        setEditorOpen(true);
    };

    const openEdit = (definition) => {
        setEditingId(definition.id);
        setForm({
            code: definition.code,
            name: definition.name,
            isActive: definition.isActive,
            projectId: definition.projectId ? String(definition.projectId) : '',
            categoryDefinitionId: definition.categoryDefinitionId ? String(definition.categoryDefinitionId) : '',
            brandDefinitionId: definition.brandDefinitionId ? String(definition.brandDefinitionId) : '',
        });
        setError('');
        setMessage('');
        setEditorOpen(true);
    };

    const saveDefinition = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        setMessage('');
        try {
            const response = await apiFetch(editingId ? `${API_URL}/${editingId}` : API_URL, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...form,
                    kind,
                    projectId: showProjectColumn && form.projectId ? Number(form.projectId) : null,
                    categoryDefinitionId: showCategoryColumn && form.categoryDefinitionId ? Number(form.categoryDefinitionId) : null,
                    brandDefinitionId: showBrandColumn && form.brandDefinitionId ? Number(form.brandDefinitionId) : null,
                }),
            });
            if (!response.ok) throw new Error(await readApiError(response, 'Varlık tanımı kaydedilemedi.'));
            setEditorOpen(false);
            setMessage(editingId ? 'Varlık tanımı güncellendi.' : 'Varlık tanımı eklendi.');
            await fetchDefinitions();
        } catch (saveError) {
            setError(saveError.message || 'Varlık tanımı kaydedilemedi.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div style={{ padding: '24px 32px', backgroundColor: '#fff', minHeight: 'calc(100vh - 58px)', color: '#1e293b' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '14px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>{pageTitle}</h2>
                <ListToolbarCount>Tanım sayısı: <strong>{rows.length}</strong></ListToolbarCount>
            </header>
            {error && !editorOpen && <div role="alert" style={{ marginBottom: '12px', padding: '12px', borderRadius: '6px', background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {message && <div role="status" style={{ marginBottom: '12px', padding: '12px', borderRadius: '6px', background: '#dcfce7', color: '#166534' }}>{message}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label={`${activeLabel} tanımları işlemleri`}>
                <ActionButton action="add" onClick={openNew}>Ekle</ActionButton>
                <ActionButton action="edit" variant="edit" onClick={() => selected && openEdit(selected)} disabled={!selected}>Düzenle</ActionButton>
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '560px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                            <th style={{ padding: '10px' }}>ID</th>
                            <th style={{ padding: '10px' }}>Kod</th>
                            <th style={{ padding: '10px' }}>Tanım</th>
                            {hasRelationColumn && <th style={{ padding: '10px' }}>{showProjectColumn ? 'Proje' : parentLabel}</th>}
                            <th style={{ padding: '10px' }}>Durum</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? <tr><td colSpan={hasRelationColumn ? 5 : 4} style={{ padding: '20px' }}>Varlık tanımları yükleniyor…</td></tr> : rows.length === 0 ? (
                            <tr><td colSpan={hasRelationColumn ? 5 : 4} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>{activeLabel} listesinde kayıt yok.</td></tr>
                        ) : rows.map((definition) => (
                            <tr
                                key={definition.id}
                                onClick={() => setSelectedId(definition.id)}
                                onDoubleClick={() => openEdit(definition)}
                                style={{ background: selectedId === definition.id ? '#dbeafe' : '#fff', borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}
                            >
                                <td style={{ padding: '9px 10px' }}>{definition.id}</td>
                                <td style={{ padding: '9px 10px' }}>{definition.code}</td>
                                <td style={{ padding: '9px 10px' }}>{definition.name}</td>
                                {hasRelationColumn && <td style={{ padding: '9px 10px' }}>{showProjectColumn ? definition.project?.name || '-' : showCategoryColumn ? definition.categoryDefinition?.name || '-' : definition.brandDefinition?.name || '-'}</td>}
                                <td style={{ padding: '9px 10px', color: definition.isActive ? '#166534' : '#991b1b' }}>{definition.isActive ? 'Aktif' : 'Pasif'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {editorOpen && (
                <div className="hys-full-page-editor" role="presentation">
                    <form onSubmit={saveDefinition} style={{ width: 'min(460px, 96vw)', padding: '22px', borderRadius: '10px', background: '#fff', boxShadow: '0 12px 40px #0003' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '19px' }}>{editingId ? `${activeLabel} tanımını düzenle` : `Yeni ${activeLabel}`}</h2>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Kod<input required maxLength={40} value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} /></label>
                        <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>Tanım<input required maxLength={150} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }} /></label>
                        {showProjectColumn && (
                            <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
                                Proje
                                <select value={form.projectId} onChange={(event) => setForm((current) => ({ ...current, projectId: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                    <option value="">Proje seçilmedi</option>
                                    {projectOptions.map((project) => <option key={project.id} value={project.id}>{project.code} - {project.name}</option>)}
                                </select>
                            </label>
                        )}
                        {parentKind && (
                            <label style={{ display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
                                {parentLabel}
                                <select required value={form[parentField]} onChange={(event) => setForm((current) => ({ ...current, [parentField]: event.target.value }))} style={{ ...INPUT_STYLE, marginTop: '5px', fontWeight: 400 }}>
                                    <option value="">{parentLabel} seçin</option>
                                    {parentOptions.map((parent) => <option key={parent.id} value={parent.id}>{parent.code} - {parent.name}</option>)}
                                </select>
                            </label>
                        )}
                        <ActiveCancelActions checked={form.isActive} onChange={(isActive) => setForm((current) => ({ ...current, isActive }))} onCancel={() => setEditorOpen(false)} />
                        {error && <div role="alert" style={{ marginBottom: '12px', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <button type="submit" disabled={saving} style={{ ...BUTTON_STYLE, border: 0, background: '#2563eb', color: '#fff' }}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default FixedAssetDefinitionsPage;
