import { useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import { DEFAULT_PAGE_ICON_SIZES, matchesPageIconSizes, PAGE_ICON_SIZE_PAGES } from '../data/pageIconSizes';

const API_URL = 'https://localhost:7027/api/userpreferences/appearance';
const PAGE_ICON_SIZES_API_URL = 'https://localhost:7027/api/userpreferences/page-icon-sizes';
const SCHEMES = {
    blue: { label: 'Kurumsal mavi', color: '#2563EB' },
    teal: { label: 'Turkuaz', color: '#0F766E' },
    green: { label: 'Orman yeşili', color: '#15803D' },
    violet: { label: 'Mor', color: '#7C3AED' },
    amber: { label: 'Kehribar', color: '#B45309' },
};
const inputStyle = { padding: 9, border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit' };

export default function AppearanceSettingsPage({ value, onChange, pageIconSizes = DEFAULT_PAGE_ICON_SIZES, onPageIconSizesChange, canManagePageIconSizes = false }) {
    const [draft, setDraft] = useState(value);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [iconSizeDraft, setIconSizeDraft] = useState(null);
    const [iconSizeBusy, setIconSizeBusy] = useState(false);
    const [iconSizeError, setIconSizeError] = useState('');
    const [iconSizeNotice, setIconSizeNotice] = useState('');

    const displayedIconSizes = iconSizeDraft || pageIconSizes;

    const updateDraft = (next) => {
        setDraft(next);
        onChange(next);
    };

    const chooseScheme = (colorScheme) => updateDraft({
        ...draft,
        colorScheme,
        accentColor: SCHEMES[colorScheme]?.color || draft.accentColor,
    });

    const save = async (event) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try {
            const response = await apiFetch(API_URL, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Görünüm ayarları kaydedilemedi.');
            setDraft(result); onChange(result); setNotice('Görünüm ayarlarınız kaydedildi.');
        } catch (saveError) { setError(saveError.message); }
        finally { setBusy(false); }
    };

    const updateIconSize = (pageId, dimension, value) => {
        setIconSizeDraft((current) => ({
            ...(current || pageIconSizes),
            [pageId]: { ...(current || pageIconSizes)[pageId], [dimension]: value },
        }));
    };

    const savePageIconSizes = async (event) => {
        event.preventDefault();
        setIconSizeBusy(true); setIconSizeError(''); setIconSizeNotice('');
        try {
            const sizes = Object.fromEntries(PAGE_ICON_SIZE_PAGES.map(({ id }) => [id, {
                widthCm: Number(displayedIconSizes[id].widthCm),
                heightCm: Number(displayedIconSizes[id].heightCm),
            }]));
            const response = await apiFetch(PAGE_ICON_SIZES_API_URL, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(sizes),
            });
            let result = await readApiJson(response, 'Ana liste ikon boyutları kaydedilemedi.');
            if (!response.ok) {
                throw new Error(getApiErrorMessage(result, 'Ana liste ikon boyutları kaydedilemedi.', response.status));
            }
            if (!matchesPageIconSizes(result, sizes)) {
                const verificationResponse = await apiFetch(PAGE_ICON_SIZES_API_URL, { cache: 'no-store' });
                result = await readApiJson(verificationResponse, 'Kaydedilen ikon boyutları doğrulanamadı.');
                if (!verificationResponse.ok) {
                    throw new Error(getApiErrorMessage(result, 'Kaydedilen ikon boyutları doğrulanamadı.', verificationResponse.status));
                }
                if (!matchesPageIconSizes(result, sizes)) {
                    throw new Error('Sunucudan kaydedilen ikon boyutları doğrulanamadı. Sayfayı yenileyip tekrar deneyin.');
                }
            }
            setIconSizeDraft(result);
            onPageIconSizesChange(result);
            setIconSizeNotice('Ana liste ikon boyutları tüm kullanıcılar için kaydedildi.');
        } catch (saveError) {
            setIconSizeError(saveError.message || 'Ana liste ikon boyutları kaydedilemedi.');
        } finally {
            setIconSizeBusy(false);
        }
    };

    return (
        <main style={{ maxWidth: 920, margin: '0 auto', padding: '28px 32px', fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
            <h1 style={{ margin: 0, fontSize: 23 }}>Görünüm ve Kişiselleştirme</h1>
            <p style={{ margin: '6px 0 20px', color: '#64748b', fontSize: 13 }}>Renk şemasını, aydınlık/karanlık temayı ve tablo yoğunluğunu kendinize göre ayarlayın.</p>
            {error && <div role="alert" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{error}</div>}
            {notice && <div role="status" style={{ marginBottom: 14, padding: 10, borderRadius: 7, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{notice}</div>}

            <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 340px)', gap: 18, alignItems: 'start' }}>
                <section style={{ display: 'grid', gap: 16, padding: 18, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff' }}>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Renk şeması
                        <select value={draft.colorScheme} onChange={(event) => chooseScheme(event.target.value)} style={inputStyle}>
                            {Object.entries(SCHEMES).map(([key, scheme]) => <option key={key} value={key}>{scheme.label}</option>)}
                            <option value="custom">Özel renk</option>
                        </select>
                    </label>
                    {draft.colorScheme === 'custom' && <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>Vurgu rengi<input type="color" value={draft.accentColor} onChange={(event) => updateDraft({ ...draft, accentColor: event.target.value })} style={{ width: 72, height: 40, padding: 3, border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }} /></label>}

                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Tema
                        <select value={draft.theme} onChange={(event) => updateDraft({ ...draft, theme: event.target.value })} style={inputStyle}>
                            <option value="light">Aydınlık</option><option value="dark">Karanlık</option><option value="system">Windows temasını izle</option>
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Tablo ve liste yoğunluğu
                        <select value={draft.density} onChange={(event) => updateDraft({ ...draft, density: event.target.value })} style={inputStyle}>
                            <option value="comfortable">Rahat aralık</option><option value="compact">Daha fazla satır göster</option>
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                        Menü düzeni
                        <select value={draft.menuLayout || 'top'} onChange={(event) => updateDraft({ ...draft, menuLayout: event.target.value })} style={inputStyle}>
                            <option value="top">Üst modül menüsü</option>
                            <option value="side">Sol yan açılır menü</option>
                        </select>
                    </label>
                    <button type="submit" disabled={busy} style={{ justifySelf: 'start', padding: '10px 14px', border: 0, borderRadius: 6, background: draft.accentColor, color: '#fff', fontWeight: 650, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Kaydediliyor…' : 'Görünümü kaydet'}</button>
                </section>

                <aside style={{ padding: 18, border: '1px solid #cbd5e1', borderRadius: 9, background: draft.theme === 'dark' ? '#0f172a' : '#f8fafc', color: draft.theme === 'dark' ? '#e2e8f0' : '#0f172a' }}>
                    <strong style={{ display: 'block', marginBottom: 12 }}>Önizleme</strong>
                    <div style={{ padding: 14, borderRadius: 8, background: draft.theme === 'dark' ? '#1e293b' : '#fff', border: '1px solid #cbd5e1' }}>
                        <div style={{ fontSize: 12, color: draft.theme === 'dark' ? '#cbd5e1' : '#475569' }}>{draft.density === 'compact' ? 'Kompakt görünüm' : 'Rahat görünüm'}</div>
                        <button type="button" style={{ marginTop: 12, padding: '8px 11px', border: 0, borderRadius: 6, background: draft.accentColor, color: '#fff', fontWeight: 600 }}>Örnek işlem</button>
                    </div>
                    <p style={{ margin: '12px 0 0', fontSize: 11, lineHeight: 1.5, color: draft.theme === 'dark' ? '#cbd5e1' : '#64748b' }}>Renk ve tema tercihleri bu kullanıcı hesabında saklanır ve sonraki girişlerde de kullanılır.</p>
                </aside>
            </form>

            <section style={{ marginTop: 24, padding: 18, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff' }}>
                <h2 style={{ margin: '0 0 6px', fontSize: 17 }}>Sayfa bazında ana liste ikon boyutları</h2>
                <p style={{ margin: '0 0 14px', color: '#64748b', fontSize: 13 }}>
                    Ölçüler santimetredir ve tüm kullanıcılar için geçerlidir. Görsel kaynağı kare ikon olarak saklanır, burada belirtilen ölçüde görüntülenir.
                </p>
                {iconSizeError && <div role="alert" style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#fef2f2', color: '#b91c1c', fontSize: 13 }}>{iconSizeError}</div>}
                {iconSizeNotice && <div role="status" style={{ marginBottom: 12, padding: 10, borderRadius: 7, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{iconSizeNotice}</div>}
                <form onSubmit={savePageIconSizes} style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) repeat(2, minmax(120px, 160px))', gap: 12, padding: '0 8px', color: '#475569', fontSize: 12, fontWeight: 700 }}>
                        <span>Sayfa</span><span>Genişlik (cm)</span><span>Yükseklik (cm)</span>
                    </div>
                    {PAGE_ICON_SIZE_PAGES.map(({ id, label }) => (
                        <div key={id} style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) repeat(2, minmax(120px, 160px))', gap: 12, alignItems: 'center', padding: 8, borderTop: '1px solid #f1f5f9' }}>
                            <strong style={{ fontSize: 13 }}>{label}</strong>
                            <input
                                aria-label={`${label} ikon genişliği (cm)`}
                                type="number"
                                min="0.5"
                                max="5"
                                step="0.1"
                                required
                                disabled={!canManagePageIconSizes || iconSizeBusy}
                                value={displayedIconSizes[id].widthCm}
                                onChange={(event) => updateIconSize(id, 'widthCm', event.target.value)}
                                style={inputStyle}
                            />
                            <input
                                aria-label={`${label} ikon yüksekliği (cm)`}
                                type="number"
                                min="0.5"
                                max="5"
                                step="0.1"
                                required
                                disabled={!canManagePageIconSizes || iconSizeBusy}
                                value={displayedIconSizes[id].heightCm}
                                onChange={(event) => updateIconSize(id, 'heightCm', event.target.value)}
                                style={inputStyle}
                            />
                        </div>
                    ))}
                    {canManagePageIconSizes
                        ? <button type="submit" disabled={iconSizeBusy} style={{ justifySelf: 'start', marginTop: 4, padding: '10px 14px', border: 0, borderRadius: 6, background: '#2563eb', color: '#fff', fontWeight: 650, cursor: iconSizeBusy ? 'wait' : 'pointer' }}>{iconSizeBusy ? 'Kaydediliyor…' : 'İkon boyutlarını kaydet'}</button>
                        : <p style={{ margin: 0, color: '#64748b', fontSize: 12 }}>Bu boyutları değiştirmek için sistem ayarlarını güncelleme izni gerekir.</p>}
                </form>
            </section>
        </main>
    );
}
