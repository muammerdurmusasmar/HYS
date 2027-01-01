import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, getApiErrorMessage, readApiJson } from '../apiClient';
import ColumnGroupingBar from '../components/ColumnGroupingBar';
import ColumnVisibilityMenu from '../components/ColumnVisibilityMenu';
import ListToolbarCount from '../components/ListToolbarCount';
import ExcelExportButton from '../components/ExcelExportButton';
import GroupedTableRows from '../components/GroupedTableRows';
import { SortableTh } from '../components/PaginationBar';
import { hasPermission } from '../auth/permissionAccess';
import { getDefaultStatusDefinitionId } from '../utils/financeMovementDefaults';
import { calculateFinanceLineAmount, withSelectedItemUnit } from '../utils/financeMovementLine';
import ActionButton from '../components/ActionButton';
import ActiveCancelActions from '../components/ActiveCancelActions';
import PageFilterView, { PageFilterGroup } from '../components/PageFilterView';
import PageViewTabs from '../components/PageViewTabs';
import useColumnLayout from '../hooks/useColumnLayout';
import useTableGrouping from '../hooks/useTableGrouping';
import useTablePreferences from '../hooks/useTablePreferences';
import { sortRows, toggleSort } from '../utils/tableUtils';

const API_URL = 'https://localhost:7027/api/finance-movements';
const emptyFilters = {
  number: '', movementDate: '', movementTime: '', currentName: '', cashName: '',
  statusName: '', balanceUsd: '', balanceHas: '', isActive: '', description: '',
};
const FINANCE_COLUMNS = [
  { key: 'number', label: 'Hareket No', value: (row) => row.number },
  { key: 'movementDate', label: 'Tarih / Saat', value: (row) => `${dateOnly(row.movementDate)} ${row.movementTime || ''}` },
  { key: 'currentName', label: 'Cari', value: (row) => row.currentName },
  { key: 'cashName', label: 'Kasa', value: (row) => row.cashName },
  { key: 'statusName', label: 'Durum', value: (row) => row.statusName || '-' },
  { key: 'balanceUsd', label: 'USD', value: (row) => row.balanceUsd },
  { key: 'balanceHas', label: 'HAS', value: (row) => row.balanceHas },
  { key: 'isActive', label: 'Aktif', value: (row) => row.isActive ? 'Evet' : 'Hayır' },
];
const FINANCE_COLUMN_KEYS = FINANCE_COLUMNS.map((column) => column.key);
const FINANCE_COLUMN_WIDTHS = {
  number: 190, movementDate: 150, currentName: 190, cashName: 150,
  statusName: 140, balanceUsd: 110, balanceHas: 110, isActive: 90,
};
const FINANCE_LINE_COLUMNS = [
  { key: 'lineKind', label: 'Satır türü' },
  { key: 'movementType', label: 'Hareket türü' },
  { key: 'item', label: 'Malzeme / işçilik' },
  { key: 'quantity', label: 'Miktar' },
  { key: 'unit', label: 'Birim' },
  { key: 'milyem', label: 'Milyem' },
  { key: 'unitPrice', label: 'Birim fiyat' },
  { key: 'stoneWeight', label: 'Taş ağırlığı' },
  { key: 'currency', label: 'Döviz' },
  { key: 'debit', label: 'Borç' },
  { key: 'credit', label: 'Alacak' },
  { key: 'actions', label: 'İşlemler' },
];
const FINANCE_LINE_COLUMN_KEYS = FINANCE_LINE_COLUMNS.map((column) => column.key);
const FINANCE_LINE_COLUMN_WIDTHS = {
  lineKind: 120, movementType: 150, item: 200, quantity: 100, unit: 90,
  milyem: 100, unitPrice: 120, stoneWeight: 120, currency: 90,
  debit: 110, credit: 110, actions: 190,
};

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const emptyMovement = (statusDefinitionId = '') => ({
  number: '',
  currentAccountId: '',
  cashDefinitionId: '',
  statusDefinitionId,
  documentTypeDefinitionId: '',
  movementDate: today(),
  movementTime: new Date().toTimeString().slice(0, 5),
  description: '',
  deliveredTo: '',
  deliveredAt: '',
  stoneWeight: '',
  isActive: true,
  lines: [],
});

const emptyLine = () => ({
  lineKind: 'financial',
  movementTypeDefinitionId: '',
  itemId: '',
  stoneItemId: '',
  warehouseId: '',
  inventoryDirection: '',
  affectsInventory: false,
  quantity: '1',
  unit: '',
  milyem: '1',
  unitPrice: '',
  stoneWeight: '',
  currencyCode: 'TRY',
  debit: '',
  credit: '',
  isCalculated: true,
  isCredit: false,
  isMatched: false,
  projectCode: '',
  description: '',
});

