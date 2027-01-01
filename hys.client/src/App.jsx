import { useEffect, useRef, useState } from 'react';
import WarehousesPage from './pages/WarehousesPage';
import ItemsPage from './pages/ItemsPage';
import ItemMovementsPage from './pages/ItemMovementsPage';
import FavoritesPage from './pages/FavoritesPage';
import DataImportPage from './pages/DataImportPage';
import UserGuidePage from './pages/UserGuidePage';
import ExternalConnectionsPage from './pages/ExternalConnectionsPage';
import FixedAssetsPage from './pages/FixedAssetsPage';
import FixedAssetDefinitionsPage from './pages/FixedAssetDefinitionsPage';
import CurrentsPage from './pages/CurrentsPage';
import CurrentDefinitionsPage from './pages/CurrentDefinitionsPage';
import AssetCustodiesPage from './pages/AssetCustodiesPage';
import SalesContractsPage from './pages/SalesContractsPage';
import ProgressBillingsPage from './pages/ProgressBillingsPage';
import AIAssistantPage from './pages/AIAssistantPage';
import ScreenFrame from './components/ScreenFrame';
import AuthPage from './pages/AuthPage';
import UserAdminPage from './pages/UserAdminPage';
import PermissionCatalogPage from './pages/PermissionCatalogPage';
import AccountSecurityPage from './pages/AccountSecurityPage';
import AppearanceSettingsPage from './pages/AppearanceSettingsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import PageIconSizeContext from './components/PageIconSizeContext';
import { DEFAULT_PAGE_ICON_SIZES } from './data/pageIconSizes';
import WorkOrderDefinitionsPage from './pages/WorkOrderDefinitionsPage';
import MaterialTypesPage from './pages/MaterialTypesPage';
import MaterialScopesPage from './pages/MaterialScopesPage';
import MaterialGroupsPage from './pages/MaterialGroupsPage';
import MaterialSubgroupsPage from './pages/MaterialSubgroupsPage';
import MaterialCatalogPage from './pages/MaterialCatalogPage';
import WorkOrdersPage from './pages/WorkOrdersPage';
import PersonnelPage from './pages/PersonnelPage';
import FinanceMovementsPage from './pages/FinanceMovementsPage';
import FinanceStatusDefinitionsPage from './pages/FinanceStatusDefinitionsPage';
import FinanceDefinitionListsPage from './pages/FinanceDefinitionListsPage';
import FinanceRatesPage from './pages/FinanceRatesPage';
import MaterialRecipesPage from './pages/MaterialRecipesPage';
import { apiFetch, clearAccessToken, getAccessToken, readApiError } from './apiClient';
import { setCurrentPermissions } from './auth/permissionAccess';
import { getScreenById, MENU_TREE, READY_SCREENS, WORK_ORDER_DEFINITION_SCREENS, CURRENT_DEFINITION_SCREENS, FINANCE_DEFINITION_SCREENS, FIXED_ASSET_DEFINITION_SCREENS, MATERIAL_DEFINITION_SCREENS, MATERIAL_REPORT_SCREENS, resolveMenuLayout } from './data/menuRegistry';
import ActionButton from './components/ActionButton';

const SHORTCUTS_URL = 'https://localhost:7027/api/shortcuts';
const STARTUP_URL = 'https://localhost:7027/api/userpreferences/startup-page';
const FAVORITES_URL = 'https://localhost:7027/api/userpreferences/favorites';
const APPEARANCE_URL = 'https://localhost:7027/api/userpreferences/appearance';
const PAGE_ICON_SIZES_URL = 'https://localhost:7027/api/userpreferences/page-icon-sizes';
const NAV_MENU_BACKDROP_Z_INDEX = 2290;
const NAV_MENU_Z_INDEX = 2300;
const DEFAULT_APPEARANCE = { colorScheme: 'blue', theme: 'light', accentColor: '#2563EB', density: 'comfortable', menuLayout: 'top' };

const findMenuScreenPath = (nodes, screenId, ancestors = []) => {
    for (const node of nodes) {
        const path = [...ancestors, node];
        if (node.id === screenId) return path;
        const screen = node.screens?.find((item) => item.id === screenId);
        if (screen) return [...path, screen];
        if (node.children) {
            const childPath = findMenuScreenPath(node.children, screenId, path);
            if (childPath) return childPath;
        }
    }
    return null;
};

const DEFAULT_SHORTCUT_MAP = {
    NEW_RECORD: 'Ctrl+A',
    EDIT_RECORD: 'Ctrl+D',
    SAVE_RECORD: 'Ctrl+S',
    CLOSE_MODAL: 'Escape',
};

const eventToCombo = (e) => {
    const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
    if (ignoredKeys.includes(e.key)) return null;

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();

    parts.push(keyName);
    return parts.join('+');
};

