import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, localizeApiMessage } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from '../components/ActionButton';
import ListToolbarCount from '../components/ListToolbarCount';
import EntityAttachments from '../components/EntityAttachments';
import DefaultAttachmentIcon from '../components/DefaultAttachmentIcon';

const API_URL = 'https://localhost:7027/api/personnel';

const emptyPerson = {
    name: '',
    pdksNumber: '',
    nationalId: '',
    workStyle: '',
    payType: '',
    project: '',
    section: '',
    department: '',
    groupName: '',
    jobTitle: '',
    weekOffDays: '',
    employmentStartDate: '',
    employmentEndDate: '',
    weekdayStartTime: '',
    weekdayEndTime: '',
    saturdayStartTime: '',
    saturdayEndTime: '',
    grossMonthlySalary: '',
    grossDailyPay: '',
    netMonthlySalary: '',
    netDailyPay: '',
    isActive: true,
};

const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
};

async function getErrorMessage(response, fallback) {
    const body = await response.text();
    if (!body) return fallback;
    try {
        const parsed = JSON.parse(body);
        return localizeApiMessage(parsed.message || parsed.detail || parsed.title || body, fallback);
    } catch {
        return localizeApiMessage(body, fallback);
    }
}

function dateInput(value) {
    return value ? String(value).slice(0, 10) : '';
}

function timeInput(value) {
    return value ? String(value).slice(0, 5) : '';
}

