import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, readApiError } from '../apiClient';
import { hasPermission } from '../auth/permissionAccess';
import ActionButton from './ActionButton';
import { createImageIconFile } from '../utils/imageIcon';
import * as XLSX from 'xlsx';

const API_URL = 'https://localhost:7027/api/entity-attachments';
const FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt';
const MAXIMUM_FILE_SIZE = 10 * 1024 * 1024;
const isImageContentType = (contentType) => contentType?.toLowerCase().startsWith('image/') ?? false;

const formatFileSize = (bytes) => {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};

const startDownload = (url, fileName) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
};

function EntityAttachments({ entityType, entityId, permissionModule, embedded = false, onSaveRef }) {
    const [attachments, setAttachments] = useState([]);
    const [pendingDeleteIds, setPendingDeleteIds] = useState([]);
    const [pendingUploads, setPendingUploads] = useState([]);
    const [file, setFile] = useState(null);
    const [makeDefault, setMakeDefault] = useState(false);
    const [makeDefaultIcon, setMakeDefaultIcon] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [errorOwnerUrl, setErrorOwnerUrl] = useState('');
    const [attachmentsOwnerUrl, setAttachmentsOwnerUrl] = useState('');
    const [preview, setPreview] = useState(null);
    const fileInputRef = useRef(null);
    const pendingDeleteIdsRef = useRef([]);
    const pendingUploadsRef = useRef([]);
    const nextUploadIdRef = useRef(1);
    const canRead = hasPermission(`${permissionModule}.read`);
    const canUpdate = hasPermission(`${permissionModule}.update`);
    const canDelete = hasPermission(`${permissionModule}.delete`);
    const entityUrl = entityId ? `${API_URL}/${entityType}/${entityId}` : '';
    const currentAttachments = attachmentsOwnerUrl === entityUrl ? attachments : [];
    const defaultAttachment = currentAttachments.find((attachment) => attachment.isDefault);

    const hasDuplicateName = (fileName) => {
        const normalizedName = fileName.trim().toLowerCase();
        return currentAttachments.some((attachment) => attachment.fileName.trim().toLowerCase() === normalizedName)
            || pendingUploadsRef.current.some((upload) => upload.file.name.trim().toLowerCase() === normalizedName);
    };

    const showError = useCallback((message) => {
        setError(message);
        setErrorOwnerUrl(entityUrl);
    }, [entityUrl]);

    const selectFile = async (event) => {
        const selectedFile = event.target.files?.[0];
        setFile(null);
        setMakeDefault(false);
        setMakeDefaultIcon(false);
        if (!selectedFile) return;
        if (selectedFile.size > MAXIMUM_FILE_SIZE) {
            showError('Dosya boyutu 10 MB sınırını aşamaz.');
            event.target.value = '';
            return;
        }

        setBusy(true);
        showError('');
        try {
            setFile(await createImageIconFile(selectedFile));
        } catch (selectionError) {
            event.target.value = '';
            showError(selectionError.message || 'Dosya hazırlanamadı.');
        } finally {
            setBusy(false);
        }
    };

    const loadAttachments = useCallback(async () => {
        if (!entityUrl || !canRead) {
            setAttachments([]);
            setAttachmentsOwnerUrl(entityUrl);
            return;
        }

        const response = await apiFetch(entityUrl);
        if (!response.ok) throw new Error(await readApiError(response, 'Dosyalar yüklenemedi.'));
        setAttachments(await response.json());
        setAttachmentsOwnerUrl(entityUrl);
    }, [canRead, entityUrl]);

    useEffect(() => {
        let cancelled = false;
        if (!entityUrl || !canRead) return undefined;

        apiFetch(entityUrl)
            .then(async (response) => {
                if (!response.ok) throw new Error(await readApiError(response, 'Dosyalar yüklenemedi.'));
                return response.json();
            })
            .then((items) => {
                if (!cancelled) {
                    setAttachments(items);
                    setAttachmentsOwnerUrl(entityUrl);
                }
            })
            .catch((loadError) => {
                if (!cancelled) showError(loadError.message);
            });

        return () => { cancelled = true; };
    }, [canRead, entityUrl, showError]);

    useEffect(() => {
        const objectUrl = preview?.objectUrl;
        return () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [preview?.objectUrl]);

    const upload = async () => {
        if (!file || !canUpdate || !entityUrl) return;

        if (hasDuplicateName(file.name)) {
            showError('Bu dosya zaten eklenmiş.');
            return;
        }

        if (onSaveRef) {
            const nextUploads = [...pendingUploadsRef.current, {
                id: nextUploadIdRef.current++,
                file,
                isDefault: makeDefault,
                isDefaultIcon: makeDefaultIcon,
            }];
            pendingUploadsRef.current = nextUploads;
            setPendingUploads(nextUploads);
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            setMakeDefault(false);
            setMakeDefaultIcon(false);
            showError('');
            return;
        }

        setBusy(true);
        showError('');
        try {
            const body = new FormData();
            body.append('file', file);
            body.append('isDefault', String(makeDefault));
            body.append('isDefaultIcon', String(makeDefaultIcon));
            const response = await apiFetch(entityUrl, { method: 'POST', body });
            if (!response.ok) throw new Error(await readApiError(response, 'Dosya yüklenemedi.'));
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            await loadAttachments();
            setMakeDefault(false);
            setMakeDefaultIcon(false);
        } catch (uploadError) {
            showError(uploadError.message);
        } finally {
            setBusy(false);
        }
    };

    const chooseDefault = async (attachmentId) => {
        setBusy(true);
        showError('');
        try {
            const response = await apiFetch(`${entityUrl}/${attachmentId}/default`, { method: 'PUT' });
            if (!response.ok) throw new Error(await readApiError(response, 'Varsayılan dosya seçilemedi.'));
            await loadAttachments();
        } catch (updateError) {
            showError(updateError.message);
        } finally {
            setBusy(false);
        }
    };

    const chooseDefaultIcon = async (attachmentId) => {
        setBusy(true);
        showError('');
        try {
            const response = await apiFetch(`${entityUrl}/${attachmentId}/default-icon`, { method: 'PUT' });
            if (!response.ok) throw new Error(await readApiError(response, 'Varsayılan ikon seçilemedi.'));
            await loadAttachments();
        } catch (updateError) {
            showError(updateError.message);
        } finally {
            setBusy(false);
        }
    };

    const togglePendingDelete = (attachmentId) => {
        const nextIds = pendingDeleteIdsRef.current.includes(attachmentId)
            ? pendingDeleteIdsRef.current.filter((id) => id !== attachmentId)
            : [...pendingDeleteIdsRef.current, attachmentId];
        pendingDeleteIdsRef.current = nextIds;
        setPendingDeleteIds(nextIds);
    };

    const deleteAttachment = async (attachmentId) => {
        if (onSaveRef) {
            togglePendingDelete(attachmentId);
            return;
        }

        setBusy(true);
        showError('');
        try {
            const response = await apiFetch(`${entityUrl}/${attachmentId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error(await readApiError(response, 'Dosya silinemedi.'));
            await loadAttachments();
        } catch (deleteError) {
            showError(deleteError.message);
        } finally {
            setBusy(false);
        }
    };

    const downloadAttachment = async (attachment) => {
        setBusy(true);
        showError('');
        let objectUrl;
        try {
            const response = await apiFetch(`${entityUrl}/${attachment.id}/content`);
            if (!response.ok) throw new Error(await readApiError(response, 'Dosya indirilemedi.'));
            objectUrl = URL.createObjectURL(await response.blob());
            startDownload(objectUrl, attachment.fileName);
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        } catch (downloadError) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            showError(downloadError.message);
        } finally {
            setBusy(false);
        }
    };

    const removePendingUpload = (uploadId) => {
        const nextUploads = pendingUploadsRef.current.filter((upload) => upload.id !== uploadId);
        pendingUploadsRef.current = nextUploads;
        setPendingUploads(nextUploads);
    };

    const commitPendingChanges = useCallback(async () => {
        const uploads = [...pendingUploadsRef.current];
        const deleteIds = [...pendingDeleteIdsRef.current];
        if (uploads.length === 0 && deleteIds.length === 0) return;

        setBusy(true);
        showError('');
        try {
            for (const upload of uploads) {
                const body = new FormData();
                body.append('file', upload.file);
                body.append('isDefault', String(upload.isDefault));
                body.append('isDefaultIcon', String(upload.isDefaultIcon));
                const response = await apiFetch(entityUrl, { method: 'POST', body });
                if (!response.ok) throw new Error(await readApiError(response, 'Dosya yüklenemedi.'));
                const nextUploads = pendingUploadsRef.current.filter((item) => item.id !== upload.id);
                pendingUploadsRef.current = nextUploads;
                setPendingUploads(nextUploads);
            }
            for (const attachmentId of deleteIds) {
                const response = await apiFetch(`${entityUrl}/${attachmentId}`, { method: 'DELETE' });
                if (!response.ok) throw new Error(await readApiError(response, 'Dosya silinemedi.'));
                pendingDeleteIdsRef.current = pendingDeleteIdsRef.current.filter((id) => id !== attachmentId);
                setPendingDeleteIds(pendingDeleteIdsRef.current);
                setAttachments((current) => current.filter((attachment) => attachment.id !== attachmentId));
            }
        } catch (deleteError) {
            showError(deleteError.message);
            throw deleteError;
        } finally {
            setBusy(false);
        }
    }, [entityUrl, showError]);

    useEffect(() => {
        if (!onSaveRef) return undefined;
        onSaveRef.current = commitPendingChanges;
        return () => {
            if (onSaveRef.current === commitPendingChanges) onSaveRef.current = null;
        };
    }, [commitPendingChanges, onSaveRef]);

    const viewAttachment = async (attachment) => {
        if (!attachment) return;
        showError('');
        let objectUrl;
        try {
            const extension = attachment.fileName.split('.').pop()?.toLowerCase() || '';
            let content;

            const response = await apiFetch(`${entityUrl}/${attachment.id}/content`);
            if (!response.ok) throw new Error(await readApiError(response, 'Dosya görüntülenemedi.'));
            const blob = await response.blob();
            const signature = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
            const isCompoundDocument = signature.length >= 8
                && signature[0] === 0xd0
                && signature[1] === 0xcf
                && signature[2] === 0x11
                && signature[3] === 0xe0
                && signature[4] === 0xa1
                && signature[5] === 0xb1
                && signature[6] === 0x1a
                && signature[7] === 0xe1;
            const isZipDocument = signature.length >= 4
                && signature[0] === 0x50
                && signature[1] === 0x4b
                && signature[2] === 0x03
                && signature[3] === 0x04;

            if (extension === 'doc' && isCompoundDocument) {
                try {
                    const { parseMsDocToHtml } = await import('@file-viewer/doc');
                    const rendered = await parseMsDocToHtml(await blob.arrayBuffer());
                    const document = new DOMParser().parseFromString(rendered.html, 'text/html');
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'word', url: objectUrl, text: document.body.textContent || '' };
                } catch {
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'download', url: objectUrl };
                }
            } else if ((extension === 'docx' || (extension === 'doc' && isZipDocument)) && blob.size > 0) {
                const mammoth = await import('mammoth/mammoth.browser');
                const result = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
                const document = new DOMParser().parseFromString(result.value, 'text/html');
                objectUrl = URL.createObjectURL(blob);
                content = { kind: 'word', url: objectUrl, text: document.body.textContent || '' };
            } else {
                if (blob.type.startsWith('image/')) {
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'image', url: objectUrl };
                } else if (blob.type === 'application/pdf') {
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'pdf', url: objectUrl };
                } else if (['xlsx', 'xls', 'csv'].includes(extension)) {
                    const workbook = XLSX.read(await blob.arrayBuffer(), { type: 'array', cellDates: true });
                    const sheets = workbook.SheetNames.map((name) => ({
                        name,
                        rows: XLSX.utils.sheet_to_json(workbook.Sheets[name], {
                            header: 1,
                            defval: '',
                            range: { s: { r: 0, c: 0 }, e: { r: 499, c: 29 } },
                        }),
                    }));
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'spreadsheet', url: objectUrl, sheets, selectedSheet: sheets[0]?.name || '' };
                } else if (extension === 'txt') {
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'text', url: objectUrl, text: await blob.text() };
                } else {
                    objectUrl = URL.createObjectURL(blob);
                    content = { kind: 'download', url: objectUrl };
                }
            }

            setPreview({
                fileName: attachment.fileName,
                objectUrl,
                ...content,
            });
        } catch (viewError) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            showError(viewError.message);
        }
    };

    const viewDefault = () => viewAttachment(defaultAttachment);

    const closePreview = () => {
        setPreview(null);
    };

    if (!canRead) return null;

    if (!embedded) {
        return (
            <>
                <ActionButton
                    action="detail"
                    variant="secondary"
                    iconOnly
                    title="Varsayılan dosyayı görüntüle"
                    aria-label="Varsayılan dosyayı görüntüle"
                    disabled={!entityId || !defaultAttachment}
                    onClick={viewDefault}
                >
                    Varsayılan dosyayı görüntüle
                </ActionButton>
                {error && errorOwnerUrl === entityUrl && <span role="alert" style={{ color: '#b91c1c', fontSize: '12px' }}>{error}</span>}
                {preview && <AttachmentPreview preview={preview} onClose={closePreview} onSelectSheet={(name) => setPreview((current) => ({ ...current, selectedSheet: name }))} />}
            </>
        );
    }

    return (
        <>
            <section style={{ display: 'grid', gap: '10px', marginTop: '6px', padding: '14px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc' }}>
                <div>
                    <strong style={{ fontSize: '14px' }}>Ekli Dosyalar</strong>
                    <div style={{ marginTop: '3px', fontSize: '12px', color: '#64748b' }}>PDF, görsel ve Office dosyaları; en fazla 10 MB. Görseller kare simgeye dönüştürülür.</div>
                </div>
                {error && errorOwnerUrl === entityUrl && <div role="alert" style={{ color: '#b91c1c', fontSize: '13px' }}>{error}</div>}
                {currentAttachments.length === 0 ? (
                    <p style={{ margin: 0, padding: '10px', background: '#fff', borderRadius: '6px', color: '#64748b', fontSize: '13px' }}>Bu kayda henüz dosya eklenmemiş.</p>
                ) : (
                    <ul style={{ display: 'grid', gap: '8px', margin: 0, padding: 0, listStyle: 'none' }}>
                        {currentAttachments.map((attachment) => (
                            <li key={attachment.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '9px', border: '1px solid #e2e8f0', borderRadius: '6px', background: onSaveRef && pendingDeleteIds.includes(attachment.id) ? '#fff7ed' : '#fff', opacity: onSaveRef && pendingDeleteIds.includes(attachment.id) ? 0.75 : 1 }}>
                                <span style={{ flex: '1 1 200px', overflowWrap: 'anywhere', fontSize: '13px' }}>
                                    {attachment.fileName}
                                    {Number.isFinite(attachment.fileSize) && <small style={{ marginLeft: '8px', color: '#64748b', fontSize: '12px' }}>{formatFileSize(attachment.fileSize)}</small>}
                                    {attachment.isDefault && <strong style={{ marginLeft: '8px', color: '#166534', fontSize: '12px' }}>Varsayılan dosya</strong>}
                                    {attachment.isDefaultIcon && <strong style={{ marginLeft: '8px', color: '#166534', fontSize: '12px' }}>Ana liste simgesi</strong>}
                                    {onSaveRef && pendingDeleteIds.includes(attachment.id) && <strong style={{ display: 'block', color: '#c2410c', fontSize: '12px' }}>Kaydedince silinecek</strong>}
                                </span>
                                <ActionButton
                                    action="detail"
                                    variant="secondary"
                                    iconOnly
                                    title="Dosyayı görüntüle"
                                    aria-label={`Dosyayı görüntüle: ${attachment.fileName}`}
                                    onClick={() => viewAttachment(attachment)}
                                >
                                    Dosyayı görüntüle
                                </ActionButton>
                                <ActionButton
                                    action="download"
                                    variant="secondary"
                                    iconOnly
                                    title="İndir"
                                    aria-label={`İndir: ${attachment.fileName}`}
                                    disabled={busy}
                                    onClick={() => downloadAttachment(attachment)}
                                >
                                    İndir
                                </ActionButton>
                                {canUpdate && (
                                    <ActionButton
                                        action="edit"
                                        icon="star"
                                        iconOnly
                                        variant="secondary"
                                        disabled={busy || attachment.isDefault}
                                        title={attachment.isDefault ? 'Varsayılan dosya seçili' : 'Varsayılan seç'}
                                        aria-label={attachment.isDefault ? 'Varsayılan dosya seçili' : 'Varsayılan seç'}
                                        onClick={() => chooseDefault(attachment.id)}
                                    >
                                        Varsayılan seç
                                    </ActionButton>
                                )}
                                {canUpdate && isImageContentType(attachment.contentType) && (
                                    <ActionButton
                                        action="edit"
                                        icon="image"
                                        iconOnly
                                        variant="secondary"
                                        disabled={busy || attachment.isDefaultIcon}
                                        title={attachment.isDefaultIcon ? 'Ana liste simgesi seçili' : 'Varsayılan ikon yap'}
                                        aria-label={attachment.isDefaultIcon ? 'Ana liste simgesi seçili' : 'Varsayılan ikon yap'}
                                        onClick={() => chooseDefaultIcon(attachment.id)}
                                    >
                                        Varsayılan ikon yap
                                    </ActionButton>
                                )}
                                {canDelete && <ActionButton action={onSaveRef && pendingDeleteIds.includes(attachment.id) ? 'cancel' : 'delete'} variant="secondary" disabled={busy} onClick={() => deleteAttachment(attachment.id)}>{onSaveRef && pendingDeleteIds.includes(attachment.id) ? 'Silme işlemini geri al' : 'Sil'}</ActionButton>}
                            </li>
                        ))}
                    </ul>
                )}
                {pendingUploads.length > 0 && (
                    <ul aria-label="Kaydedilmeyi bekleyen dosyalar" style={{ display: 'grid', gap: '8px', margin: 0, padding: 0, listStyle: 'none' }}>
                        {pendingUploads.map((upload) => (
                            <li key={upload.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '9px', border: '1px solid #bfdbfe', borderRadius: '6px', background: '#eff6ff' }}>
                                <span style={{ flex: '1 1 200px', overflowWrap: 'anywhere', fontSize: '13px' }}>
                                    {upload.file.name}
                                    <small style={{ display: 'block', color: '#64748b', fontSize: '12px' }}>{formatFileSize(upload.file.size)}</small>
                                    <strong style={{ display: 'block', color: '#1d4ed8', fontSize: '12px' }}>
                                        Kaydedince eklenecek
                                        {upload.isDefault && ' · Varsayılan dosya'}
                                        {upload.isDefaultIcon && ' · Ana liste simgesi'}
                                    </strong>
                                </span>
                                <ActionButton action="cancel" variant="secondary" disabled={busy} onClick={() => removePendingUpload(upload.id)}>Ekleme işlemini geri al</ActionButton>
                            </li>
                        ))}
                    </ul>
                )}
                {canUpdate && (
                    <div style={{ display: 'grid', gap: '9px', paddingTop: '10px', borderTop: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>Varsayılan dosya ile ana liste ikonu birbirinden bağımsızdır. Yalnızca resimler ana liste ikonu olabilir. Resimler kare simgeye çevrilir.</div>
                        <label style={{ display: 'grid', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
                            Dosya seç
                            <input ref={fileInputRef} type="file" accept={FILE_ACCEPT} disabled={busy} onChange={selectFile} />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                            <input type="checkbox" checked={makeDefault} onChange={(event) => setMakeDefault(event.target.checked)} />
                            Varsayılan dosya olarak ayarla
                        </label>
                        {isImageContentType(file?.type) && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                <input type="checkbox" checked={makeDefaultIcon} onChange={(event) => setMakeDefaultIcon(event.target.checked)} />
                                Ana listede ikon olarak kullan
                            </label>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <ActionButton action="add" variant="secondary" disabled={!file || busy} onClick={upload}>{busy ? 'İşleniyor…' : onSaveRef ? 'Dosya Ekle' : 'Dosya Yükle'}</ActionButton>
                        </div>
                    </div>
                )}
            </section>
            {preview && <AttachmentPreview preview={preview} onClose={closePreview} onSelectSheet={(name) => setPreview((current) => ({ ...current, selectedSheet: name }))} />}
        </>
    );
}

function AttachmentPreview({ preview, onClose, onSelectSheet }) {
    const isSpreadsheet = preview.kind === 'spreadsheet';
    const activeSheet = preview.sheets?.find((sheet) => sheet.name === preview.selectedSheet);

    return (
        <div className="hys-full-page-editor" role="presentation">
            <section role="dialog" aria-modal="true" aria-labelledby="attachment-preview-title" style={{ display: 'flex', flexDirection: 'column', width: 'min(1000px, 96vw)', height: 'min(88vh, 900px)', padding: '18px', borderRadius: '10px', background: '#fff', color: '#1e293b', boxShadow: '0 12px 40px #0003' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                    <h2 id="attachment-preview-title" style={{ flex: 1, margin: 0, fontSize: '17px', overflowWrap: 'anywhere' }}>{preview.fileName}</h2>
                    <ActionButton
                        action="download"
                        variant="secondary"
                        iconOnly
                        title="İndir"
                        aria-label={`İndir: ${preview.fileName}`}
                        onClick={() => startDownload(preview.url, preview.fileName)}
                    >
                        İndir
                    </ActionButton>
                    <ActionButton action="cancel" variant="secondary" aria-label="Önizlemeyi kapat" title="Önizlemeyi kapat" onClick={onClose}>Kapat</ActionButton>
                </div>
                <div style={{ flex: 1, minHeight: 0, overflow: 'auto', marginTop: '12px' }}>
                    {preview.kind === 'image' && <img src={preview.url} alt={preview.fileName} style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', margin: 'auto', objectFit: 'contain' }} />}
                    {preview.kind === 'pdf' && <iframe title={preview.fileName} src={preview.url} style={{ width: '100%', height: '100%', minHeight: '500px', border: 0 }} />}
                    {isSpreadsheet && (
                        <div style={{ display: 'grid', gap: '10px' }}>
                            {preview.sheets.length > 1 && (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                    Çalışma sayfası
                                    <select value={preview.selectedSheet} onChange={(event) => onSelectSheet(event.target.value)}>
                                        {preview.sheets.map((sheet) => <option key={sheet.name} value={sheet.name}>{sheet.name}</option>)}
                                    </select>
                                </label>
                            )}
                            {activeSheet?.rows.length ? (
                                <div style={{ overflow: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                                    <table style={{ borderCollapse: 'collapse', fontSize: '13px' }}>
                                        <tbody>
                                            {activeSheet.rows.map((row, rowIndex) => (
                                                <tr key={rowIndex}>
                                                    {row.map((cell, cellIndex) => {
                                                        const Cell = rowIndex === 0 ? 'th' : 'td';
                                                        return <Cell key={cellIndex} style={{ minWidth: '100px', maxWidth: '320px', padding: '7px 9px', border: '1px solid #e2e8f0', textAlign: 'left', overflowWrap: 'anywhere', background: rowIndex === 0 ? '#f1f5f9' : '#fff' }}>{String(cell)}</Cell>;
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : <p>Bu çalışma sayfası boş.</p>}
                            <small style={{ color: '#64748b' }}>Önizlemede en fazla 500 satır ve 30 sütun gösterilir.</small>
                        </div>
                    )}
                    {preview.kind === 'word' && <pre style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', font: 'inherit', lineHeight: 1.6 }}>{preview.text.trim() || 'Belgede görüntülenecek metin bulunamadı.'}</pre>}
                    {preview.kind === 'text' && <pre style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', font: 'inherit' }}>{preview.text}</pre>}
                    {preview.kind === 'download' && (
                        <p style={{ padding: '18px', color: '#475569' }}>
                            Bu dosyanın içeriği tarayıcıda önizlenemiyor. Dosyayı indirip görüntüleyebilirsiniz.
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
}

export default EntityAttachments;
