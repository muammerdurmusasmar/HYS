export const DEFAULT_PAGE_ICON_SIZES = {
    currents: { widthCm: 1, heightCm: 1 },
    items: { widthCm: 1, heightCm: 1 },
    'fixed-assets': { widthCm: 1, heightCm: 1 },
    personnel: { widthCm: 1, heightCm: 1 },
    warehouses: { widthCm: 1, heightCm: 1 },
};

export const PAGE_ICON_SIZE_PAGES = [
    { id: 'currents', label: 'Cari kartları' },
    { id: 'items', label: 'Malzeme listesi' },
    { id: 'fixed-assets', label: 'Demirbaş listesi' },
    { id: 'personnel', label: 'Personel listesi' },
    { id: 'warehouses', label: 'Depo listesi' },
];

export function getPageIconColumnMinWidth(size) {
    const widthCm = Number.isFinite(size?.widthCm) ? size.widthCm : 1;
    return Math.ceil(widthCm * 37.795 + 8);
}

export function matchesPageIconSizes(actual, expected) {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual) || !expected) return false;
    return PAGE_ICON_SIZE_PAGES.every(({ id }) =>
        Number(actual[id]?.widthCm) === Number(expected[id]?.widthCm) &&
        Number(actual[id]?.heightCm) === Number(expected[id]?.heightCm)
    );
}