const errorText = (error) => error?.message || 'İşlem tamamlanamadı.';
const numberValue = (value) => (value === '' || value == null ? 0 : Number(value));
const amount = (value) => Number(value || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateOnly = (value) => (value ? String(value).slice(0, 10) : '');
const localDateTime = (date, time) => (date ? `${date}T${time || '00:00'}` : null);
const eventToCombo = (event) => {
  const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
  if (ignoredKeys.includes(event.key)) return null;
  const parts = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  let keyName = event.key;
  if (keyName === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();
  parts.push(keyName);
  return parts.join('+');
};
function lineKindChanges(lineKind) {
  const changes = { lineKind };
  if (lineKind === 'stock' || lineKind === 'stone-issue') {
    changes.affectsInventory = true;
    changes.isCalculated = true;
    if (lineKind === 'stone-issue') changes.inventoryDirection = '2';
  } else if (lineKind === 'labor') {
    changes.isCalculated = true;
  } else {
    changes.affectsInventory = false;
    if (lineKind === 'financial') changes.isCalculated = true;
  }
  return changes;
}

function calculateLine(line) {
  return calculateFinanceLineAmount(line);
}

function movementToForm(movement) {
  return {
    number: movement.number || '',
    currentAccountId: String(movement.currentAccountId || ''),
    cashDefinitionId: String(movement.cashDefinitionId || ''),
    statusDefinitionId: String(movement.statusDefinitionId || ''),
    documentTypeDefinitionId: String(movement.documentTypeDefinitionId || ''),
    movementDate: dateOnly(movement.movementDate),
    movementTime: movement.movementTime || '',
    description: movement.description || '',
    deliveredTo: movement.deliveredTo || '',
    deliveredAt: dateOnly(movement.deliveredAt),
    stoneWeight: movement.stoneWeight ?? '',
    isActive: movement.isActive,
    lines: (movement.lines || []).map((line) => ({
      lineKind: line.lineKind || 'financial',
      movementTypeDefinitionId: String(line.movementTypeDefinitionId || ''),
      itemId: String(line.itemId || ''),
      stoneItemId: String(line.stoneItemId || ''),
      warehouseId: String(line.warehouseId || ''),
      inventoryDirection: line.inventoryDirection == null ? '' : String(line.inventoryDirection),
      affectsInventory: Boolean(line.affectsInventory),
      inventoryDetailsRestricted: Boolean(line.inventoryDetailsRestricted),
      quantity: String(line.quantity ?? '1'),
      unit: line.unit || '',
      milyem: String(line.milyem ?? '1'),
      unitPrice: String(line.unitPrice ?? ''),
      stoneWeight: String(line.stoneWeight ?? ''),
      currencyCode: line.currencyCode || 'TRY',
      debit: String(line.debit ?? ''),
      credit: String(line.credit ?? ''),
      isCalculated: Boolean(line.isCalculated),
      isCredit: Boolean(line.isCredit),
      isMatched: Boolean(line.isMatched),
      projectCode: line.projectCode || '',
      description: line.description || '',
    })),
  };
}

function FormField({ label, children }) {
  return <label className="finance-field"><span>{label}</span>{children}</label>;
}

export default function FinanceMovementsPage({ shortcutMap = { NEW_RECORD: 'Ctrl+A', EDIT_RECORD: 'Ctrl+D', CLOSE_MODAL: 'Escape' } }) {
  const canCreate = hasPermission('finance.create');
  const canUpdate = hasPermission('finance.update');
  const canReadInventory = hasPermission('stock-movements.read');
  const canCreateInventory = hasPermission('stock-movements.create');
  const canManageInventory = canReadInventory && canCreateInventory;
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineDraft, setLineDraft] = useState(emptyLine);
  const [editingLineIndex, setEditingLineIndex] = useState(null);
  const [selectedLineIndex, setSelectedLineIndex] = useState(null);
  const [lineColumnWidths, setLineColumnWidths] = useTablePreferences('finance-movement-lines', FINANCE_LINE_COLUMN_WIDTHS);
  const lineLayout = useColumnLayout('finance-movement-lines', FINANCE_LINE_COLUMN_KEYS);
  const [form, setForm] = useState(emptyMovement);
  const [filters, setFilters] = useState(emptyFilters);
  const [isFilterView, setIsFilterView] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'movementDate', direction: 'desc' });
  const [columnWidths, setColumnWidths] = useTablePreferences('finance-movements', FINANCE_COLUMN_WIDTHS);
  const financeLayout = useColumnLayout('finance-movements', FINANCE_COLUMN_KEYS);
  const financeGrouping = useTableGrouping('finance-movements', FINANCE_COLUMN_KEYS);
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [movementResponse, lookupResponse] = await Promise.all([
        apiFetch(`${API_URL}?includeInactive=true`),
        apiFetch(`${API_URL}/lookups`),
      ]);
      const [movementData, lookupData] = await Promise.all([
        readApiJson(movementResponse, 'Finans hareketleri yüklenemedi.'),
        readApiJson(lookupResponse, 'Finans tanımları yüklenemedi.'),
      ]);
      if (!movementResponse.ok) throw new Error(movementData?.message || 'Finans hareketleri yüklenemedi.');
      if (!lookupResponse.ok) throw new Error(lookupData?.message || 'Finans tanımları yüklenemedi.');
      setError('');
      setRows(movementData);
      setLookups(lookupData);
      setSelected((previous) => previous ? movementData.find((row) => row.id === previous.id) || null : null);
    } catch (loadError) {
      setError(errorText(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timerId = window.setTimeout(loadData, 0);
    return () => window.clearTimeout(timerId);
  }, [loadData]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const values = {
        number: row.number,
        movementDate: dateOnly(row.movementDate),
        movementTime: row.movementTime,
        currentName: row.currentName,
        cashName: row.cashName,
        statusName: row.statusName,
        balanceUsd: row.balanceUsd,
        balanceHas: row.balanceHas,
        isActive: row.isActive ? 'Evet' : 'Hayır',
        description: row.description,
      };
      return Object.entries(filters).every(([key, value]) =>
        !value.trim() || String(values[key] ?? '').toLocaleLowerCase('tr-TR').includes(value.trim().toLocaleLowerCase('tr-TR'))
      );
    });
  }, [filters, rows]);
  const visibleRows = useMemo(() => sortRows(
    filteredRows,
    sortConfig,
    (row, key) => FINANCE_COLUMNS.find((column) => column.key === key)?.value(row),
  ), [filteredRows, sortConfig]);
  const orderedFinanceColumns = financeLayout.columnOrder
    .map((key) => FINANCE_COLUMNS.find((column) => column.key === key))
    .filter(Boolean);
  const visibleFinanceColumns = orderedFinanceColumns.filter((column) => !financeLayout.hiddenColumns.includes(column.key));
  const totalFinanceColumnWidth = visibleFinanceColumns.reduce((total, column) => total + (columnWidths[column.key] ?? 120), 0);
  const groupedFinanceRows = hasPermission('finance.report') && financeGrouping.groupKeys.length > 0;
  const hasActiveFinanceFilter = Object.entries(filters).some(([, value]) => String(value).trim().length > 0);

  const resizeFinanceColumn = (event, key) => {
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
  const definitions = lookups?.definitions || [];
  const cashDefinitions = definitions.filter((item) => item.kind === 'cash');
  const statusDefinitions = definitions.filter((item) => item.kind === 'status');
  const documentTypeDefinitions = definitions.filter((item) => item.kind === 'document-type');
  const movementTypes = definitions.filter((item) => item.kind === 'movement-type');
  const currencies = definitions.filter((item) => item.kind === 'currency');
  const orderedStatusDefinitions = [...statusDefinitions].sort((left, right) => {
    if (Boolean(left.isDefault) !== Boolean(right.isDefault)) return left.isDefault ? -1 : 1;
    return String(left.name).localeCompare(String(right.name), 'tr');
  });
  const defaultStatusDefinitionId = getDefaultStatusDefinitionId(statusDefinitions);

  const openNew = () => {
    setSelected(null);
    setForm(emptyMovement(defaultStatusDefinitionId));
    setBalance(null);
    setError('');
    setEditing(false);
    setCreating(true);
  };

  const openEdit = (movement) => {
    setSelected(movement);
    setForm(movementToForm(movement));
    setBalance(null);
    setError('');
    setCreating(false);
    setEditing(true);
    loadBalance(movement.currentAccountId, dateOnly(movement.movementDate), movement.id);
  };

  const closeEditor = () => {
    setEditing(false);
    setCreating(false);
  };

  const updateForm = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const loadBalance = async (currentAccountId, asOfDate, movementId) => {
    if (!currentAccountId) {
      setBalance(null);
      return;
    }
    try {
      const params = new URLSearchParams({ asOfDate });
      if (movementId) params.set('excludeMovementId', movementId);
      const response = await apiFetch(`${API_URL}/balances/${currentAccountId}?${params}`);
      const data = await readApiJson(response, 'Cari bakiye alınamadı.');
      if (!response.ok) throw new Error(data?.message || 'Cari bakiye alınamadı.');
      setBalance(data);
    } catch (balanceError) {
      setError(errorText(balanceError));
      setBalance(null);
    }
  };

  const removeLine = (index) => {
    updateForm('lines', form.lines.filter((_, lineIndex) => lineIndex !== index));
    setSelectedLineIndex((current) => current === index ? null : current);
  };

  const openLineEditor = useCallback((index = null) => {
    setEditingLineIndex(index);
    setLineDraft(index === null ? emptyLine() : { ...form.lines[index] });
    setLineModalOpen(true);
  }, [form.lines]);
  const updateLineDraft = (field, value) => setLineDraft((current) => {
    if (field === 'lineKind') return { ...current, ...lineKindChanges(value) };
    if (field === 'itemId') return withSelectedItemUnit(current, value, lookups?.items || []);
    return { ...current, [field]: value };
  });
  const saveLineDraft = (event) => {
    event.preventDefault();
    setForm((current) => ({
      ...current,
      lines: editingLineIndex === null
        ? [...current.lines, lineDraft]
        : current.lines.map((line, index) => index === editingLineIndex ? lineDraft : line),
    }));
    setLineModalOpen(false);
    setEditingLineIndex(null);
  };
  const closeLineEditor = () => {
    setLineModalOpen(false);
    setEditingLineIndex(null);
  };

  useEffect(() => {
    if (!creating && !editing) return undefined;
    const handleLineShortcut = (event) => {
      if (lineModalOpen) return;
      const pressed = eventToCombo(event);
      if (pressed === String(shortcutMap.NEW_RECORD || 'Ctrl+A').trim()) {
        event.preventDefault();
        openLineEditor();
      }
      if (pressed === String(shortcutMap.EDIT_RECORD || 'Ctrl+D').trim() && selectedLineIndex !== null) {
        event.preventDefault();
        openLineEditor(selectedLineIndex);
      }
    };
    window.addEventListener('keydown', handleLineShortcut);
    return () => window.removeEventListener('keydown', handleLineShortcut);
  }, [creating, editing, lineModalOpen, selectedLineIndex, shortcutMap.NEW_RECORD, shortcutMap.EDIT_RECORD, openLineEditor]);

  const resizeLineColumn = (event, key) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = lineColumnWidths[key] ?? 120;
    const handleMove = (moveEvent) => setLineColumnWidths((current) => ({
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

  const renderLineTable = () => {
    const visibleLineColumns = lineLayout.visibleColumns
      .map((key) => FINANCE_LINE_COLUMNS.find((column) => column.key === key))
      .filter(Boolean);
    const totalLineWidth = visibleLineColumns.reduce((total, column) => total + (lineColumnWidths[column.key] ?? 120), 0);

    const lineValues = (line, index) => {
      const item = lookups?.items?.find((candidate) => String(candidate.id) === line.itemId);
      const movementType = movementTypes.find((candidate) => String(candidate.id) === line.movementTypeDefinitionId);
      const value = calculateLine(line);
      const lineKindNames = { financial: 'Finans', stock: 'Stok', labor: 'İşçilik', 'stone-issue': 'Taş çıkışı' };
      return {
        lineKind: lineKindNames[line.lineKind] || line.lineKind,
        movementType: movementType?.name || '-',
        item: item?.name || (line.inventoryDetailsRestricted ? 'Stok detayı kısıtlı' : '-'),
        quantity: amount(line.quantity),
        unit: line.unit,
        milyem: amount(line.milyem),
        unitPrice: amount(line.unitPrice),
        stoneWeight: amount(line.stoneWeight),
        currency: line.currencyCode,
        debit: amount(line.isCalculated && !line.isCredit ? value : line.debit),
        credit: amount(line.isCalculated && line.isCredit ? value : line.credit),
        actions: (
          <div className="finance-line-actions">
            <ActionButton action="edit" variant="secondary" disabled={line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory)} onClick={(event) => { event.stopPropagation(); openLineEditor(index); }}>Düzenle</ActionButton>
            <ActionButton action="delete" variant="danger" disabled={line.inventoryDetailsRestricted} onClick={(event) => { event.stopPropagation(); removeLine(index); }}>Kaldır</ActionButton>
          </div>
        ),
      };
    };

    return (
      <div className="finance-table-wrap finance-lines-table-wrap">
        <table className="finance-table finance-lines-table" style={{ width: `${Math.max(totalLineWidth, 1)}px`, minWidth: '100%', tableLayout: 'fixed' }}>
          <colgroup>{visibleLineColumns.map((column) => <col key={column.key} style={{ width: `${lineColumnWidths[column.key] ?? 120}px` }} />)}</colgroup>
          <thead><tr>
            {visibleLineColumns.map((column) => (
              <SortableTh
                key={column.key}
                label={column.label}
                sortKey={column.key}
                sortConfig={null}
                onSort={() => {}}
                onResizeStart={(event) => resizeLineColumn(event, column.key)}
                onColumnDragStart={lineLayout.setDraggedColumn}
                onColumnDrop={lineLayout.moveColumn}
                style={{ width: `${lineColumnWidths[column.key] ?? 120}px` }}
              />
            ))}
          </tr></thead>
          <tbody>
            {form.lines.length === 0 ? <tr><td colSpan={visibleLineColumns.length}>Hareket satırı eklenmedi.</td></tr> : form.lines.map((line, index) => {
              const values = lineValues(line, index);
              return (
                <tr
                  key={`line-${index}`}
                  className={selectedLineIndex === index ? 'is-selected' : ''}
                  onClick={() => setSelectedLineIndex(index)}
                  onDoubleClick={() => openLineEditor(index)}
                  title="Satırı düzenlemek için çift tıkla"
                  style={{ cursor: 'pointer' }}
                >
                  {visibleLineColumns.map((column) => <td key={column.key}>{values[column.key]}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        number: form.number.trim(),
        currentAccountId: Number(form.currentAccountId),
        cashDefinitionId: Number(form.cashDefinitionId),
        statusDefinitionId: form.statusDefinitionId ? Number(form.statusDefinitionId) : null,
        documentTypeDefinitionId: form.documentTypeDefinitionId ? Number(form.documentTypeDefinitionId) : null,
        movementDate: localDateTime(form.movementDate, form.movementTime),
        movementTime: form.movementTime || null,
        description: form.description.trim(),
        deliveredTo: form.deliveredTo.trim(),
        deliveredAt: form.deliveredAt ? `${form.deliveredAt}T00:00:00` : null,
        stoneWeight: numberValue(form.stoneWeight),
        isActive: form.isActive,
        lines: form.lines.map((line, index) => {
          const value = calculateLine(line);
          return {
            lineKind: line.lineKind,
            movementTypeDefinitionId: line.movementTypeDefinitionId ? Number(line.movementTypeDefinitionId) : null,
            itemId: line.itemId ? Number(line.itemId) : null,
            stoneItemId: line.stoneItemId ? Number(line.stoneItemId) : null,
            warehouseId: line.warehouseId ? Number(line.warehouseId) : null,
            inventoryDirection: line.inventoryDirection ? Number(line.inventoryDirection) : null,
            affectsInventory: Boolean(line.affectsInventory),
            quantity: numberValue(line.quantity),
            unit: line.unit.trim(),
            milyem: numberValue(line.milyem || 1),
            unitPrice: numberValue(line.unitPrice),
            stoneWeight: numberValue(line.stoneWeight),
            currencyCode: line.currencyCode.trim().toUpperCase(),
            debit: line.isCalculated ? (line.isCredit ? 0 : value) : numberValue(line.debit),
            credit: line.isCalculated ? (line.isCredit ? value : 0) : numberValue(line.credit),
            isCalculated: Boolean(line.isCalculated),
            isCredit: Boolean(line.isCredit),
            isMatched: Boolean(line.isMatched),
            projectCode: line.projectCode.trim(),
            description: line.description.trim(),
            sortOrder: index,
          };
        }),
      };
      const isExisting = Boolean(selected);
      const response = await apiFetch(isExisting ? `${API_URL}/${selected.id}` : API_URL, {
        method: isExisting ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await readApiJson(response, 'Finans hareketi kaydedilemedi.');
      if (!response.ok) throw new Error(getApiErrorMessage(result, 'Finans hareketi kaydedilemedi.', response.status));
      closeEditor();
      await loadData();
      setSelected(result);
    } catch (saveError) {
      setError(errorText(saveError));
    } finally {
      setSaving(false);
    }
  };

  const renderEditor = () => (
    <form className="finance-modal" onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="finance-editor-title">
      <header>
        <h2 id="finance-editor-title">{selected ? 'Finans hareketini düzenle' : 'Yeni finans hareketi'}</h2>
        <ActionButton action="cancel" variant="secondary" onClick={closeEditor}>Kapat</ActionButton>
      </header>
      <div className="finance-form-grid">
        <FormField label="Hareket numarası"><input value={form.number} onChange={(event) => updateForm('number', event.target.value)} /></FormField>
        <FormField label="Cari"><select value={form.currentAccountId} onChange={(event) => { updateForm('currentAccountId', event.target.value); loadBalance(event.target.value, form.movementDate, selected?.id); }} required>
          <option value="">Cari seçin</option>{lookups?.currents?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
        </select></FormField>
        <FormField label="Kasa"><select value={form.cashDefinitionId} onChange={(event) => updateForm('cashDefinitionId', event.target.value)} required>
          <option value="">Kasa seçin</option>{cashDefinitions.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
        </select></FormField>
        <FormField label="Durum"><select value={form.statusDefinitionId} onChange={(event) => updateForm('statusDefinitionId', event.target.value)}>
          <option value="">Seçilmedi</option>{orderedStatusDefinitions.map((item) => <option key={item.id} value={item.id}>{item.isDefault ? `★ ${item.name}` : item.name}</option>)}
        </select></FormField>
        <FormField label="Belge türü"><select value={form.documentTypeDefinitionId} onChange={(event) => updateForm('documentTypeDefinitionId', event.target.value)}>
          <option value="">Seçilmedi</option>{documentTypeDefinitions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></FormField>
        <FormField label="Tarih"><input type="date" value={form.movementDate} onChange={(event) => { updateForm('movementDate', event.target.value); loadBalance(form.currentAccountId, event.target.value, selected?.id); }} required /></FormField>
        <FormField label="Saat"><input type="time" value={form.movementTime} onChange={(event) => updateForm('movementTime', event.target.value)} /></FormField>
        <FormField label="Taş ağırlığı"><input type="number" step="0.001" min="0" value={form.stoneWeight} onChange={(event) => updateForm('stoneWeight', event.target.value)} /></FormField>
        <FormField label="Teslim alan"><input value={form.deliveredTo} onChange={(event) => updateForm('deliveredTo', event.target.value)} /></FormField>
        <FormField label="Teslim tarihi"><input type="date" value={form.deliveredAt} onChange={(event) => updateForm('deliveredAt', event.target.value)} /></FormField>
        <FormField label="Açıklama"><input value={form.description} onChange={(event) => updateForm('description', event.target.value)} /></FormField>
      </div>
      <ActiveCancelActions checked={form.isActive} onChange={(isActive) => updateForm('isActive', isActive)} onCancel={closeEditor} cancelLabel="Vazgeç" style={{ margin: '14px 0' }} />
      {balance && <div className="finance-summary finance-balance-preview">
        <span>Önceki TRY <b>{amount(balance.balanceTry)}</b></span><span>USD <b>{amount(balance.balanceUsd)}</b></span><span>HAS <b>{amount(balance.balanceHas)}</b></span>
      </div>}
      {error && <div className="finance-error" role="alert">{error}</div>}

          <div className="finance-lines-header">
            <h3>Hareket satırları</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ActionButton action="add" variant="secondary" onClick={() => openLineEditor()}>Satır Ekle ({shortcutMap.NEW_RECORD || 'Ctrl+A'})</ActionButton>
              <ColumnVisibilityMenu
                columns={FINANCE_LINE_COLUMNS}
                hiddenColumns={lineLayout.hiddenColumns}
                setHiddenColumns={lineLayout.setHiddenColumns}
                draggedColumn={lineLayout.draggedColumn}
                setDraggedColumn={lineLayout.setDraggedColumn}
                portalToToolbar={false}
              />
            </div>
          </div>
      {renderLineTable()}
      <footer className="finance-modal-footer">
        <ActionButton action="save" variant="secondary" type="submit" disabled={saving || Boolean(form.lines.some((line) => line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory)))}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</ActionButton>
      </footer>
    </form>
  );

  if (isFilterView) {
    return (
      <PageFilterView
        title="Finans Hareketleri"
        onApply={() => setIsFilterView(false)}
        onClear={() => setFilters({ ...emptyFilters })}
      >
        {[
          ['Durum', [['statusName', 'Durum']]],
          ['Hareket bilgileri', [['number', 'Hareket No'], ['movementDate', 'Tarih'], ['movementTime', 'Saat'], ['description', 'Açıklama']]],
          ['Cari ve kasa', [['currentName', 'Cari'], ['cashName', 'Kasa']]],
          ['Bakiye ve aktiflik', [['balanceUsd', 'USD Bakiye'], ['balanceHas', 'HAS Bakiye'], ['isActive', 'Aktif']]],
        ].map(([title, fields]) => (
          <PageFilterGroup title={title} key={title}>
            {fields.map(([key, label]) => (
              <label className="hys-page-filter-field" key={key}>
                {label}
                {key === 'statusName' ? (
                  <select value={filters.statusName} onChange={(event) => setFilters((current) => ({ ...current, statusName: event.target.value }))}>
                    <option value="">Tümü</option>
                    {orderedStatusDefinitions.map((item) => (
                      <option key={item.id} value={item.name}>{item.isDefault ? `★ ${item.name}` : item.name}</option>
                    ))}
                  </select>
                ) : key === 'isActive' ? (
                  <select value={filters.isActive} onChange={(event) => setFilters((current) => ({ ...current, isActive: event.target.value }))}>
                    <option value="">Tümü</option>
                    <option value="Evet">Aktif</option>
                    <option value="Hayır">Pasif</option>
                  </select>
                ) : (
                  <input value={filters[key]} onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))} />
                )}
              </label>
            ))}
          </PageFilterGroup>
        ))}
      </PageFilterView>
    );
  }

  return (
    <section className="finance-page">
      <header className="finance-header">
        <div>
          <h1>Finans Hareketleri</h1>
          <p>Finans kayıtları, döviz bakiyeleri ve yetkili stok bağlantıları</p>
        </div>
        <div className="finance-actions">
          <ExcelExportButton
            data={visibleRows}
            columns={visibleFinanceColumns.map((column) => ({ key: column.key, header: column.label, value: column.value }))}
            rows={visibleRows}
            fileName="finans-hareketleri"
            permissionModule="finance"
          />
          <ColumnVisibilityMenu
            columns={FINANCE_COLUMNS}
            hiddenColumns={financeLayout.hiddenColumns}
            setHiddenColumns={financeLayout.setHiddenColumns}
            draggedColumn={financeLayout.draggedColumn}
            setDraggedColumn={financeLayout.setDraggedColumn}
          />
        </div>
      </header>
      <div style={{ margin: '12px 0 10px' }}>
        <PageViewTabs activeView="list" onChange={(view) => setIsFilterView(view === 'filters')} />
      </div>

      {error && !creating && !editing && <div className="finance-error" role="alert">{error}</div>}
      <div className="hys-table-actions" role="toolbar" aria-label="Finans hareketleri tablosu işlemleri">
        {canCreate && <ActionButton action="add" onClick={openNew} disabled={!lookups}>Yeni Hareket</ActionButton>}
        {canUpdate && <ActionButton
          action="edit"
          variant="edit"
          disabled={!selected || selected.lines?.some((line) => line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory))}
          onClick={() => selected && openEdit(selected)}
        >Düzenle</ActionButton>}
        <ListToolbarCount>
          Filtrelenen: <strong>{visibleRows.length}</strong> / Toplam: <strong>{rows.length}</strong>
          {hasActiveFinanceFilter && <span style={{ marginLeft: '10px' }}>Filtre aktif</span>}
        </ListToolbarCount>
      </div>

      <ColumnGroupingBar
        columns={FINANCE_COLUMNS}
        groupKeys={financeGrouping.groupKeys}
        setGroupKeys={financeGrouping.setGroupKeys}
        permissionModule="finance"
      />

      <div className="finance-table-wrap">
        <table className="finance-table" style={{ width: `${totalFinanceColumnWidth}px`, minWidth: '100%', tableLayout: 'fixed' }}>
          <colgroup>{visibleFinanceColumns.map((column) => <col key={column.key} style={{ width: `${columnWidths[column.key] ?? 120}px` }} />)}</colgroup>
          <thead><tr>
            {visibleFinanceColumns.map((column) => (
              <SortableTh
                key={column.key}
                label={column.label}
                sortKey={column.key}
                sortConfig={sortConfig}
                onSort={(key, event) => setSortConfig((current) => toggleSort(current, key, event.shiftKey))}
                onResizeStart={(event) => resizeFinanceColumn(event, column.key)}
                onColumnDragStart={financeLayout.setDraggedColumn}
                onColumnDrop={financeLayout.moveColumn}
                style={{ width: `${columnWidths[column.key] ?? 120}px` }}
              />
            ))}
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={visibleFinanceColumns.length}>Yükleniyor...</td></tr> : visibleRows.length === 0 && !creating ? <tr><td colSpan={visibleFinanceColumns.length}>Kayıt bulunamadı.</td></tr> : (
              <GroupedTableRows
                rows={visibleRows}
                groupKeys={groupedFinanceRows ? financeGrouping.groupKeys : []}
                columns={FINANCE_COLUMNS}
                getGroupValue={(row, key) => FINANCE_COLUMNS.find((column) => column.key === key)?.value(row)}
                colSpan={visibleFinanceColumns.length}
                renderRow={(row) => (
              <tr
                key={row.id}
                className={selected?.id === row.id ? 'is-selected' : ''}
                onClick={() => setSelected(row)}
                onDoubleClick={() => canUpdate && openEdit(row)}
                title="Detay görmek için tek tıkla; düzenlemek için çift tıkla"
              >
                    {visibleFinanceColumns.map((column) => (
                      <td key={column.key}>
                        {column.key === 'movementDate' ? `${dateOnly(row.movementDate)} ${row.movementTime || ''}`
                          : ['balanceUsd', 'balanceHas'].includes(column.key) ? amount(column.value(row))
                            : column.value(row)}
                      </td>
                    ))}
                  </tr>
                )}
              />
            )}
          </tbody>
        </table>
      </div>

      {creating && (
        <div className="finance-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          {renderEditor()}
        </div>
      )}

      {selected && !editing && (
        <section className="finance-detail">
          <div className="finance-detail-heading">
            <h2>{selected.number} — {selected.currentName}</h2>
          </div>
          <p>{selected.description || 'Açıklama yok'} · {dateOnly(selected.movementDate)} {selected.movementTime}</p>
          {selected.lines?.some((line) => line.inventoryDetailsRestricted) && (
            <p className="finance-warning">Bu kayıtta stok hareketi var. Stok detayları için stok görüntüleme izni gerekir.</p>
          )}
          <div className="finance-summary">
            <span>USD bakiye <b>{amount(selected.balanceUsd)}</b></span>
            <span>HAS bakiye <b>{amount(selected.balanceHas)}</b></span>
          </div>
          <div className="finance-table-wrap">
            <table className="finance-table"><thead><tr><th>Tür</th><th>Malzeme</th><th>Miktar</th><th>Birim fiyat</th><th>Döviz</th><th>Borç</th><th>Alacak</th><th>Açıklama</th></tr></thead>
              <tbody>{(selected.lines || []).map((line) => <tr key={line.id}>
                <td>{line.lineKind}</td><td>{line.itemName || (line.inventoryDetailsRestricted ? 'Stok detayı kısıtlı' : '-')}</td>
                <td>{amount(line.quantity)} {line.unit}</td><td>{amount(line.unitPrice)}</td><td>{line.currencyCode}</td>
                <td>{amount(line.debit)}</td><td>{amount(line.credit)}</td><td>{line.description}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {editing && selected && (
        <div className="finance-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          <form className="finance-modal" onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="finance-editor-title">
            <header><h2 id="finance-editor-title">Finans hareketini düzenle</h2><ActionButton action="cancel" variant="secondary" onClick={closeEditor}>Kapat</ActionButton></header>
            <div className="finance-form-grid">
              <FormField label="Hareket numarası"><input value={form.number} onChange={(event) => updateForm('number', event.target.value)} /></FormField>
              <FormField label="Cari"><select value={form.currentAccountId} onChange={(event) => { updateForm('currentAccountId', event.target.value); loadBalance(event.target.value, form.movementDate, selected?.id); }} required>
                <option value="">Cari seçin</option>{lookups?.currents?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
              </select></FormField>
              <FormField label="Kasa"><select value={form.cashDefinitionId} onChange={(event) => updateForm('cashDefinitionId', event.target.value)} required>
                <option value="">Kasa seçin</option>{cashDefinitions.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
              </select></FormField>
              <FormField label="Durum"><select value={form.statusDefinitionId} onChange={(event) => updateForm('statusDefinitionId', event.target.value)}>
                <option value="">Seçilmedi</option>{orderedStatusDefinitions.map((item) => <option key={item.id} value={item.id}>{item.isDefault ? `★ ${item.name}` : item.name}</option>)}
              </select></FormField>
              <FormField label="Belge türü"><select value={form.documentTypeDefinitionId} onChange={(event) => updateForm('documentTypeDefinitionId', event.target.value)}>
                <option value="">Seçilmedi</option>{documentTypeDefinitions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></FormField>
              <FormField label="Tarih"><input type="date" value={form.movementDate} onChange={(event) => { updateForm('movementDate', event.target.value); loadBalance(form.currentAccountId, event.target.value, selected?.id); }} required /></FormField>
              <FormField label="Saat"><input type="time" value={form.movementTime} onChange={(event) => updateForm('movementTime', event.target.value)} /></FormField>
              <FormField label="Taş ağırlığı"><input type="number" step="0.001" min="0" value={form.stoneWeight} onChange={(event) => updateForm('stoneWeight', event.target.value)} /></FormField>
              <FormField label="Teslim alan"><input value={form.deliveredTo} onChange={(event) => updateForm('deliveredTo', event.target.value)} /></FormField>
              <FormField label="Teslim tarihi"><input type="date" value={form.deliveredAt} onChange={(event) => updateForm('deliveredAt', event.target.value)} /></FormField>
              <FormField label="Açıklama"><input value={form.description} onChange={(event) => updateForm('description', event.target.value)} /></FormField>
            </div>
            <ActiveCancelActions checked={form.isActive} onChange={(isActive) => updateForm('isActive', isActive)} onCancel={closeEditor} cancelLabel="Vazgeç" />
            {balance && <div className="finance-summary finance-balance-preview">
              <span>Önceki TRY <b>{amount(balance.balanceTry)}</b></span><span>USD <b>{amount(balance.balanceUsd)}</b></span><span>HAS <b>{amount(balance.balanceHas)}</b></span>
            </div>}
            {error && <div className="finance-error" role="alert">{error}</div>}

                      <div className="finance-lines-header">
                        <h3>Hareket satırları</h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <ActionButton action="add" variant="secondary" onClick={() => openLineEditor()}>Satır Ekle ({shortcutMap.NEW_RECORD || 'Ctrl+A'})</ActionButton>
                          <ColumnVisibilityMenu
                            columns={FINANCE_LINE_COLUMNS}
                            hiddenColumns={lineLayout.hiddenColumns}
                            setHiddenColumns={lineLayout.setHiddenColumns}
                            draggedColumn={lineLayout.draggedColumn}
                            setDraggedColumn={lineLayout.setDraggedColumn}
                            portalToToolbar={false}
                          />
                        </div>
                      </div>
            {renderLineTable()}
            <footer className="finance-modal-footer">
              <ActionButton action="save" variant="secondary" type="submit" disabled={saving || Boolean(form.lines.some((line) => line.inventoryDetailsRestricted || (line.affectsInventory && !canManageInventory)))}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</ActionButton>
            </footer>
          </form>
        </div>
      )}

      {lineModalOpen && (
        <div className="finance-line-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeLineEditor(); }}>
          <form className="finance-line-modal" onSubmit={saveLineDraft} role="dialog" aria-modal="true" aria-labelledby="finance-line-title">
            <header><h2 id="finance-line-title">{editingLineIndex === null ? 'Hareket satırı ekle' : 'Hareket satırını düzenle'}</h2><ActionButton action="cancel" variant="secondary" onClick={closeLineEditor}>Kapat</ActionButton></header>
            <div className="finance-line-grid">
              <FormField label="Satır türü"><select autoFocus value={lineDraft.lineKind} onChange={(event) => updateLineDraft('lineKind', event.target.value)}>
                <option value="financial">Finans</option><option value="stock" disabled={!canManageInventory}>Stok</option><option value="labor">İşçilik</option><option value="stone-issue" disabled={!canManageInventory}>Taş çıkışı</option>
              </select></FormField>
              <FormField label="Hareket türü"><select value={lineDraft.movementTypeDefinitionId} onChange={(event) => updateLineDraft('movementTypeDefinitionId', event.target.value)}>
                <option value="">Seçilmedi</option>{movementTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></FormField>
              <FormField label="Malzeme / işçilik kartı"><select value={lineDraft.itemId} onChange={(event) => updateLineDraft('itemId', event.target.value)}>
                <option value="">Seçilmedi</option>{lookups?.items?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
              </select></FormField>
              <FormField label="Miktar"><input type="number" step="0.001" value={lineDraft.quantity} onChange={(event) => updateLineDraft('quantity', event.target.value)} /></FormField>
              <FormField label="Birim"><input value={lineDraft.unit} readOnly={Boolean(lineDraft.itemId)} onChange={(event) => updateLineDraft('unit', event.target.value)} /></FormField>
              <FormField label="Milyem"><input type="number" step="0.001" value={lineDraft.milyem} onChange={(event) => updateLineDraft('milyem', event.target.value)} /></FormField>
              <FormField label="Birim fiyat"><input type="number" step="0.0001" value={lineDraft.unitPrice} onChange={(event) => updateLineDraft('unitPrice', event.target.value)} /></FormField>
              <FormField label="Taş ağırlığı"><input type="number" step="0.001" value={lineDraft.stoneWeight} onChange={(event) => updateLineDraft('stoneWeight', event.target.value)} /></FormField>
              <FormField label="Döviz"><select value={lineDraft.currencyCode} onChange={(event) => updateLineDraft('currencyCode', event.target.value)}>
                {currencies.map((item) => <option key={item.id} value={item.code}>{item.code}</option>)}
              </select></FormField>
              <FormField label="Borç"><input type="number" step="0.01" value={lineDraft.isCalculated && !lineDraft.isCredit ? calculateLine(lineDraft) : lineDraft.debit} disabled={lineDraft.isCalculated} onChange={(event) => updateLineDraft('debit', event.target.value)} /></FormField>
              <FormField label="Alacak"><input type="number" step="0.01" value={lineDraft.isCalculated && lineDraft.isCredit ? calculateLine(lineDraft) : lineDraft.credit} disabled={lineDraft.isCalculated} onChange={(event) => updateLineDraft('credit', event.target.value)} /></FormField>
              <FormField label="Açıklama"><input value={lineDraft.description} onChange={(event) => updateLineDraft('description', event.target.value)} /></FormField>
              <FormField label="Proje"><input value={lineDraft.projectCode} onChange={(event) => updateLineDraft('projectCode', event.target.value)} /></FormField>
              <label className="finance-check"><input type="checkbox" checked={lineDraft.isCalculated} onChange={(event) => updateLineDraft('isCalculated', event.target.checked)} /> Otomatik hesapla</label>
              <label className="finance-check"><input type="checkbox" checked={lineDraft.isCredit} onChange={(event) => updateLineDraft('isCredit', event.target.checked)} /> Alacak yönü</label>
              <label className="finance-check"><input type="checkbox" checked={lineDraft.isMatched} onChange={(event) => updateLineDraft('isMatched', event.target.checked)} /> Eşleştirildi</label>
              {lineDraft.affectsInventory && (
                canManageInventory ? <>
                  <FormField label="Depo"><select value={lineDraft.warehouseId} onChange={(event) => updateLineDraft('warehouseId', event.target.value)}>
                    <option value="">Depo seçin</option>{lookups?.warehouses?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select></FormField>
                  <FormField label="Stok yönü"><select value={lineDraft.inventoryDirection} onChange={(event) => updateLineDraft('inventoryDirection', event.target.value)}>
                    <option value="">Yön seçin</option><option value="1">Giriş</option><option value="2">Çıkış</option>
                  </select></FormField>
                  <FormField label="Taş stok kartı"><select value={lineDraft.stoneItemId} onChange={(event) => updateLineDraft('stoneItemId', event.target.value)}>
                    <option value="">Seçilmedi</option>{lookups?.items?.map((item) => <option key={item.id} value={item.id}>{item.code} - {item.name}</option>)}
                  </select></FormField>
                </> : <p className="finance-warning">Stok alanlarını düzenlemek için stok görüntüleme ve oluşturma izinleri gerekir.</p>
              )}
              {!lineDraft.affectsInventory && canManageInventory && (
                <label className="finance-check"><input type="checkbox" checked={lineDraft.affectsInventory} onChange={(event) => updateLineDraft('affectsInventory', event.target.checked)} /> Stok hareketi oluştur</label>
              )}
            </div>
            <div className="finance-line-footer">
              <span>{lineDraft.currencyCode} satır tutarı: <b>{amount(calculateLine(lineDraft))}</b></span>
            </div>
            <footer className="finance-modal-footer">
              <ActionButton action="cancel" variant="secondary" onClick={closeLineEditor}>Vazgeç</ActionButton>
                          <ActionButton action={editingLineIndex === null ? 'add' : 'edit'} variant="secondary" type="submit">{editingLineIndex === null ? 'Satırı ekle' : 'Satırı güncelle'}</ActionButton>
            </footer>
          </form>
        </div>
      )}

      <style>{`
        .finance-page{padding:24px;color:#243044}.finance-header,.finance-detail-heading,.finance-lines-header,.finance-modal>header,.finance-line-modal>header,.finance-modal-footer,.finance-line-footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .finance-header h1{margin:0 0 5px;font-size:24px}.finance-header p{margin:0;color:#6b7280}.finance-actions{display:flex;gap:10px;align-items:center}
        .finance-primary,.finance-toolbar button,.finance-detail button,.finance-lines-header button,.finance-modal-footer button,.finance-modal>header button,.finance-line-modal>header button{border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px;background:white;cursor:pointer}
        .finance-primary{background:#1769aa;border-color:#1769aa;color:white}.finance-toolbar{display:flex;gap:10px;margin:20px 0;align-items:center;flex-wrap:wrap}.finance-toolbar input{flex:1}.finance-default-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.finance-default-status label{font-size:12px;color:#475569}.finance-default-status select{min-width:150px}
        .finance-page input,.finance-page select{min-width:0;border:1px solid #cbd5e1;border-radius:5px;padding:8px;background:white;color:#243044}
        .finance-table-wrap{overflow:auto;border:1px solid #e2e8f0;border-radius:8px}.finance-table{width:100%;border-collapse:collapse;white-space:nowrap}.finance-table th,.finance-table td{text-align:left;padding:10px 12px;border-bottom:1px solid #e2e8f0}.finance-table td{overflow:hidden;text-overflow:ellipsis}.finance-table th{background:#f8fafc;font-size:12px;color:#536174}.finance-table tbody tr{cursor:pointer}.finance-table tbody tr:hover,.finance-table tbody tr.is-selected{background:#eff6ff}
        .finance-link{border:0;background:none;color:#1769aa;cursor:pointer}.finance-danger{color:#b42318!important}.finance-error,.finance-warning{padding:10px 12px;margin:12px 0;border-radius:6px;background:#fff2f0;color:#a5281b}.finance-detail{margin-top:20px;padding:16px;border:1px solid #e2e8f0;border-radius:8px}.finance-detail h2{margin:0}.finance-detail p{color:#64748b}
        .finance-summary{display:flex;gap:24px;flex-wrap:wrap;padding:12px 0}.finance-summary span{color:#64748b}.finance-summary b{margin-left:6px;color:#243044}
        .finance-modal-backdrop,.finance-line-modal-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:stretch;padding:0;background:#0f172a88}.finance-line-modal-backdrop{z-index:1100}.finance-modal,.finance-line-modal{width:100vw;height:100vh;max-height:none;box-sizing:border-box;overflow:auto;background:white;border-radius:0;padding:18px 24px;box-shadow:none}.finance-modal>header,.finance-line-modal>header{position:sticky;top:-18px;background:white;padding:2px 0 14px;z-index:1}.finance-modal>header h2,.finance-line-modal>header h2{margin:0}
        .finance-form-grid{display:grid;grid-template-columns:repeat(4,minmax(130px,1fr));gap:12px}.finance-line-grid{display:grid;grid-template-columns:repeat(6,minmax(110px,1fr));gap:8px}.finance-field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#475569}.finance-check{display:flex;align-items:center;gap:7px;font-size:13px;color:#475569}.finance-check input{min-width:auto}
        .finance-line-grid .finance-field{gap:3px;font-size:11px}.finance-line-grid input,.finance-line-grid select{height:32px;padding:5px 6px;font-size:12px}
        .finance-lines-header{margin-top:16px;margin-bottom: 12px;}.finance-lines-header h3{margin:0}.finance-lines-table-wrap{max-height:38vh}.finance-lines-table{font-size:12px}.finance-lines-table th,.finance-lines-table td{padding:7px 8px}.finance-line-actions{display:flex;gap:8px}.finance-line-actions button{font-size:12px}.finance-line-footer{margin-top:9px;padding-top:8px;border-top:1px solid #e2e8f0;color:#475569}
        .finance-modal-footer{position:sticky;bottom:0;padding:14px 0;background:white;justify-content:flex-end}.finance-modal-footer button:disabled{opacity:.55;cursor:not-allowed}
        @media(max-width:800px){.finance-page{padding:14px}.finance-header{align-items:flex-start;flex-direction:column}.finance-modal,.finance-line-modal{padding:14px}.finance-form-grid{grid-template-columns:repeat(2,minmax(120px,1fr))}.finance-line-grid{grid-template-columns:repeat(3,minmax(100px,1fr))}}
      `}</style>
    </section>
  );
}