function PersonnelPage() {
    const [people, setPeople] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [includeInactive, setIncludeInactive] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState(emptyPerson);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const attachmentSaveRef = useRef(null);

    const canCreate = hasPermission('personnel.create');
    const canUpdate = hasPermission('personnel.update');
    const canReadIdentity = hasPermission('personnel.identity.read');
    const canUpdateIdentity = hasPermission('personnel.identity.update');
    const canReadCompensation = hasPermission('personnel.compensation.read');
    const canUpdateCompensation = hasPermission('personnel.compensation.update');

    const loadPeople = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const response = await apiFetch(`${API_URL}?includeInactive=${includeInactive}`);
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Personel listesi yüklenemedi.'));
            setPeople(await response.json());
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setLoading(false);
        }
    }, [includeInactive]);

    useEffect(() => {
        loadPeople();
    }, [loadPeople]);

    const filteredPeople = useMemo(() => {
        const term = search.trim().toLocaleLowerCase('tr-TR');
        if (!term) return people;
        return people.filter((person) => [
            person.name, person.pdksNumber, person.project, person.section, person.department, person.jobTitle,
        ].some((value) => String(value || '').toLocaleLowerCase('tr-TR').includes(term)));
    }, [people, search]);

    const openNew = () => {
        setEditingId(null);
        setFormData(emptyPerson);
        setError('');
        setIsEditorOpen(true);
    };

    const openEdit = (person) => {
        if (!person || !canUpdate) return;
        setEditingId(person.id);
        setFormData({
            ...emptyPerson,
            ...person,
            employmentStartDate: dateInput(person.employmentStartDate),
            employmentEndDate: dateInput(person.employmentEndDate),
            weekdayStartTime: timeInput(person.weekdayStartTime),
            weekdayEndTime: timeInput(person.weekdayEndTime),
            saturdayStartTime: timeInput(person.saturdayStartTime),
            saturdayEndTime: timeInput(person.saturdayEndTime),
            grossMonthlySalary: person.grossMonthlySalary ?? '',
            grossDailyPay: person.grossDailyPay ?? '',
            netMonthlySalary: person.netMonthlySalary ?? '',
            netDailyPay: person.netDailyPay ?? '',
        });
        setError('');
        setIsEditorOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        const isEdit = editingId !== null;
        if (isEdit ? !canUpdate : !canCreate) {
            setError('Bu işlem için yetkiniz bulunmuyor.');
            return;
        }
        const payload = {
            ...formData,
            pdksNumber: canUpdateIdentity ? formData.pdksNumber : undefined,
            nationalId: canUpdateIdentity ? formData.nationalId : undefined,
            payType: canUpdateCompensation ? formData.payType : undefined,
            employmentStartDate: formData.employmentStartDate || null,
            employmentEndDate: formData.employmentEndDate || null,
            weekdayStartTime: formData.weekdayStartTime ? `${formData.weekdayStartTime}:00` : null,
            weekdayEndTime: formData.weekdayEndTime ? `${formData.weekdayEndTime}:00` : null,
            saturdayStartTime: formData.saturdayStartTime ? `${formData.saturdayStartTime}:00` : null,
            saturdayEndTime: formData.saturdayEndTime ? `${formData.saturdayEndTime}:00` : null,
            grossMonthlySalary: canUpdateCompensation ? formData.grossMonthlySalary === '' ? null : Number(formData.grossMonthlySalary) : undefined,
            grossDailyPay: canUpdateCompensation ? formData.grossDailyPay === '' ? null : Number(formData.grossDailyPay) : undefined,
            netMonthlySalary: canUpdateCompensation ? formData.netMonthlySalary === '' ? null : Number(formData.netMonthlySalary) : undefined,
            netDailyPay: canUpdateCompensation ? formData.netDailyPay === '' ? null : Number(formData.netDailyPay) : undefined,
        };
        try {
            const response = await apiFetch(isEdit ? `${API_URL}/${editingId}` : API_URL, {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Personel kaydedilemedi.'));
            const saved = await response.json();
            if (isEdit) await attachmentSaveRef.current?.();
            setPeople((current) => {
                const next = isEdit
                    ? current.map((person) => person.id === saved.id ? saved : person)
                    : [...current, saved];
                return next.sort((left, right) => left.name.localeCompare(right.name, 'tr-TR'));
            });
            setSelectedId(saved.id);
            setIsEditorOpen(false);
        } catch (saveError) {
            setError(saveError.message);
        }
    };

    const updateForm = (field, value) => setFormData((current) => ({ ...current, [field]: value }));

    const input = (label, field, type = 'text', options = {}) => (
        <label key={field} style={{ display: 'grid', gap: '5px', fontSize: '13px', fontWeight: 600 }}>
            {label}
            <input
                type={type}
                value={formData[field] ?? ''}
                onChange={(event) => updateForm(field, event.target.value)}
                style={fieldStyle}
                {...options}
            />
        </label>
    );

    return (
        <div style={{ padding: '24px 32px', minHeight: 'calc(100vh - 58px)', color: '#1e293b' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>Personel Listesi</h2>
            </div>
            {error && <div role="alert" style={{ padding: '12px', marginBottom: '12px', background: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}>{error}</div>}
            <div className="hys-table-actions" role="toolbar" aria-label="Personel işlemleri">
                <ActionButton action="add" disabled={!canCreate} onClick={openNew}>Yeni Personel</ActionButton>
                <ActionButton action="edit" variant="edit" disabled={!canUpdate || !people.some((person) => person.id === selectedId)} onClick={() => openEdit(people.find((person) => person.id === selectedId))}>Düzenle</ActionButton>
                <EntityAttachments entityType="personnel" entityId={selectedId} permissionModule="personnel" />
                <input aria-label="Personel ara" type="search" placeholder="Ad, proje veya bölüm ara" value={search} onChange={(event) => setSearch(event.target.value)} style={{ minWidth: '220px', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <input type="checkbox" checked={includeInactive} onChange={(event) => setIncludeInactive(event.target.checked)} />
                    Pasif kayıtları göster
                </label>
                <ListToolbarCount>Filtrelenen: <strong>{filteredPeople.length}</strong> / Toplam: <strong>{people.length}</strong></ListToolbarCount>
            </div>
            {loading ? <p>Personel listesi yükleniyor...</p> : (
                <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                        <thead>
                            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                                {['PDKS No', 'Personel Adı', 'Görsel', 'T.C. Kimlik No', 'Proje', 'Bölüm', 'Departman', 'Görev', 'Durum'].map((label) => <th key={label} style={{ padding: '10px' }}>{label}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPeople.map((person) => (
                                <tr
                                    key={person.id}
                                    onClick={() => setSelectedId(person.id === selectedId ? null : person.id)}
                                    onDoubleClick={() => openEdit(person)}
                                    style={{ borderTop: '1px solid #e2e8f0', background: person.id === selectedId ? '#dbeafe' : '#fff', cursor: 'pointer' }}
                                >
                                    <td style={cellStyle}>{person.pdksNumber || '-'}</td>
                                    <td style={cellStyle}>{person.name}</td>
                                    <td style={{ ...cellStyle, padding: '4px', textAlign: 'center' }}>
                                        <DefaultAttachmentIcon src={person.defaultImageDataUrl} alt={`${person.name} görseli`} />
                                    </td>
                                    <td style={cellStyle}>{person.nationalId || '-'}</td>
                                    <td style={cellStyle}>{person.project || '-'}</td>
                                    <td style={cellStyle}>{person.section || '-'}</td>
                                    <td style={cellStyle}>{person.department || '-'}</td>
                                    <td style={cellStyle}>{person.jobTitle || '-'}</td>
                                    <td style={cellStyle}>{person.isActive ? 'Aktif' : 'Pasif'}</td>
                                </tr>
                            ))}
                            {filteredPeople.length === 0 && <tr><td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Personel kaydı bulunamadı.</td></tr>}
                        </tbody>
                    </table>
                </div>
            )}

            {isEditorOpen && (
                <div className="hys-full-page-editor">
                    <form onSubmit={save} style={{ width: 'min(900px, 96vw)', maxHeight: '94vh', overflowY: 'auto', padding: '24px', background: '#fff', color: '#1e293b', borderRadius: '12px', boxShadow: '0 12px 32px rgba(0,0,0,.2)' }}>
                        <h2 style={{ margin: '0 0 16px', fontSize: '18px' }}>{editingId ? 'Personel Düzenle' : 'Yeni Personel'}</h2>
                        <div style={gridStyle}>
                            {input('Personel Adı *', 'name', 'text', { required: true, maxLength: 150 })}
                            {(canReadIdentity || canUpdateIdentity) && input('PDKS No', 'pdksNumber', 'text', { maxLength: 40 })}
                            {(canReadIdentity || canUpdateIdentity) && input('T.C. Kimlik No', 'nationalId', 'text', { maxLength: 11 })}
                            {input('Çalışma Şekli', 'workStyle', 'text', { maxLength: 100 })}
                            {input('Proje', 'project', 'text', { maxLength: 120 })}
                            {input('Bölüm', 'section', 'text', { maxLength: 120 })}
                            {input('Departman', 'department', 'text', { maxLength: 100 })}
                            {input('Grup', 'groupName', 'text', { maxLength: 100 })}
                            {input('Görev / Ünvan', 'jobTitle', 'text', { maxLength: 100 })}
                            {input('Hafta Tatili', 'weekOffDays', 'text', { maxLength: 100 })}
                            {input('İşe Giriş Tarihi', 'employmentStartDate', 'date')}
                            {input('İşten Ayrılma Tarihi', 'employmentEndDate', 'date')}
                            {input('Hafta İçi Başlangıç', 'weekdayStartTime', 'time')}
                            {input('Hafta İçi Bitiş', 'weekdayEndTime', 'time')}
                            {input('Cumartesi Başlangıç', 'saturdayStartTime', 'time')}
                            {input('Cumartesi Bitiş', 'saturdayEndTime', 'time')}
                            {(canReadCompensation || canUpdateCompensation) && input('Ücret Tipi', 'payType', 'text', { maxLength: 80 })}
                            {(canReadCompensation || canUpdateCompensation) && input('Brüt Aylık Ücret', 'grossMonthlySalary', 'number', { min: 0, step: '0.01' })}
                            {(canReadCompensation || canUpdateCompensation) && input('Brüt Günlük Ücret', 'grossDailyPay', 'number', { min: 0, step: '0.01' })}
                            {(canReadCompensation || canUpdateCompensation) && input('Net Aylık Ücret', 'netMonthlySalary', 'number', { min: 0, step: '0.01' })}
                            {(canReadCompensation || canUpdateCompensation) && input('Net Günlük Ücret', 'netDailyPay', 'number', { min: 0, step: '0.01' })}
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '16px', fontSize: '13px' }}>
                            <input type="checkbox" checked={formData.isActive} onChange={(event) => updateForm('isActive', event.target.checked)} />
                            Aktif
                        </label>
                        {editingId && <EntityAttachments entityType="personnel" entityId={editingId} permissionModule="personnel" embedded onSaveRef={attachmentSaveRef} />}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '18px' }}>
                            <ActionButton action="cancel" variant="secondary" onClick={() => setIsEditorOpen(false)}>İptal</ActionButton>
                            <button type="submit" style={{ padding: '9px 18px', background: '#2563eb', color: '#fff', border: 0, borderRadius: '6px', fontWeight: 600 }}>Kaydet</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

const cellStyle = { padding: '10px', whiteSpace: 'nowrap' };
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' };

export default PersonnelPage;
