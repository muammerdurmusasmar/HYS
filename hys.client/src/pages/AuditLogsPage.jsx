import { useEffect, useState } from 'react';
import { apiFetch } from '../apiClient';
import PageFilterView, { PageFilterGroup } from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import ExistingDataSelect from '../components/ExistingDataSelect';
import { getExistingDataOptions } from '../components/existingDataOptions';

const AUDIT_LOGS_URL = 'https://localhost:7027/api/audit-logs?take=500';
const ACTION_LABELS = { Created: 'Eklendi', Updated: 'Değiştirildi', Deleted: 'Silindi' };

const parseJson = (value) => {
    if (!value) return null;
    try { return JSON.parse(value); } catch { return value; }
};

const formatValue = (value) => {
    if (value == null) return '—';
    if (typeof value === 'boolean') return value ? 'Aktif' : 'Pasif';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
};

export default function AuditLogsPage() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [isFilterView, setIsFilterView] = useState(false);
    const [filters, setFilters] = useState({ dateFrom: '', dateTo: '', user: '', action: '', entity: '', entityId: '' });

    useEffect(() => {
        let cancelled = false;
        const loadLogs = async () => {
            try {
                const response = await apiFetch(AUDIT_LOGS_URL);
                const payload = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(payload?.message || 'İşlem geçmişi yüklenemedi.');
                if (!cancelled) setLogs(Array.isArray(payload) ? payload : []);
            } catch (loadError) {
                if (!cancelled) setError(loadError.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadLogs();
        return () => { cancelled = true; };
    }, []);

    const filteredLogs = logs.filter((log) => {
        const changedDate = String(log.changedAtUtc || '').slice(0, 10);
        const matchesText = (value, filter) => !filter || String(value ?? '').toLocaleLowerCase('tr-TR') === filter.trim().toLocaleLowerCase('tr-TR');
        return (!filters.dateFrom || changedDate >= filters.dateFrom)
            && (!filters.dateTo || changedDate <= filters.dateTo)
            && matchesText(log.changedByUserName, filters.user)
            && matchesText(log.action, filters.action)
            && matchesText(log.entityName, filters.entity)
            && matchesText(log.entityId, filters.entityId);
    });

    if (isFilterView) {
        return (
            <PageFilterView
                title="İşlem Geçmişi"
                onApply={() => setIsFilterView(false)}
                onClear={() => setFilters({ dateFrom: '', dateTo: '', user: '', action: '', entity: '', entityId: '' })}
            >
                <PageFilterGroup title="İşlem zamanı">
                    {[
                        ['dateFrom', 'Başlangıç Tarihi'],
                        ['dateTo', 'Bitiş Tarihi'],
                    ].map(([key, label]) => (
                        <label className="hys-page-filter-field" key={key}>
                            {label}
                            <input type="date" value={filters[key]} onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))} />
                        </label>
                    ))}
                </PageFilterGroup>
                <PageFilterGroup title="İşlemi yapan">
                    <label className="hys-page-filter-field">Kullanıcı<ExistingDataSelect value={filters.user} options={getExistingDataOptions(logs, (log) => log.changedByUserName)} onChange={(value) => setFilters((current) => ({ ...current, user: value }))} /></label>
                    <label className="hys-page-filter-field">İşlem<ExistingDataSelect value={filters.action} options={getExistingDataOptions(logs, (log) => log.action, (log) => ACTION_LABELS[log.action] || log.action)} onChange={(value) => setFilters((current) => ({ ...current, action: value }))} /></label>
                </PageFilterGroup>
                <PageFilterGroup title="Kayıt bilgileri">
                    <label className="hys-page-filter-field">Kayıt Türü<ExistingDataSelect value={filters.entity} options={getExistingDataOptions(logs, (log) => log.entityName)} onChange={(value) => setFilters((current) => ({ ...current, entity: value }))} /></label>
                    <label className="hys-page-filter-field">Kayıt ID<input type="number" value={filters.entityId} onChange={(event) => setFilters((current) => ({ ...current, entityId: event.target.value }))} /></label>
                </PageFilterGroup>
            </PageFilterView>
        );
    }

    return (
        <section style={{ padding: 24, color: '#0f172a' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 style={{ margin: '0 0 6px' }}>İşlem Geçmişi</h2>
                <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
            </div>
            <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 13 }}>
                Son 500 değişiklik; işlemi yapan kişi, zaman, kayıt kimliği ve alanların önceki/yeni değerleri.
            </p>
            {error && <div role="alert" style={{ padding: 12, marginBottom: 12, borderRadius: 7, background: '#fee2e2', color: '#991b1b' }}>{error}</div>}
            {loading ? <div style={{ padding: 16, color: '#64748b' }}>İşlem geçmişi yükleniyor…</div> : (
                <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 8 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                            {['Tarih', 'Kullanıcı', 'İşlem', 'Kayıt', 'Değişen alanlar'].map((heading) => <th key={heading} style={{ padding: 10, borderBottom: '1px solid #cbd5e1', whiteSpace: 'nowrap' }}>{heading}</th>)}
                        </tr></thead>
                        <tbody>
                            {filteredLogs.length === 0 ? <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#64748b' }}>Filtreye uygun işlem geçmişi bulunamadı.</td></tr> : filteredLogs.map((log) => {
                                const oldValues = parseJson(log.oldValuesJson) || {};
                                const newValues = parseJson(log.newValuesJson) || {};
                                const fields = parseJson(log.changedFieldsJson) || [];
                                return <tr key={log.id} style={{ verticalAlign: 'top', borderBottom: '1px solid #e2e8f0' }}>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{new Date(log.changedAtUtc).toLocaleString('tr-TR')}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{log.changedByUserName}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{ACTION_LABELS[log.action] || log.action}</td>
                                    <td style={{ padding: 10, whiteSpace: 'nowrap' }}>{log.entityName} · {log.entityId}</td>
                                    <td style={{ padding: 10, minWidth: 320 }}>
                                        {fields.map((field) => <div key={field} style={{ marginBottom: 3 }}>
                                            <b>{field}:</b> {formatValue(oldValues[field])} <span style={{ color: '#64748b' }}>→</span> {formatValue(newValues[field])}
                                        </div>)}
                                    </td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