function App() {
    const [authStatus, setAuthStatus] = useState({ state: 'checking', user: null });
    const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
    const [pageIconSizes, setPageIconSizes] = useState(DEFAULT_PAGE_ICON_SIZES);
    const [activePage, setActivePage] = useState(null);
    const [startupPage, setStartupPage] = useState('');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
    const [topMaterialMenuOpen, setTopMaterialMenuOpen] = useState(false);
    const [topMaterialFlyout, setTopMaterialFlyout] = useState(null);
    const [topModuleMenuOpen, setTopModuleMenuOpen] = useState(null);
    const [topModuleSubOpen, setTopModuleSubOpen] = useState(null);
    const [topModuleNestedSubOpen, setTopModuleNestedSubOpen] = useState(null);
    const [topModuleLeft, setTopModuleLeft] = useState(180);
    const menuLayout = resolveMenuLayout(appearance);

    const [expandedGroups, setExpandedGroups] = useState({});
    const [expandedSubGroups, setExpandedSubGroups] = useState({});

    const [shortcuts, setShortcuts] = useState([]);
    const [draftShortcuts, setDraftShortcuts] = useState([]);
    const [isShortcutModalOpen, setIsShortcutModalOpen] = useState(false);
    const [capturingKey, setCapturingKey] = useState(null);
    const [shortcutError, setShortcutError] = useState('');

    const [isStartupModalOpen, setIsStartupModalOpen] = useState(false);
    const [draftStartupPage, setDraftStartupPage] = useState('');

    const [favorites, setFavorites] = useState([]);
    const [favoritesMenuOpen, setFavoritesMenuOpen] = useState(false);
    const [favoritesMenuMessage, setFavoritesMenuMessage] = useState('');
    const favoritesMenuRef = useRef(null);
    const [isCapturingFavoriteKey, setIsCapturingFavoriteKey] = useState(false);
    const [pendingEditTarget, setPendingEditTarget] = useState(null);

    const handleOpenMovement = (mov) => {
        if (!mov) return;
        if (String(mov.documentNo || '').startsWith('TRF-')) {
            setPendingEditTarget({ page: 'stock-movements', documentNo: mov.documentNo });
            setActivePage('stock-movements');
        } else {
            setPendingEditTarget({ page: 'stock-movements', movementId: mov.id });
            setActivePage('stock-movements');
        }
    };
    const retryTimerRef = useRef(null);

    const hasPermission = (code) => authStatus.user?.permissions?.includes(code) === true;
    const canOpenScreen = (screenId) => {
        const screen = getScreenById(screenId);
        if (!screen) return false;
        if (screen.public) return true;
        return Boolean(screen.permission && hasPermission(screen.permission));
    };

    useEffect(() => {
        let cancelled = false;
        const initializeAuth = async () => {
            try {
                const statusResponse = await apiFetch('https://localhost:7027/api/auth/status');
                const status = await statusResponse.json();
                if (!statusResponse.ok) throw new Error('HYS API oturum durumu alınamadı.');
                if (status.requiresInitialSetup) {
                    clearAccessToken();
                    setCurrentPermissions([]);
                    if (!cancelled) setAuthStatus({ state: 'setup', user: null });
                    return;
                }
                if (!getAccessToken()) {
                    setCurrentPermissions([]);
                    if (!cancelled) setAuthStatus({ state: 'login', user: null });
                    return;
                }
                const meResponse = await apiFetch('https://localhost:7027/api/auth/me');
                if (!meResponse.ok) throw new Error('Oturum doğrulanamadı.');
                const user = await meResponse.json();
                setCurrentPermissions(user.permissions);
                setIsAiPanelOpen(Boolean(user.openAiAssistantOnStartup));
                if (!cancelled) setAuthStatus({ state: 'authenticated', user });
            } catch {
                setCurrentPermissions([]);
                if (!cancelled) setAuthStatus({ state: 'error', user: null });
            }
        };
        const onSessionExpired = () => { setCurrentPermissions([]); setAuthStatus({ state: 'login', user: null }); };
        window.addEventListener('hys:session-expired', onSessionExpired);
        initializeAuth();
        return () => { cancelled = true; window.removeEventListener('hys:session-expired', onSessionExpired); };
    }, []);

    const shortcutMap = { ...DEFAULT_SHORTCUT_MAP };
    shortcuts.forEach((s) => {
        shortcutMap[s.actionKey] = s.keyCombo;
    });

    const fetchInitialPreferences = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        try {
            const appearanceResponse = await apiFetch(APPEARANCE_URL);
            if (appearanceResponse.ok) setAppearance({ ...DEFAULT_APPEARANCE, ...(await appearanceResponse.json()) });
        } catch {
            // Keep the default appearance if personal preferences are temporarily unavailable.
        }
        if (!hasPermission('settings.read')) {
            setActivePage('home');
            return;
        }

        try {
            const [scRes, stRes, favRes] = await Promise.all([
                apiFetch(SHORTCUTS_URL),
                apiFetch(STARTUP_URL),
                apiFetch(FAVORITES_URL),
            ]);
            if (!scRes.ok || !stRes.ok || !favRes.ok) throw new Error('Ayarlar alınamadı.');

            const [scData, stData, favData] = await Promise.all([
                scRes.json(),
                stRes.json(),
                favRes.json(),
            ]);

            setShortcuts(scData);
            setStartupPage(stData.startupPage || '');
            setFavorites(favData);
            setActivePage(stData.startupPage && canOpenScreen(stData.startupPage) ? stData.startupPage : 'home');
        } catch {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchInitialPreferences(retryAttempt + 1), 1500);
            } else {
                setActivePage('home');
            }
        }
    };

    const fetchInitialPreferencesRef = useRef(fetchInitialPreferences);
    useEffect(() => {
        fetchInitialPreferencesRef.current = fetchInitialPreferences;
    });

    useEffect(() => {
        if (authStatus.state !== 'authenticated') return undefined;
        fetchInitialPreferencesRef.current();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, [authStatus.state]);

    useEffect(() => {
        if (authStatus.state !== 'authenticated') return undefined;
        let cancelled = false;
        const loadPageIconSizes = async () => {
            try {
                const response = await apiFetch(PAGE_ICON_SIZES_URL);
                if (!response.ok) throw new Error(await readApiError(response, 'Ana liste ikon boyutları alınamadı.'));
                const sizes = await response.json();
                if (!cancelled) {
                    setPageIconSizes({ ...DEFAULT_PAGE_ICON_SIZES, ...sizes });
                }
            } catch {
                if (!cancelled) setPageIconSizes(DEFAULT_PAGE_ICON_SIZES);
            }
        };
        loadPageIconSizes();
        return () => { cancelled = true; };
    }, [authStatus.state]);

    useEffect(() => {
        const applyAppearance = () => {
            const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
            const isDark = appearance.theme === 'dark' || (appearance.theme === 'system' && prefersDark);
            document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
            document.documentElement.dataset.density = appearance.density || 'comfortable';
            document.documentElement.style.setProperty('--hys-accent', appearance.accentColor || DEFAULT_APPEARANCE.accentColor);
        };
        applyAppearance();
        if (appearance.theme !== 'system') return undefined;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        media.addEventListener('change', applyAppearance);
        return () => media.removeEventListener('change', applyAppearance);
    }, [appearance]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (isShortcutModalOpen) {
                const pressedCombo = eventToCombo(e);
                if (!pressedCombo) return;

                if (capturingKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDraftShortcuts((prev) =>
                        prev.map((item) =>
                            item.actionKey === capturingKey ? { ...item, keyCombo: pressedCombo } : item
                        )
                    );
                    setCapturingKey(null);
                    setShortcutError('');
                    return;
                }

                if (e.key === 'Escape') {
                    setIsShortcutModalOpen(false);
                    e.preventDefault();
                    e.stopImmediatePropagation();
                }
                return;
            }

            if (isStartupModalOpen) {
                if (e.key === 'Escape') {
                    setIsStartupModalOpen(false);
                    e.preventDefault();
                    e.stopImmediatePropagation();
                }
                return;
            }

            if (favoritesMenuOpen && e.key === 'Escape') {
                setFavoritesMenuOpen(false);
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }

            if (isMenuOpen && e.key === 'Escape') {
                setIsMenuOpen(false);
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }

            if (topMaterialMenuOpen && e.key === 'Escape') {
                setTopMaterialMenuOpen(false);
                setTopMaterialFlyout(null);
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }

            if (topModuleMenuOpen && e.key === 'Escape') {
                setTopModuleMenuOpen(null);
                setTopModuleSubOpen(null);
                setTopModuleNestedSubOpen(null);
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }

            const pressedCombo = eventToCombo(e)?.toLowerCase();
            const closeCombo = String(shortcutMap.CLOSE_MODAL || 'Escape').toLowerCase();
            if (pressedCombo === closeCombo) {
                const main = document.querySelector('main');
                const isVisible = (element) => element.getClientRects().length > 0;
                const dialog = Array.from(main?.querySelectorAll('[role="dialog"]') || [])
                    .filter(isVisible)
                    .pop();
                if (dialog) {
                    const closeButton = Array.from(dialog.querySelectorAll('button'))
                        .find((button) => button.dataset.popupClose === 'true'
                            || /^(iptal|vazgeç|kapat|×|✕)/i.test(button.textContent.trim())
                            || button.getAttribute('aria-label')?.toLocaleLowerCase('tr-TR').includes('kapat'));
                    if (closeButton) {
                        closeButton.click();
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        return;
                    }
                }

                const closeButtons = Array.from(main?.querySelectorAll('[data-popup-close="true"]') || [])
                    .filter(isVisible);
                if (closeButtons.length > 0) {
                    closeButtons[closeButtons.length - 1].click();
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }

                const backdrops = Array.from(main?.querySelectorAll('[role="presentation"]') || [])
                    .filter(isVisible);
                if (backdrops.length > 0) {
                    backdrops[backdrops.length - 1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }

                const openDetails = Array.from(main?.querySelectorAll('details[open]') || []).pop();
                if (openDetails) {
                    openDetails.open = false;
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }

                if (isAiPanelOpen) {
                    setIsAiPanelOpen(false);
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }
            }

            if (authStatus.state === 'authenticated'
                && pressedCombo === String(shortcutMap.SAVE_RECORD || 'Ctrl+S').toLowerCase()) {
                const main = document.querySelector('main');
                const isVisible = (element) => element.getClientRects().length > 0;
                const editorForms = Array.from(main?.querySelectorAll('form') || [])
                    .filter(isVisible)
                    .filter((form) => form.matches(
                        '.hys-full-page-editor form, [role="dialog"] form, form[role="dialog"]'
                    ) || Boolean(form.querySelector('.hys-editor-actions')));
                const activeForm = e.target?.closest?.('form');
                const form = activeForm && editorForms.includes(activeForm)
                    ? activeForm
                    : editorForms[editorForms.length - 1];
                const submitButton = form?.querySelector('button[type="submit"]:not(:disabled), input[type="submit"]:not(:disabled)');
                if (submitButton) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    submitButton.click();
                    return;
                }
            }

            if (authStatus.state === 'authenticated'
                && pressedCombo === String(shortcutMap.NEW_RECORD || 'Ctrl+A').toLowerCase()) {
                const target = e.target;
                const tag = target?.tagName?.toUpperCase();
                const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
                if (!isTyping && !isMenuOpen && !topMaterialMenuOpen && !topModuleMenuOpen) {
                    const main = document.querySelector('main');
                    const isPopupOpen = main?.querySelector('[role="dialog"], [data-popup-close="true"], [role="presentation"]');
                    if (!isPopupOpen) {
                        const addButton = Array.from(main?.querySelectorAll('[data-new-record="true"]:not(:disabled)') || [])
                            .find((button) => button.getClientRects().length > 0);
                        if (addButton) {
                            e.preventDefault();
                            e.stopImmediatePropagation();
                            addButton.click();
                            return;
                        }
                    }
                }
            }

            if (!isCapturingFavoriteKey) {
                const tag = e.target?.tagName?.toUpperCase();
                const isTypingInInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
                if (!isTypingInInput) {
                    const pressed = eventToCombo(e);
                    if (pressed) {
                        const matchedFav = favorites.find(
                            (f) => f.shortcutKey && f.shortcutKey.trim().toLowerCase() === pressed.toLowerCase()
                        );
                        if (matchedFav) {
                            e.preventDefault();
                            setIsMenuOpen(false);
                            if (matchedFav.screenId === 'ai-assistant') setIsAiPanelOpen(true);
                            else setActivePage(matchedFav.screenId);
                        }
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [authStatus.state, isShortcutModalOpen, capturingKey, isStartupModalOpen, isMenuOpen, favoritesMenuOpen, topMaterialMenuOpen, topModuleMenuOpen, isCapturingFavoriteKey, favorites, isAiPanelOpen, shortcutMap.NEW_RECORD, shortcutMap.SAVE_RECORD, shortcutMap.CLOSE_MODAL]);

    const openShortcutModal = () => {
        setShortcutError('');
        setCapturingKey(null);
        setDraftShortcuts(shortcuts.map((s) => ({ ...s })));
        setIsShortcutModalOpen(true);
    };

    const openStartupModal = () => {
        setDraftStartupPage(startupPage || '');
        setIsStartupModalOpen(true);
    };

    const handleSaveShortcuts = async () => {
        try {
            setShortcutError('');
            const response = await apiFetch(SHORTCUTS_URL, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draftShortcuts),
            });
            if (!response.ok) throw new Error(await readApiError(response, 'Kısayollar kaydedilemedi.'));
            setShortcuts(await response.json());
            setIsShortcutModalOpen(false);
        } catch (err) {
            setShortcutError(err.message);
        }
    };

    const handleResetShortcuts = async () => {
        try {
            setShortcutError('');
            const response = await apiFetch(`${SHORTCUTS_URL}/reset`, { method: 'POST' });
            if (!response.ok) throw new Error('Sıfırlama başarısız.');
            const resetData = await response.json();
            setShortcuts(resetData);
            setDraftShortcuts(resetData.map((s) => ({ ...s })));
        } catch (err) {
            setShortcutError(err.message);
        }
    };

    const handleSaveStartupPage = async () => {
        const response = await apiFetch(STARTUP_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ startupPage: draftStartupPage }),
        });
        if (response.ok) {
            const data = await response.json();
            setStartupPage(data.startupPage || '');
            setIsStartupModalOpen(false);
        }
    };

    const toggleGroup = (key) => setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
    const toggleSubGroup = (key) => setExpandedSubGroups((prev) => ({ ...prev, [key]: !prev[key] }));

    const handleScreenClick = (screen) => {
        setIsMenuOpen(false);
        setFavoritesMenuOpen(false);
        setTopMaterialMenuOpen(false);
        setTopMaterialFlyout(null);
        if (!canOpenScreen(screen.id)) return;
        if (screen.id === 'ai-assistant') {
            setIsAiPanelOpen(true);
            return;
        }
        if (screen.id === 'shortcuts') {
            openShortcutModal();
            return;
        }
        if (screen.id === 'startup-setting') {
            openStartupModal();
            return;
        }
        setActivePage(screen.id);
    };

    const handleQuickAddCurrentToFavorites = async () => {
        const screen = getScreenById(activePage);
        if (!screen || !canOpenScreen(screen.id)) {
            setFavoritesMenuMessage('Bu ekran sık kullanılanlara eklenemiyor.');
            return;
        }
        if (favorites.some((favorite) => favorite.screenId === screen.id)) {
            setFavoritesMenuMessage('Bu ekran zaten sık kullanılanlarda.');
            return;
        }

        try {
            const response = await apiFetch(FAVORITES_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ screenId: screen.id, screenTitle: screen.label, shortcutKey: null }),
            });
            if (!response.ok) throw new Error(await readApiError(response, 'Sık kullanılanlara eklenemedi.'));
            const created = await response.json();
            setFavorites((current) => [...current, created]);
            setFavoritesMenuMessage(`“${screen.label}” sık kullanılanlara eklendi.`);
        } catch (favoriteError) {
            setFavoritesMenuMessage(favoriteError.message);
        }
    };

    useEffect(() => {
        if (!favoritesMenuOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!favoritesMenuRef.current?.contains(event.target)) setFavoritesMenuOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [favoritesMenuOpen]);

    const handleGuideNavigate = (screenId) => {
        setIsMenuOpen(false);
        if (!canOpenScreen(screenId)) return;
        if (screenId === 'ai-assistant') {
            setIsAiPanelOpen(true);
            return;
        }
        if (screenId === 'shortcuts') {
            openShortcutModal();
            return;
        }
        if (screenId === 'startup-setting') {
            openStartupModal();
            return;
        }
        setActivePage(screenId);
    };

    let breadcrumb = [];
    let activeScreenObj = null;

    if (activePage === 'home') {
        breadcrumb = ['Ana Ekran'];
    } else if (activePage === 'help') {
        breadcrumb = ['Yardım', 'Kullanım Kılavuzu'];
    } else if (activePage === 'favorites') {
        breadcrumb = ['Sık Kullanılanlar'];
    } else {
        const screenPath = findMenuScreenPath(MENU_TREE, activePage);
        if (screenPath) {
            breadcrumb = screenPath.map((node) => node.label);
            activeScreenObj = screenPath[screenPath.length - 1];
        }
    }

    const modalBusy = isShortcutModalOpen || isStartupModalOpen;

    const filterVisibleNodes = (nodes) => nodes
        .map((node) => ({
            ...node,
            ...(node.screens ? { screens: node.screens.filter((screen) => canOpenScreen(screen.id)) } : {}),
            ...(node.children ? { children: filterVisibleNodes(node.children) } : {}),
        }))
        .filter((node) => {
            if (node.screens) return node.screens.length > 0;
            if (node.children) return node.children.length > 0;
            return !node.id || canOpenScreen(node.id);
        });
    const visibleMenuTree = filterVisibleNodes(MENU_TREE);
    const visibleReadyScreens = READY_SCREENS.filter((screen) => canOpenScreen(screen.id));

    const handleAuthenticated = (user) => {
        setCurrentPermissions(user.permissions);
        setIsAiPanelOpen(Boolean(user.openAiAssistantOnStartup));
        setAuthStatus({ state: 'authenticated', user });
    };
    const handleLogout = () => {
        clearAccessToken();
        setCurrentPermissions([]);
        setAuthStatus({ state: 'login', user: null });
        setActivePage(null);
        setIsMenuOpen(false);
        setShortcuts([]);
        setFavorites([]);
        setStartupPage('');
    };

    if (authStatus.state === 'checking') return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#64748b', fontFamily: 'system-ui, sans-serif' }}>HYS oturumu kontrol ediliyor…</div>;
    if (authStatus.state === 'setup' || authStatus.state === 'login') return <AuthPage mode={authStatus.state} onAuthenticated={handleAuthenticated} />;
    if (authStatus.state === 'error') return <AuthPage mode="login" onAuthenticated={handleAuthenticated} />;

    return (
        <PageIconSizeContext.Provider value={pageIconSizes}>
        <div className="hys-app-shell" style={{ width: '100%', minHeight: '100vh', backgroundColor: '#f1f5f9', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
            {/* Üst Çubuk */}
            <header
                className="hys-app-header"
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 24px',
                    height: '56px',
                    backgroundColor: '#0f172a',
                    color: '#ffffff',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                    position: 'sticky',
                    top: 0,
                    zIndex: 1500,
                    gap: '12px',
                }}
            >
                <div className="hys-header-left" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div
                        className="hys-brand"
                        onClick={() => setActivePage('home')}
                        title="Ana Sayfaya Dön"
                        style={{ fontSize: '18px', fontWeight: '700', letterSpacing: '0.5px', cursor: 'pointer' }}
                    >
                        HYS <span style={{ fontSize: '12px', fontWeight: '400', color: '#94a3b8' }}>ERP</span>
                    </div>

                    {menuLayout === 'side' && <button
                        type="button"
                        className="hys-menu-toggle"
                        onClick={() => setIsMenuOpen((prev) => !prev)}
                        title="Ana Menüyü Aç / Kapat"
                        aria-label="Ana menüyü aç veya kapat"
                        aria-expanded={isMenuOpen}
                        aria-controls="hys-main-menu"
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            gap: '4px',
                            width: '36px',
                            height: '36px',
                            padding: '8px',
                            backgroundColor: isMenuOpen ? '#2563eb' : '#1e293b',
                            border: '1px solid #334155',
                            borderRadius: '6px',
                            cursor: 'pointer',
                        }}
                    >
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                    </button>}

                    {menuLayout === 'top' && <nav className="hys-module-tabs" aria-label="Ana modüller" style={{ display: 'flex', alignItems: 'stretch', height: '56px', gap: '2px' }}>
                        {visibleMenuTree.map((tab) => {
                            const isActiveModule = tab.key === 'malzeme'
                                ? topMaterialMenuOpen
                                : topModuleMenuOpen === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={(event) => {
                                        setIsMenuOpen(false);
                                        setTopMaterialFlyout(null);
                                        setTopModuleSubOpen(null);
                                        setTopModuleNestedSubOpen(null);
                                        if (tab.key === 'malzeme') {
                                            setTopMaterialMenuOpen((open) => !open);
                                            setTopModuleMenuOpen(null);
                                        } else {
                                            setTopMaterialMenuOpen(false);
                                            setTopModuleLeft(event.currentTarget.getBoundingClientRect().left);
                                            setTopModuleMenuOpen((open) => open === tab.key ? null : tab.key);
                                        }
                                    }}
                                    style={{
                                        height: '56px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '7px',
                                        padding: '0 12px',
                                        border: 0,
                                        borderBottom: isActiveModule ? '3px solid #60a5fa' : '3px solid transparent',
                                        backgroundColor: isActiveModule ? '#1e293b' : 'transparent',
                                        color: isActiveModule ? '#ffffff' : '#dbeafe',
                                        fontSize: '13px',
                                        fontWeight: isActiveModule ? '700' : '600',
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    <span aria-hidden="true">{tab.icon}</span>
                                    <span>{tab.label}</span>
                                    {tab.key === 'malzeme' && <span style={{ fontSize: '9px', marginLeft: '2px' }}>{topMaterialMenuOpen ? '▲' : '▼'}</span>}
                                </button>
                            );
                        })}
                    </nav>}

                </div>

                <div className="hys-header-right" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginLeft: 'auto' }}>
                    <div className="hys-breadcrumb" style={{ fontSize: '13px', color: '#94a3b8', textAlign: 'right' }}>
                        {breadcrumb.slice(0, -1).join(' › ')}
                        {breadcrumb.length > 1 ? ' › ' : ''}
                        <strong style={{ color: '#ffffff' }}>{breadcrumb[breadcrumb.length - 1] || ''}</strong>
                    </div>
                    <button
                        type="button"
                        onClick={() => { setIsMenuOpen(false); setActivePage('help'); }}
                        title="Kullanım Kılavuzu"
                        aria-label="Kullanım Kılavuzu"
                        style={{ display: 'grid', placeItems: 'center', width: '36px', height: '36px', padding: 0, borderRadius: '6px', border: '1px solid #334155', backgroundColor: activePage === 'help' ? '#2563eb' : '#1e293b', color: '#e2e8f0', fontSize: '18px', cursor: 'pointer' }}
                    >
                        ❔
                    </button>
                    <div ref={favoritesMenuRef} style={{ position: 'relative' }}>
                        <button
                            type="button"
                            className="hys-favorites-button"
                            onClick={() => { setFavoritesMenuMessage(''); setFavoritesMenuOpen((open) => !open); }}
                            title="Sık Kullanılanlar"
                            aria-label="Sık Kullanılanlar"
                            aria-haspopup="menu"
                            aria-expanded={favoritesMenuOpen}
                        >
                            ★
                        </button>
                        {favoritesMenuOpen && (
                            <div className="hys-favorites-menu" role="menu" aria-label="Sık Kullanılanlar">
                                <button type="button" role="menuitem" onClick={handleQuickAddCurrentToFavorites}>
                                    Sık Kullanılanlara Ekle
                                </button>
                                <button type="button" role="menuitem" onClick={() => { setFavoritesMenuOpen(false); setActivePage('favorites'); }}>
                                    Sık Kullanılanlar Listesi
                                </button>
                                {favoritesMenuMessage && <div role="status">{favoritesMenuMessage}</div>}
                            </div>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsAiPanelOpen((open) => !open)}
                        title={isAiPanelOpen ? 'Yapay Zeka Asistanını kapat' : 'Yapay Zeka Asistanını aç'}
                        aria-label={isAiPanelOpen ? 'Yapay Zeka Asistanını kapat' : 'Yapay Zeka Asistanını aç'}
                        style={{ display: 'grid', placeItems: 'center', minWidth: '36px', height: '36px', padding: '0 9px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: isAiPanelOpen ? '#2563eb' : '#1e293b', color: '#e2e8f0', fontSize: '16px', cursor: 'pointer' }}
                    >
                        ✨
                    </button>
                    <span className="hys-user-name" style={{ color: '#cbd5e1', fontSize: 12, whiteSpace: 'nowrap' }}>{authStatus.user?.displayName}</span>
                    <button className="hys-logout-button" type="button" onClick={handleLogout} title="Oturumu kapat" style={{ padding: '7px 10px', border: '1px solid #334155', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', cursor: 'pointer' }}>Çıkış</button>
                </div>
            </header>

            {menuLayout === 'top' && topMaterialMenuOpen && (
                <>
                    <div
                        onClick={() => { setTopMaterialMenuOpen(false); setTopMaterialFlyout(null); }}
                        style={{ position: 'fixed', inset: '56px 0 0 0', zIndex: NAV_MENU_BACKDROP_Z_INDEX, backgroundColor: 'transparent' }}
                    />
                    <div
                        role="menu"
                        aria-label="Malzeme Yönetimi"
                        style={{
                            position: 'fixed',
                            top: '56px',
                            left: '180px',
                            zIndex: NAV_MENU_Z_INDEX,
                            width: '220px',
                            padding: '6px',
                            backgroundColor: '#fff',
                            border: '1px solid #94a3b8',
                            borderTop: 'none',
                            boxShadow: '0 10px 24px rgba(15, 23, 42, 0.22)',
                            borderRadius: '0 0 8px 8px',
                        }}
                    >
                        {[
                            { id: 'items', label: 'Malzeme Listesi', icon: '📋' },
                            { id: 'stock-movements', label: 'Malzeme Hareket Listesi', icon: '📑' },
                        ].filter((screen) => canOpenScreen(screen.id)).map((screen) => (
                            <button
                                key={screen.id}
                                type="button"
                                onClick={() => handleScreenClick(screen)}
                                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '9px', padding: '9px 10px', border: 0, background: 'transparent', color: '#1e293b', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '13px' }}
                            >
                                <span aria-hidden="true">{screen.icon}</span>
                                <span>{screen.label}</span>
                            </button>
                        ))}
                        {[
                            { key: 'definitions', label: 'Tanımlar', icon: '📁', screens: MATERIAL_DEFINITION_SCREENS },
                            { key: 'reports', label: 'Raporlar', icon: '📊', screens: MATERIAL_REPORT_SCREENS },
                        ].filter((section) => section.screens.some((screen) => canOpenScreen(screen.id))).map((section) => (
                            <button
                                key={section.key}
                                type="button"
                                onMouseEnter={() => setTopMaterialFlyout(section.key)}
                                onClick={() => setTopMaterialFlyout((current) => current === section.key ? null : section.key)}
                                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 10px', border: 0, background: topMaterialFlyout === section.key ? '#fde68a' : '#f8fafc', color: '#1e293b', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '13px', fontWeight: '700', marginTop: '2px' }}
                            >
                                <span><span aria-hidden="true">{section.icon}</span> {section.label}</span>
                                <span style={{ fontSize: '10px' }}>▶</span>
                            </button>
                        ))}
                        {topMaterialFlyout && (
                            <div
                                role="menu"
                                style={{
                                    position: 'fixed',
                                    top: '56px',
                                    left: '400px',
                                    width: '260px',
                                    padding: '8px',
                                    backgroundColor: '#fff',
                                    border: '1px solid #94a3b8',
                                    boxShadow: '0 10px 24px rgba(15, 23, 42, 0.22)',
                                    borderRadius: '0 8px 8px 8px',
                                }}
                            >
                                {[
                                    ...topMaterialFlyout === 'definitions'
                                        ? MATERIAL_DEFINITION_SCREENS
                                        : MATERIAL_REPORT_SCREENS,
                                ].filter((screen) => canOpenScreen(screen.id)).map((screen) => (
                                    <button
                                        key={screen.id}
                                        type="button"
                                        onClick={() => handleScreenClick(screen)}
                                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '8px 10px', border: 0, background: 'transparent', color: screen.ready ? '#1e293b' : '#64748b', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '12px' }}
                                    >
                                        <span>{screen.label}</span>
                                        {!screen.ready && <span style={{ fontSize: '9px', background: '#e2e8f0', padding: '2px 5px', borderRadius: '4px' }}>{screen.phase}</span>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            {menuLayout === 'top' && topModuleMenuOpen && (
                <>
                    <div
                        onClick={() => { setTopModuleMenuOpen(null); setTopModuleSubOpen(null); setTopModuleNestedSubOpen(null); }}
                        style={{ position: 'fixed', inset: '56px 0 0 0', zIndex: NAV_MENU_BACKDROP_Z_INDEX, backgroundColor: 'transparent' }}
                    />
                    <div
                        role="menu"
                        aria-label={visibleMenuTree.find((tab) => tab.key === topModuleMenuOpen)?.label || 'Modül menüsü'}
                        style={{
                            position: 'fixed',
                            top: '56px',
                            left: `${Math.max(8, topModuleLeft)}px`,
                            zIndex: NAV_MENU_Z_INDEX,
                            width: '280px',
                            maxHeight: 'calc(100vh - 76px)',
                            overflowY: 'auto',
                            padding: '6px',
                            backgroundColor: '#fff',
                            border: '1px solid #94a3b8',
                            borderTop: 'none',
                            boxShadow: '0 10px 24px rgba(15, 23, 42, 0.22)',
                            borderRadius: '0 0 8px 8px',
                        }}
                    >
                        {visibleMenuTree.find((tab) => tab.key === topModuleMenuOpen)?.children?.map((child) => {
                            if (child.children) {
                                const isSubOpen = topModuleSubOpen === child.key;
                                return (
                                    <div key={child.key}>
                                        <button
                                            type="button"
                                            aria-expanded={isSubOpen}
                                            onClick={() => {
                                                setTopModuleNestedSubOpen(null);
                                                setTopModuleSubOpen((open) => open === child.key ? null : child.key);
                                            }}
                                            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 10px', border: 0, background: isSubOpen ? '#fde68a' : '#f8fafc', color: '#1e293b', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '13px', fontWeight: '700', marginTop: '2px' }}
                                        >
                                            <span>{child.icon} {child.label}</span>
                                            <span style={{ fontSize: '10px' }}>{isSubOpen ? '▼' : '▶'}</span>
                                        </button>
                                        {isSubOpen && child.children.map((nested) => (
                                            <div key={nested.key} style={{ padding: '4px 4px 4px 12px', borderLeft: '2px solid #e2e8f0', margin: '4px 0 4px 8px' }}>
                                                <button
                                                    type="button"
                                                    aria-expanded={topModuleNestedSubOpen === nested.key}
                                                    onClick={() => setTopModuleNestedSubOpen((open) => open === nested.key ? null : nested.key)}
                                                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', border: 0, background: topModuleNestedSubOpen === nested.key ? '#eff6ff' : 'transparent', color: '#334155', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '12px', fontWeight: '700' }}
                                                >
                                                    <span>{nested.icon} {nested.label}</span>
                                                    <span style={{ fontSize: '10px' }}>{topModuleNestedSubOpen === nested.key ? '▼' : '▶'}</span>
                                                </button>
                                                {topModuleNestedSubOpen === nested.key && nested.screens?.map((screen) => (
                                                    <button
                                                        key={screen.id}
                                                        type="button"
                                                        onClick={() => handleScreenClick(screen)}
                                                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '8px 10px', border: 0, background: activePage === screen.id ? '#2563eb' : 'transparent', color: activePage === screen.id ? '#fff' : screen.ready ? '#1e293b' : '#64748b', borderRadius: '5px', cursor: 'pointer', textAlign: 'left', fontSize: '12px' }}
                                                    >
                                                        <span>{screen.label}</span>
                                                        {!screen.ready && <span style={{ fontSize: '9px', background: '#e2e8f0', padding: '2px 5px', borderRadius: '4px' }}>{screen.phase}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                );
                            }
                            if (child.screens) {
                                const isSubOpen = topModuleSubOpen === child.key;
                                return (
                                    <div key={child.key}>
                                        <button
                                            type="button"
                                            onClick={() => setTopModuleSubOpen((open) => open === child.key ? null : child.key)}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '9px 10px',
                                                border: 0,
                                                background: isSubOpen ? '#fde68a' : '#f8fafc',
                                                color: '#1e293b',
                                                borderRadius: '5px',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                                fontSize: '13px',
                                                fontWeight: '700',
                                                marginTop: '2px',
                                            }}
                                        >
                                            <span>{child.icon} {child.label}</span>
                                            <span style={{ fontSize: '10px' }}>{isSubOpen ? '▼' : '▶'}</span>
                                        </button>
                                        {isSubOpen && (
                                            <div style={{ padding: '4px 4px 4px 12px', borderLeft: '2px solid #e2e8f0', marginLeft: '8px' }}>
                                                {child.screens.map((screen) => (
                                                    <button
                                                        key={screen.id}
                                                        type="button"
                                                        onClick={() => handleScreenClick(screen)}
                                                        style={{
                                                            width: '100%',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                            gap: '8px',
                                                            padding: '8px 10px',
                                                            border: 0,
                                                            background: activePage === screen.id ? '#2563eb' : 'transparent',
                                                            color: activePage === screen.id ? '#fff' : screen.ready ? '#1e293b' : '#64748b',
                                                            borderRadius: '5px',
                                                            cursor: 'pointer',
                                                            textAlign: 'left',
                                                            fontSize: '12px',
                                                        }}
                                                    >
                                                        <span>{screen.label}</span>
                                                        {!screen.ready && <span style={{ fontSize: '9px', background: '#e2e8f0', padding: '2px 5px', borderRadius: '4px' }}>{screen.phase}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            return (
                                <button
                                    key={child.id}
                                    type="button"
                                    onClick={() => handleScreenClick(child)}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                        padding: '9px 10px',
                                        border: 0,
                                        background: activePage === child.id ? '#2563eb' : 'transparent',
                                        color: activePage === child.id ? '#fff' : child.ready ? '#1e293b' : '#64748b',
                                        borderRadius: '5px',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        fontSize: '13px',
                                        fontWeight: '600',
                                    }}
                                >
                                    <span>{child.icon} {child.label}</span>
                                    {!child.ready && <span style={{ fontSize: '9px', background: '#e2e8f0', padding: '2px 5px', borderRadius: '4px' }}>{child.phase}</span>}
                                </button>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Sol Yan Açılır Ağaç Menü */}
            {menuLayout === 'side' && isMenuOpen && (
                <>
                    <div
                        onClick={() => setIsMenuOpen(false)}
                        style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.35)', zIndex: NAV_MENU_BACKDROP_Z_INDEX }}
                    />

                    <aside
                        id="hys-main-menu"
                        className="hys-main-menu"
                        style={{
                            position: 'fixed',
                            top: '56px',
                            left: 0,
                            bottom: 0,
                            width: '310px',
                            backgroundColor: '#0f172a',
                            color: '#f8fafc',
                            borderTop: '1px solid #1e293b',
                            boxShadow: '4px 0 24px rgba(0,0,0,0.3)',
                            overflowY: 'auto',
                            padding: '12px',
                            zIndex: NAV_MENU_Z_INDEX,
                            textAlign: 'left',
                        }}
                    >
                        <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#64748b', padding: '4px 10px 10px' }}>
                            Ana Menü
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {visibleMenuTree.map((group) => {
                                if (group.directScreenId) {
                                    const isActive = activePage === group.directScreenId;
                                    return (
                                        <button
                                            key={group.key}
                                            type="button"
                                            onClick={() => handleScreenClick({ id: group.directScreenId })}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                padding: '10px 12px',
                                                backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                color: '#fde68a',
                                                border: 'none',
                                                borderRadius: '8px',
                                                fontWeight: '600',
                                                fontSize: '14px',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            {group.icon} {group.label}
                                        </button>
                                    );
                                }

                                const isGroupOpen = !!expandedGroups[group.key];
                                return (
                                    <div key={group.key}>
                                        <button
                                            type="button"
                                            onClick={() => toggleGroup(group.key)}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '10px 12px',
                                                backgroundColor: isGroupOpen ? '#1e293b' : 'transparent',
                                                color: '#f8fafc',
                                                border: 'none',
                                                borderRadius: '8px',
                                                fontWeight: '600',
                                                fontSize: '14px',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            <span>{group.icon} {group.label}</span>
                                            <span style={{ fontSize: '11px', color: '#94a3b8' }}>{isGroupOpen ? '▼' : '▶'}</span>
                                        </button>

                                        {isGroupOpen && (
                                            <div style={{ paddingLeft: '14px', marginTop: '4px', marginBottom: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                {group.children.map((child) => {
                                                    if (child.children) {
                                                        const isSubOpen = !!expandedSubGroups[child.key];
                                                        return (
                                                            <div key={child.key}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleSubGroup(child.key)}
                                                                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', backgroundColor: 'transparent', color: '#cbd5e1', border: 'none', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer', textAlign: 'left' }}
                                                                >
                                                                    <span>{child.icon} {child.label}</span>
                                                                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isSubOpen ? '▼' : '▶'}</span>
                                                                </button>
                                                                {isSubOpen && child.children.map((nested) => {
                                                                    const isNestedOpen = !!expandedSubGroups[nested.key];
                                                                    return (
                                                                        <div key={nested.key} style={{ paddingLeft: '14px', marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '2px', borderLeft: '1px solid #334155', marginLeft: '12px' }}>
                                                                            <button
                                                                                type="button"
                                                                                aria-expanded={isNestedOpen}
                                                                                onClick={() => toggleSubGroup(nested.key)}
                                                                                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', backgroundColor: 'transparent', color: '#94a3b8', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', textAlign: 'left' }}
                                                                            >
                                                                                <span>{nested.icon} {nested.label}</span>
                                                                                <span style={{ fontSize: '10px', color: '#64748b' }}>{isNestedOpen ? '▼' : '▶'}</span>
                                                                            </button>
                                                                            {isNestedOpen && nested.screens?.map((screen) => {
                                                                                const isActive = activePage === screen.id;
                                                                                return (
                                                                                    <button
                                                                                        key={screen.id}
                                                                                        type="button"
                                                                                        onClick={() => handleScreenClick(screen)}
                                                                                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', backgroundColor: isActive ? '#2563eb' : 'transparent', color: isActive ? '#fff' : screen.ready ? '#e2e8f0' : '#64748b', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: isActive ? '600' : '400', cursor: 'pointer', textAlign: 'left' }}
                                                                                    >
                                                                                        <span>{screen.label}</span>
                                                                                        {!screen.ready && <span style={{ fontSize: '10px', backgroundColor: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>{screen.phase}</span>}
                                                                                    </button>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        );
                                                    }
                                                    if (child.screens) {
                                                        const isSubOpen = !!expandedSubGroups[child.key];
                                                        return (
                                                            <div key={child.key}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleSubGroup(child.key)}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'space-between',
                                                                        padding: '8px 10px',
                                                                        backgroundColor: 'transparent',
                                                                        color: '#cbd5e1',
                                                                        border: 'none',
                                                                        borderRadius: '6px',
                                                                        fontWeight: '600',
                                                                        fontSize: '13px',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                >
                                                                    <span>{child.icon} {child.label}</span>
                                                                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isSubOpen ? '▼' : '▶'}</span>
                                                                </button>

                                                                {isSubOpen && (
                                                                    <div style={{ paddingLeft: '14px', marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '2px', borderLeft: '1px solid #334155', marginLeft: '12px' }}>
                                                                        {child.screens.map((screen) => {
                                                                            const isActive = activePage === screen.id;
                                                                            return (
                                                                                <button
                                                                                    key={screen.id}
                                                                                    type="button"
                                                                                    onClick={() => handleScreenClick(screen)}
                                                                                    style={{
                                                                                        width: '100%',
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        justifyContent: 'space-between',
                                                                                        padding: '8px 10px',
                                                                                        backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                                                        color: isActive ? '#ffffff' : screen.ready ? '#e2e8f0' : '#64748b',
                                                                                        border: 'none',
                                                                                        borderRadius: '6px',
                                                                                        fontSize: '13px',
                                                                                        fontWeight: isActive ? '600' : '400',
                                                                                        cursor: 'pointer',
                                                                                        textAlign: 'left',
                                                                                    }}
                                                                                >
                                                                                    <span>{screen.label}</span>
                                                                                    {!screen.ready && (
                                                                                        <span style={{ fontSize: '10px', backgroundColor: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>
                                                                                            {screen.phase}
                                                                                        </span>
                                                                                    )}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    }

                                                    const isActive = activePage === child.id;
                                                    return (
                                                        <button
                                                            key={child.id}
                                                            type="button"
                                                            onClick={() => handleScreenClick(child)}
                                                            style={{
                                                                width: '100%',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                padding: '8px 10px',
                                                                backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                                color: isActive ? '#ffffff' : child.ready ? '#e2e8f0' : '#64748b',
                                                                border: 'none',
                                                                borderRadius: '6px',
                                                                fontSize: '13px',
                                                                fontWeight: isActive ? '600' : '500',
                                                                cursor: 'pointer',
                                                                textAlign: 'left',
                                                            }}
                                                        >
                                                            <span>{child.icon} {child.label}</span>
                                                            {!child.ready && (
                                                                <span style={{ fontSize: '10px', backgroundColor: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>
                                                                    {child.phase}
                                                                </span>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </aside>
                </>
            )}

            {/* Aktif Sayfa İçeriği */}
            <main className={isAiPanelOpen ? 'hys-page-shell' : undefined}>
                {activePage === null && (
                    <div style={{ padding: '64px 32px', textAlign: 'center', color: '#64748b' }}>
                        HYS ERP yükleniyor...
                    </div>
                )}

                {activePage === 'home' && (
                    <ScreenFrame>
                        <div style={{ minHeight: 'calc(100vh - 58px)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: '32px', backgroundColor: '#ffffff', color: '#334155' }}>
                            <h1 style={{ margin: '0 0 10px', fontSize: '26px', color: '#0f172a' }}>HYS ERP'ye Hoş Geldiniz</h1>
                            <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: '15px' }}>
                                Sol üstteki <strong>☰</strong> menüsünden açmak istediğiniz ekranı seçebilirsiniz.
                            </p>

                            {favorites.filter((favorite) => canOpenScreen(favorite.screenId)).length > 0 && (
                                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '20px' }}>
                                    {favorites.filter((favorite) => canOpenScreen(favorite.screenId)).map((fav) => (
                                    <button
                                        key={fav.id}
                                        type="button"
                                        onClick={() => fav.screenId === 'ai-assistant' ? setIsAiPanelOpen(true) : setActivePage(fav.screenId)}
                                        style={{ padding: '10px 16px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', color: '#1e293b', fontSize: '14px' }}
                                    >
                                        ⭐ {fav.screenTitle}
                                        {fav.shortcutKey && (
                                            <span style={{ marginLeft: '8px', fontSize: '11px', backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px' }}>
                                                {fav.shortcutKey}
                                            </span>
                                        )}
                                    </button>
                                ))}
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '10px' }}>
                                <button
                                    type="button"
                                    onClick={() => setIsMenuOpen(true)}
                                    style={{ padding: '10px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
                                >
                                    ☰ Menüyü Aç
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActivePage('favorites')}
                                    style={{ padding: '10px 18px', backgroundColor: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
                                >
                                    ⭐ Sık Kullanılanları Yönet
                                </button>
                            </div>
                        </div>
                    </ScreenFrame>
                )}

                {activePage === 'favorites' && (
                    <ScreenFrame>
                        <FavoritesPage
                            favorites={favorites.filter((favorite) => canOpenScreen(favorite.screenId))}
                            availableScreens={visibleReadyScreens}
                            onFavoritesChange={setFavorites}
                            onNavigate={handleGuideNavigate}
                            onCapturingChange={setIsCapturingFavoriteKey}
                        />
                    </ScreenFrame>
                )}

                {activePage === 'help' && <ScreenFrame><UserGuidePage onNavigate={handleGuideNavigate} /></ScreenFrame>}

                {activePage === 'warehouses' && (
                    <ScreenFrame><WarehousesPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'material-types' && (
                    <ScreenFrame><MaterialTypesPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'material-scopes' && (
                    <ScreenFrame><MaterialScopesPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'material-groups' && (
                    <ScreenFrame><MaterialGroupsPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'material-subgroups' && (
                    <ScreenFrame><MaterialSubgroupsPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'items' && (
                    <ScreenFrame>
                        <ItemsPage
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                            onOpenMovement={handleOpenMovement}
                        />
                    </ScreenFrame>
                )}
                {activePage === 'stock-movements' && (
                    <ScreenFrame>
                        <ItemMovementsPage
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                            initialEditMovementId={pendingEditTarget?.page === 'stock-movements' ? pendingEditTarget.movementId : null}
                            initialEditDocumentNo={pendingEditTarget?.page === 'stock-movements' ? pendingEditTarget.documentNo : null}
                            onClearPendingEdit={() => setPendingEditTarget(null)}
                        />
                    </ScreenFrame>
                )}
                {activePage === 'excel-import' && <ScreenFrame><DataImportPage
                    shortcutMap={shortcutMap}
                    isShortcutModalOpen={modalBusy} /></ScreenFrame>}
                {activePage === 'integration-params' && <ScreenFrame><ExternalConnectionsPage /></ScreenFrame>}
                {activePage === 'asset-cards' && <ScreenFrame><FixedAssetsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {activePage === 'fixed-asset-definitions' && <ScreenFrame><FixedAssetDefinitionsPage /></ScreenFrame>}
                {FIXED_ASSET_DEFINITION_SCREENS.map((screen) => activePage === screen.id && (
                    <ScreenFrame key={screen.id}>
                        <FixedAssetDefinitionsPage kind={screen.kind} />
                    </ScreenFrame>
                ))}
                {activePage === 'currents' && <ScreenFrame><CurrentsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {activePage === 'current-definitions' && <ScreenFrame><CurrentDefinitionsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {CURRENT_DEFINITION_SCREENS.map((screen) => activePage === screen.id && (
                    <ScreenFrame key={screen.id}>
                        <CurrentDefinitionsPage kind={screen.kind} shortcutMap={shortcutMap} />
                    </ScreenFrame>
                ))}
                {activePage === 'custody' && <ScreenFrame><AssetCustodiesPage /></ScreenFrame>}
                {activePage === 'contracts' && <ScreenFrame><SalesContractsPage /></ScreenFrame>}
                {activePage === 'progress-billing' && <ScreenFrame><ProgressBillingsPage /></ScreenFrame>}
                {activePage === 'work-orders' && <ScreenFrame><WorkOrdersPage /></ScreenFrame>}
                {activePage === 'personnel' && <ScreenFrame><PersonnelPage /></ScreenFrame>}
                {activePage === 'finance-movements' && <ScreenFrame><FinanceMovementsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {activePage === 'finance-status-definitions' && <ScreenFrame><FinanceStatusDefinitionsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {FINANCE_DEFINITION_SCREENS.map((screen) => activePage === screen.id && (
                    <ScreenFrame key={screen.id}>
                        {screen.kind === 'rate'
                            ? <FinanceRatesPage />
                            : <FinanceDefinitionListsPage kind={screen.kind} />}
                    </ScreenFrame>
                ))}
                {activePage === 'material-recipes' && <ScreenFrame><MaterialRecipesPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {['material-special-codes', 'material-categories', 'material-vat-definitions', 'material-units', 'currency-units', 'material-unit-prices'].map((screenId) => activePage === screenId && (
                    <ScreenFrame key={screenId}><MaterialCatalogPage screenId={screenId} /></ScreenFrame>
                ))}
                {WORK_ORDER_DEFINITION_SCREENS.map((screen) => activePage === screen.id && (
                    <ScreenFrame key={screen.id}>
                        <WorkOrderDefinitionsPage
                            definitionScreenId={screen.id}
                            kind={screen.kind}
                            title={screen.label}
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                        />
                    </ScreenFrame>
                ))}
                {activePage === 'user-admin' && <ScreenFrame><UserAdminPage /></ScreenFrame>}
                {activePage === 'permission-catalog' && <ScreenFrame><PermissionCatalogPage /></ScreenFrame>}
                {activePage === 'account-security' && hasPermission('account-security.read') && <ScreenFrame><AccountSecurityPage /></ScreenFrame>}
                {activePage === 'appearance-settings' && <ScreenFrame><AppearanceSettingsPage
                    value={appearance}
                    onChange={setAppearance}
                    pageIconSizes={pageIconSizes}
                    onPageIconSizesChange={setPageIconSizes}
                    canManagePageIconSizes={hasPermission('settings.update')}
                /></ScreenFrame>}
                {activePage === 'audit-logs' && <ScreenFrame><AuditLogsPage /></ScreenFrame>}
                {activePage &&
                !['home', 'help', 'favorites', 'warehouses', 'material-types', 'material-categories', 'material-scopes', 'material-groups', 'material-subgroups', 'material-recipes', 'items', 'stock-movements', 'excel-import', 'integration-params', 'asset-cards', 'fixed-asset-definitions', ...FIXED_ASSET_DEFINITION_SCREENS.map((screen) => screen.id), 'currents', 'current-definitions', ...CURRENT_DEFINITION_SCREENS.map((screen) => screen.id), 'custody', 'contracts', 'progress-billing', 'work-orders', 'personnel', 'finance-movements', 'finance-status-definitions', ...FINANCE_DEFINITION_SCREENS.map((screen) => screen.id), 'ai-assistant', 'user-admin', 'permission-catalog', 'account-security', 'appearance-settings', 'audit-logs'].includes(activePage) &&
                !WORK_ORDER_DEFINITION_SCREENS.some((screen) => screen.id === activePage) && (
                        <div style={{ padding: '64px 32px', textAlign: 'center', color: '#475569' }}>
                            <h2 style={{ marginBottom: '8px' }}>{activeScreenObj?.label}</h2>
                            <p>Bu ekran yol haritamızda planlandı ({activeScreenObj?.phase}) ve sırası gelince buraya eklenecek.</p>
                        </div>
                    )}
            </main>

            <AIAssistantPage
                isOpen={isAiPanelOpen}
                onClose={() => setIsAiPanelOpen(false)}
                screenId={activePage || 'home'}
                screenTitle={breadcrumb[breadcrumb.length - 1] || 'Ana Ekran'}
                permissions={authStatus.user?.permissions || []}
                onNavigate={handleGuideNavigate}
            />

            {/* Ortak Kısayol Ayarları Popup'ı */}
            {isShortcutModalOpen && (
                <div className="hys-app-modal" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2500 }}>
                    <div className="hys-app-modal-card" style={{ width: 'min(520px, 94vw)', maxHeight: '90vh', overflowY: 'auto', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '6px', fontSize: '18px' }}>⌨ Kısayol Ayarları</h2>
                        <p style={{ marginTop: 0, marginBottom: '16px', fontSize: '13px', color: '#64748b' }}>
                            Değiştirmek istediğin kutuya tıkla ve klavyeden yeni kısayol tuşuna bas (Örn: F2, Alt+N, Ctrl+E).
                        </p>

                        {shortcutError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px' }}>
                                {shortcutError}
                            </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {draftShortcuts.map((item) => {
                                const isCapturing = capturingKey === item.actionKey;
                                return (
                                    <div className="hys-shortcut-row" key={item.actionKey} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', gap: '12px' }}>
                                        <div>
                                            <div style={{ fontWeight: '600', fontSize: '14px' }}>{item.actionName}</div>
                                            <div style={{ fontSize: '11px', color: '#64748b' }}>Varsayılan: {item.DefaultCombo || item.defaultCombo}</div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setCapturingKey(item.actionKey)}
                                            style={{ minWidth: '170px', padding: '8px 12px', borderRadius: '6px', border: isCapturing ? '2px solid #2563eb' : '1px solid #cbd5e1', backgroundColor: isCapturing ? '#eff6ff' : '#ffffff', color: isCapturing ? '#1d4ed8' : '#1e293b', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
                                        >
                                            {isCapturing ? 'Tuşa basın...' : item.keyCombo}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '14px', gap: '10px' }}>
                            <button type="button" onClick={handleResetShortcuts} style={{ padding: '8px 14px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>
                                ↺ Varsayılanlara Sıfırla
                            </button>

                            <div style={{ display: 'flex', gap: '8px' }}>
                                <ActionButton action="cancel" variant="secondary" onClick={() => { setCapturingKey(null); setIsShortcutModalOpen(false); }}>
                                    İptal
                                </ActionButton>
                                <button type="button" onClick={handleSaveShortcuts} style={{ padding: '9px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    Ayarları Kaydet
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Açılış Sayfası Tanımlama Popup'ı */}
            {isStartupModalOpen && (
                <div className="hys-app-modal" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2500 }}>
                    <div className="hys-app-modal-card" style={{ width: 'min(440px, 92vw)', maxHeight: '90vh', overflowY: 'auto', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '8px', fontSize: '18px' }}>🚀 Açılış Sayfası Ayarı</h2>
                        <p style={{ marginTop: 0, marginBottom: '16px', fontSize: '13px', color: '#64748b' }}>
                            Program ilk açıldığında hangi ekranın doğrudan karşılama yapacağını seçebilirsin.
                        </p>

                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                            Varsayılan Açılış Ekranı
                        </label>
                        <select
                            value={draftStartupPage}
                            onChange={(e) => setDraftStartupPage(e.target.value)}
                            style={{ width: '100%', padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#1e293b', marginBottom: '20px' }}
                        >
                            <option value="">Boş Sayfa (Menüden Seç)</option>
                            <option value="favorites">⭐ Sık Kullanılanlar</option>
                            {READY_SCREENS.map((s) => (
                                <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                        </select>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <ActionButton action="cancel" variant="secondary" onClick={() => setIsStartupModalOpen(false)}>
                                İptal (ESC)
                            </ActionButton>
                            <button type="button" onClick={handleSaveStartupPage} style={{ padding: '9px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                Kaydet
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
        </PageIconSizeContext.Provider>
    );
}

export default App;
