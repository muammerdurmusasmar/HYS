export const WORK_ORDER_DEFINITION_SCREENS = [
    { id: 'work-order-statuses', kind: 'status', label: 'İş Emri Durumları', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-priorities', kind: 'priority', label: 'İş Emri Öncelikleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-types', kind: 'type', label: 'İş Emri Türleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-work-types', kind: 'work-type', label: 'İş Tipleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-waiting-reasons', kind: 'waiting-reason', label: 'Bekleme Nedenleri', permission: 'work-orders.menu', ready: true, favorite: true },
];

export const CURRENT_DEFINITION_SCREENS = [
    { id: 'current-type-definitions', kind: 'type', label: 'Cari Tipi', permission: 'currents.menu', ready: true, favorite: true, aliases: ['cari tipleri', 'cari tipi tanımları'] },
    { id: 'current-category-definitions', kind: 'category', label: 'Cari Kategori', permission: 'currents.menu', ready: true, favorite: true, aliases: ['cari kategorileri', 'cari kategori tanımları'] },
    { id: 'current-payment-method-definitions', kind: 'payment-method', label: 'Ödeme Şekli', permission: 'currents.menu', ready: true, favorite: true, aliases: ['ödeme şekilleri', 'ödeme yöntemi'] },
    { id: 'current-payment-term-definitions', kind: 'payment-term', label: 'Ödeme Vadeleri', permission: 'currents.menu', ready: true, favorite: true, aliases: ['ödeme vadesi', 'ödeme vadeleri'] },
    { id: 'current-activity-definitions', kind: 'activity', label: 'Faaliyet Listesi', permission: 'currents.menu', ready: true, favorite: true, aliases: ['faaliyet listesi', 'faaliyet tanımları'] },
    { id: 'current-city-definitions', kind: 'city', label: 'Şehir Listesi', permission: 'currents.menu', ready: true, favorite: true, aliases: ['şehir listesi', 'şehir tanımları'] },
    { id: 'current-district-definitions', kind: 'district', label: 'İlçe Listesi', permission: 'currents.menu', ready: true, favorite: true, aliases: ['ilçe listesi', 'ilçe tanımları'] },
];

export const FINANCE_DEFINITION_SCREENS = [
    { id: 'finance-banks', kind: 'bank', label: 'Banka Listesi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['banka listesi', 'banka tanımları'] },
    { id: 'finance-countries', kind: 'country', label: 'Ülke Listesi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['ülke listesi', 'ülke tanımları'] },
    { id: 'finance-cards', kind: 'card', label: 'Kart Listesi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['kart listesi', 'kart tanımları'] },
    { id: 'finance-currencies', kind: 'currency', label: 'Döviz Cinsi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['döviz cinsi', 'para birimleri'] },
    { id: 'finance-document-types', kind: 'document-type', label: 'Evrak Tipi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['evrak tipi', 'finans evrak tipleri'] },
    { id: 'finance-rates', kind: 'rate', label: 'Kur Listesi', permission: 'finance.menu', ready: true, favorite: true, aliases: ['kur listesi', 'döviz kurları'] },
];

export const FIXED_ASSET_DEFINITION_SCREENS = [
    { id: 'fixed-asset-status-definitions', kind: 'status', label: 'Varlık Durumu', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık durumları', 'varlık durumu tanımları'] },
    { id: 'fixed-asset-type-definitions', kind: 'type', label: 'Varlık Türü', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık türleri', 'varlık türü tanımları'] },
    { id: 'fixed-asset-group-definitions', kind: 'group', label: 'Varlık Grubu', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık grupları', 'varlık grup tanımları'] },
    { id: 'fixed-asset-section-definitions', kind: 'section', label: 'Varlık Kısmı', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık kısımları', 'kısım tanımları'] },
    { id: 'fixed-asset-usage-place-definitions', kind: 'usage-place', label: 'Varlık Sarf Yeri', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık sarf yerleri', 'sarf yeri tanımları'] },
    { id: 'fixed-asset-operation-definitions', kind: 'operation', label: 'İşletme Listesi', definitionLabel: 'İşletme', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık işletmeleri', 'işletme tanımları', 'varlık işletme listesi'] },
    { id: 'fixed-asset-project-definitions', kind: 'project', label: 'Proje Listesi', definitionLabel: 'Proje', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['varlık projeleri', 'proje tanımları'] },
    { id: 'fixed-asset-brand-definitions', kind: 'brand', label: 'Marka Listesi', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['marka listesi', 'marka tanımları'] },
    { id: 'fixed-asset-model-definitions', kind: 'model', label: 'Model Listesi', permission: 'fixed-assets.menu', ready: true, favorite: true, aliases: ['model listesi', 'model tanımları'] },
];

export const MATERIAL_DEFINITION_SCREENS = [
    { id: 'warehouses', label: '01 Ambar Listesi', permission: 'warehouses.menu', ready: true, favorite: true, aliases: ['depo listesi', 'depo tanımları', 'ambar listesi', 'ambar tanımları', 'depolar', 'depo yönetimi'] },
    { id: 'material-scopes', label: '03 Kapsam Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['kapsam listesi', 'kapsam tanımları'] },
    { id: 'material-groups', label: '04 Grup Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['grup listesi', 'malzeme grupları', 'malzeme grup tanımları'] },
    { id: 'material-subgroups', label: '05 Alt Grup Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['alt grup listesi', 'alt gruplar', 'malzeme alt grupları'] },
    { id: 'material-special-codes', label: '06 ÖzelKod Tanımları', permission: 'items.menu', ready: true, favorite: true, aliases: ['özel kod tanımları', 'özel kod'] },
    { id: 'material-recipes', label: '07 Reçete Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['reçete listesi', 'malzeme reçeteleri'] },
    { id: 'material-types', label: '08 Malzeme Türü Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['malzeme türleri', 'malzeme türü'] },
    { id: 'material-categories', label: '09 Kategori Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['kategori listesi', 'malzeme kategorileri', 'kategori tanımları'] },
    { id: 'material-units', label: '10 Birim Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['birim listesi', 'birimler'] },
    { id: 'currency-units', label: '11 Para Birim Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['para birimleri', 'para birimi'] },
    { id: 'material-vat-definitions', label: '12 KDV Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['kdv listesi', 'kdv tanımları'] },
    { id: 'material-unit-prices', label: '13 Malzeme Birim Fiyat Listesi', permission: 'items.menu', ready: true, favorite: true, aliases: ['malzeme birim fiyat', 'birim fiyat listesi'] },
];

export const MATERIAL_SPECIAL_CODE_SCREEN = MATERIAL_DEFINITION_SCREENS.find(
    (screen) => screen.id === 'material-special-codes'
);

export const MATERIAL_REPORT_SCREENS = [
    { id: 'material-reports', label: 'Malzeme Raporları', permission: 'items.menu', ready: false, phase: 'Planlandı', aliases: ['malzeme raporu', 'malzeme raporları'] },
];

export const INVENTORY_OPERATION_TYPE_OPTIONS = [
    { key: 'stock-in', value: 1, label: '+ Stok Girişi' },
    { key: 'stock-out', value: 2, label: '- Stok Çıkışı' },
    { key: 'warehouse-transfer', value: 'warehouse-transfer', label: 'Depo Transferi' },
];

export const HOME_SCREEN = {
    id: 'home',
    label: 'Ana Sayfa',
    public: true,
    aliases: ['ana ekran', 'başa dön'],
};

const MAIN_MENU_ORDER = ['malzeme', 'maintenance', 'varlik', 'finance', 'demirbas', 'personnel'];

export const MENU_TREE = [
    {
        key: 'malzeme',
        label: 'Malzeme Yönetimi',
        icon: '📦',
        children: [
            { id: 'items', label: 'Malzeme Listesi', icon: '📋', permission: 'items.menu', ready: true, favorite: true, aliases: ['malzeme kartları', 'malzemeler', 'stok kartları'] },
            { id: 'stock-movements', label: 'Malzeme Hareket Listesi', icon: '🔄', permission: 'stock-movements.menu', ready: true, favorite: true, aliases: ['stok hareketleri', 'hareket fişleri'] },
            { ...MATERIAL_SPECIAL_CODE_SCREEN, icon: '🏷' },
            {
                key: 'malzeme-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: MATERIAL_DEFINITION_SCREENS
                    .filter((screen) => screen.id !== MATERIAL_SPECIAL_CODE_SCREEN.id)
                    .map((screen) => ({ ...screen, favorite: screen.ready ? true : false })),
            },
            {
                key: 'malzeme-raporlar',
                label: 'Raporlar',
                icon: '📊',
                screens: MATERIAL_REPORT_SCREENS,
            },
        ],
    },
    {
        key: 'demirbas',
        label: 'Demirbaş & Zimmet',
        icon: '🏷',
        children: [
            { id: 'custody', label: 'Zimmet İşlemleri', icon: '🔄', ready: true, favorite: true, permission: 'asset-custodies.menu', aliases: ['zimmet listesi', 'zimmetler'] },
        ],
    },
    {
        key: 'varlik',
        label: 'Varlık Yönetimi',
        icon: '🏷',
        children: [
            { id: 'asset-cards', label: 'Varlık Listesi', icon: '📋', ready: true, favorite: true, permission: 'fixed-assets.menu', aliases: ['varlık yönetimi', 'varlık listesi', 'cari varlıkları', 'demirbaş listesi', 'demirbaşlar', 'varlıklar'] },
            {
                key: 'varlik-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: FIXED_ASSET_DEFINITION_SCREENS,
            },
        ],
    },
    {
        key: 'finance',
        label: 'Finans Yönetimi',
        icon: '💰',
        children: [
            { id: 'finance-movements', label: 'Finans Hareketleri', icon: '💱', ready: true, favorite: true, permission: 'finance.menu', aliases: ['finans hareketleri', 'kasa hareketleri', 'cari finans hareketleri'] },
            { id: 'currents', label: 'Cari Kartları', icon: '📇', ready: true, favorite: true, permission: 'currents.menu', aliases: ['cari yönetimi', 'cari listesi', 'cari kartı', 'müşteri ve tedarikçi listesi'] },
            {
                key: 'finance-definitions',
                label: 'Tanımlar',
                icon: '📁',
                children: [
                    {
                        key: 'current-definitions',
                        label: 'Cari Tanımlar',
                        icon: '📁',
                        screens: CURRENT_DEFINITION_SCREENS,
                    },
                    {
                        key: 'finance-definition-lists',
                        label: 'Finans Tanımları',
                        icon: '📁',
                        screens: FINANCE_DEFINITION_SCREENS,
                    },
                ],
            },
        ],
    },
    {
        key: 'maintenance',
        label: 'Bakım Yönetimi',
        icon: '🛠',
        children: [
            { id: 'work-orders', label: 'İş Emirleri', icon: '🛠', permission: 'work-orders.menu', ready: true, favorite: true, aliases: ['iş emirleri', 'bakım işleri', 'arıza kayıtları'] },
            {
                key: 'work-order-definitions',
                label: 'Tanımlar',
                icon: '📁',
                screens: WORK_ORDER_DEFINITION_SCREENS.map((screen) => ({ ...screen, ready: true, favorite: true })),
            },
        ],
    },
    {
        key: 'personnel',
        label: 'Personel Yönetimi',
        icon: '👷',
        children: [
            { id: 'personnel', label: 'Personel Listesi', icon: '👥', permission: 'personnel.menu', ready: true, favorite: true, aliases: ['personel listesi', 'çalışanlar', 'personel kartları'] },
        ],
    },
    {
        key: 'satis',
        label: 'Satış & Hakediş',
        icon: '📑',
        children: [
            { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri', icon: '🔄', ready: true, favorite: true, permission: 'progress-billings.menu', aliases: ['hakediş listesi', 'hakediş işlemleri', 'hakedişler'] },
            {
                key: 'satis-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları', ready: true, favorite: true, permission: 'contracts.menu', aliases: ['sözleşme listesi', 'sözleşme tanımları', 'birim fiyat listesi'] },
                ],
            },
        ],
    },
    {
        key: 'sistem',
        label: 'Sistem',
        icon: '⚙',
        children: [
            { id: 'user-admin', label: '👥 Kullanıcı ve Yetki Yönetimi', ready: true, favorite: true, permission: 'users.manage', aliases: ['kullanıcı yetki ekranı', 'kullanıcı yönetimi', 'kullanıcı listesi', 'kullanıcılar', 'rol izinleri', 'rol listesi', 'roller', 'yetki grubu listesi', 'kullanıcı grupları', 'gruplar'] },
            { id: 'favorites', label: 'Sık Kullanılanlar', icon: '⭐', ready: true, public: true, aliases: ['favoriler'] },
            { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı', icon: '📊', ready: true, favorite: true, permission: 'data-import.read', aliases: ['aktarım', 'veri aktarımı', 'excel aktarım', 'toplu veri aktarımı', 'excel içe aktarım'] },
            { id: 'ai-assistant', label: 'Yapay Zeka Asistanı', icon: '✨', ready: true, public: true, aliases: ['yapay zeka asistanı'] },
            { id: 'help', label: 'Kullanım Kılavuzu', icon: '❔', ready: true, public: true, aliases: ['yardım ekranı'] },
            { id: 'audit-logs', label: 'İşlem Geçmişi', icon: '🧾', ready: true, favorite: true, permission: 'audit-logs.read', aliases: ['işlem kayıtları', 'denetim kayıtları', 'son işlemler', 'son kayıt'] },
            {
                key: 'sistem-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'finance-status-definitions', label: 'Finans Durumları', ready: true, favorite: true, permission: 'finance.menu', aliases: ['finans durumları', 'finans durum tanımları', 'durum tanımları'] },
                    { id: 'integration-params', label: 'ERP / API Bağlantı Tanımları', ready: true, favorite: true, permission: 'integrations.menu', aliases: ['dış bağlantı tanımları', 'erp bağlantıları', 'api bağlantıları'] },
                    { id: 'shortcuts', label: '⌨ Kısayol Ayarları', ready: true, favorite: false, permission: 'settings.read', aliases: ['klavye kısayolları'] },
                    { id: 'startup-setting', label: '🚀 Açılış Sayfası Ayarı', ready: true, favorite: false, permission: 'settings.read', aliases: ['başlangıç sayfası'] },
                    { id: 'permission-catalog', label: 'Yetki Kataloğu', ready: true, favorite: true, permission: 'users.manage' },
                    { id: 'account-security', label: '🔐 Hesap Güvenliği', ready: true, favorite: true, permission: 'account-security.read', aliases: ['parola değiştirme', 'authenticator ayarları', 'iki faktörlü doğrulama'] },
                    { id: 'appearance-settings', label: '🎨 Görünüm ve Kişiselleştirme', ready: true, favorite: true, public: true, aliases: ['görünüm ayarları', 'tema ayarları', 'renk şeması', 'arayüz kişiselleştirme'] },
                ],
            },
        ],
    },
].sort((left, right) => {
    const leftIndex = MAIN_MENU_ORDER.indexOf(left.key);
    const rightIndex = MAIN_MENU_ORDER.indexOf(right.key);
    if (leftIndex === -1 && rightIndex === -1) return 0;
    if (leftIndex === -1) return 1;
    if (rightIndex === -1) return -1;
    return leftIndex - rightIndex;
});

const collectScreens = (nodes, result = []) => {
    for (const node of nodes) {
        if (node.directScreenId) {
            result.push({ ...node, id: node.directScreenId });
        } else if (node.id) {
            result.push(node);
        }
        if (node.children) collectScreens(node.children, result);
        if (node.screens) collectScreens(node.screens, result);
    }
    return result;
};

export const getMenuScreens = (menuTree = MENU_TREE) => [
    HOME_SCREEN,
    ...collectScreens(menuTree),
];

export const getScreenById = (screenId, menuTree = MENU_TREE) => (
    getMenuScreens(menuTree).find((screen) => screen.id === screenId) || null
);

export const resolveMenuLayout = (appearance) =>
    appearance?.menuLayout === 'side' ? 'side' : 'top';

export const READY_SCREENS = getMenuScreens()
    .filter((screen) => screen.favorite)
    .map(({ id, label }) => ({ id, label }));
