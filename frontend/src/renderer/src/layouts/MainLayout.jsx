/**
 * Main Layout
 * 
 * Layout for authenticated pages with sidebar and header
 */

import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import Logo from '../components/common/Logo';
import { useI18n } from '../context/I18nContext';
import {
    LayoutDashboard, ScanBarcode, ReceiptText, Package, Warehouse, ChartColumn, UserCog, Settings,
    Menu, X, Sun, Moon, UserRound, ChevronDown, LogOut, Users, Undo2, Wallet, Tags, Truck,
    ClipboardList, HandCoins, Languages
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

// Icons
// One icon set (lucide-react), sized for the sidebar/header.
const icon = (Component) => {
    const Sized = (props) => <Component className="w-5 h-5" strokeWidth={2} aria-hidden="true" {...props} />;
    Sized.displayName = `Icon(${Component.displayName || Component.name || 'lucide'})`;
    return Sized;
};

const Icons = {
    Dashboard: icon(LayoutDashboard),
    POS: icon(ScanBarcode),
    Sales: icon(ReceiptText),
    Products: icon(Package),
    Inventory: icon(Warehouse),
    Reports: icon(ChartColumn),
    Users: icon(UserCog),
    Settings: icon(Settings),
    Menu: icon(Menu),
    Close: icon(X),
    Sun: icon(Sun),
    Moon: icon(Moon),
    User: icon(UserRound),
    ChevronDown: icon(ChevronDown),
    Logout: icon(LogOut)
};

const NavIcons = {
    Customers: icon(Users),
    Returns: icon(Undo2),
    Cash: icon(Wallet),
    Categories: icon(Tags),
    Suppliers: icon(Truck),
    PurchaseOrders: icon(ClipboardList),
    Expenses: icon(HandCoins)
};

const LANGUAGE_NAMES = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' };

const MainLayout = () => {
    const { user, logout, isAdmin, hasPermission } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const { t, locale, setLocale, locales } = useI18n();
    const { success } = useToast();
    const navigate = useNavigate();

    // Open by default on desktop; collapsed on tablets and phones so it never covers the POS.
    const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches);
    const [userMenuOpen, setUserMenuOpen] = useState(false);

    // Navigation, grouped by task. `permission` hides links the role can't use
    // (the backend enforces the same permissions).
    const navSections = [
        {
            title: null,
            items: [
                { path: '/dashboard', tKey: 'nav.dashboard', label: 'Dashboard', icon: Icons.Dashboard },
                { path: '/pos', tKey: 'nav.pos', label: 'POS', icon: Icons.POS }
            ]
        },
        {
            title: 'Sales',
            tKey: 'nav.section.sales',
            items: [
                { path: '/sales', tKey: 'nav.sales', label: 'Sales', icon: Icons.Sales, permission: 'view_sales' },
                { path: '/returns', tKey: 'nav.returns', label: 'Returns', icon: NavIcons.Returns, permission: 'view_returns', altPermission: 'create_returns' },
                { path: '/customers', tKey: 'nav.customers', label: 'Customers', icon: NavIcons.Customers, permission: 'view_customers' },
                { path: '/cash-register', tKey: 'nav.cashRegister', label: 'Cash Register', icon: NavIcons.Cash, permission: 'view_cash_register', altPermission: 'open_cash_register' }
            ]
        },
        {
            title: 'Stock',
            tKey: 'nav.section.stock',
            items: [
                { path: '/products', tKey: 'nav.products', label: 'Products', icon: Icons.Products },
                { path: '/categories', tKey: 'nav.categories', label: 'Categories', icon: NavIcons.Categories, permission: 'view_categories' },
                { path: '/inventory', tKey: 'nav.inventory', label: 'Inventory', icon: Icons.Inventory, permission: 'view_inventory' },
                { path: '/suppliers', tKey: 'nav.suppliers', label: 'Suppliers', icon: NavIcons.Suppliers, permission: 'view_suppliers' },
                { path: '/purchase-orders', tKey: 'nav.purchaseOrders', label: 'Purchase Orders', icon: NavIcons.PurchaseOrders, permission: 'view_purchase_orders' }
            ]
        },
        {
            title: 'Finance',
            tKey: 'nav.section.finance',
            items: [
                { path: '/expenses', tKey: 'nav.expenses', label: 'Expenses', icon: NavIcons.Expenses, permission: 'view_expenses' },
                { path: '/reports', tKey: 'nav.reports', label: 'Reports', icon: Icons.Reports, permission: 'view_reports' }
            ]
        },
        {
            title: 'Administration',
            tKey: 'nav.section.admin',
            adminOnly: true,
            items: [
                { path: '/users', tKey: 'nav.users', label: 'Users', icon: Icons.Users }
            ]
        }
    ];

    const canSee = (item) => !item.permission ||
        hasPermission(item.permission) || (item.altPermission && hasPermission(item.altPermission));

    const visibleSections = navSections
        .filter((section) => !section.adminOnly || isAdmin)
        .map((section) => ({ ...section, items: section.items.filter(canSee) }))
        .filter((section) => section.items.length > 0);

    // Handle logout
    const handleLogout = async () => {
        await logout();
        success('Logged out successfully');
        navigate('/login');
    };

    // Get role badge color
    const getRoleBadgeColor = (role) => {
        switch (role) {
            case 'admin':
                return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400';
            case 'manager':
                return 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-400';
            case 'cashier':
                return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
            default:
                return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
        }
    };

    return (
        <div className="min-h-screen bg-gray-100 dark:bg-gray-900">
            {/* Sidebar */}
            <aside
                className={`fixed left-0 top-0 h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 z-40 transform transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                style={{ width: '256px' }}
            >
                {/* Logo */}
                <div className="h-16 flex items-center justify-between px-4 border-b border-gray-200 dark:border-gray-700">
                    <Logo size={32} />
                    <button
                        onClick={() => setSidebarOpen(false)}
                        aria-label={t('a11y.closeMenu')}
                        className="lg:hidden p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                        <Icons.Close />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="absolute top-16 bottom-20 left-0 right-0 overflow-y-auto p-3" aria-label="Main">
                    {visibleSections.map((section, idx) => (
                        <div key={section.title || idx} className={idx > 0 ? 'mt-4' : ''}>
                            {section.title && (
                                <p className="px-3 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                    {t(section.tKey)}
                                </p>
                            )}
                            <div className="space-y-0.5">
                                {section.items.map((item) => (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        className={({ isActive }) =>
                                            `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${isActive
                                                ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                                                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                            }`
                                        }
                                    >
                                        <item.icon />
                                        <span className="font-medium">{t(item.tKey)}</span>
                                    </NavLink>
                                ))}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Settings at bottom */}
                <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200 dark:border-gray-700">
                    <NavLink
                        to="/settings"
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive
                                ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                            }`
                        }
                    >
                        <Icons.Settings />
                        <span className="font-medium">{t('nav.settings')}</span>
                    </NavLink>
                </div>
            </aside>

            {/* Main content area */}
            <div
                className={`transition-all duration-300 ${sidebarOpen ? 'lg:ml-64' : ''
                    }`}
            >
                {/* Header */}
                <header className="h-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between px-4 sticky top-0 z-30">
                    {/* Left side */}
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setSidebarOpen(!sidebarOpen)}
                            aria-label={t('a11y.toggleMenu')}
                            aria-expanded={sidebarOpen}
                            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
                        >
                            <Icons.Menu />
                        </button>
                    </div>

                    {/* Right side */}
                    <div className="flex items-center gap-3">
                        {/* Language */}
                        <label className="relative flex items-center text-gray-600 dark:text-gray-300">
                            <span className="sr-only">{t('a11y.language')}</span>
                            <Languages className="w-4 h-4 absolute left-2.5 pointer-events-none" aria-hidden="true" />
                            <select
                                value={locale}
                                onChange={(e) => setLocale(e.target.value)}
                                className="pl-8 pr-7 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500 focus:outline-none"
                            >
                                {locales.map((code) => (
                                    <option key={code} value={code} lang={code}>{LANGUAGE_NAMES[code] || code}</option>
                                ))}
                            </select>
                        </label>

                        {/* Theme toggle */}
                        <button
                            onClick={toggleTheme}
                            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
                            aria-label={isDark ? t('a11y.lightMode') : t('a11y.darkMode')}
                            title={isDark ? t('a11y.lightMode') : t('a11y.darkMode')}
                        >
                            {isDark ? <Icons.Sun /> : <Icons.Moon />}
                        </button>

                        {/* User menu */}
                        <div className="relative">
                            <button
                                onClick={() => setUserMenuOpen(!userMenuOpen)}
                                aria-haspopup="menu"
                                aria-expanded={userMenuOpen}
                                aria-label={t('a11y.userMenu')}
                                className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                            >
                                <div className="w-8 h-8 bg-gray-200 dark:bg-gray-600 rounded-full flex items-center justify-center text-gray-600 dark:text-gray-300">
                                    <Icons.User />
                                </div>
                                <div className="hidden sm:block text-left">
                                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                                        {user?.full_name || user?.username}
                                    </p>
                                    <span className={`text-xs px-2 py-0.5 rounded-full ${getRoleBadgeColor(user?.role)}`}>
                                        {user?.role?.charAt(0).toUpperCase() + user?.role?.slice(1)}
                                    </span>
                                </div>
                                <Icons.ChevronDown />
                            </button>

                            {/* Dropdown menu */}
                            {userMenuOpen && (
                                <>
                                    <div
                                        className="fixed inset-0 z-40"
                                        onClick={() => setUserMenuOpen(false)}
                                    />
                                    <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-50">
                                        <NavLink
                                            to="/profile"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                                        >
                                            {t('nav.profile')}
                                        </NavLink>
                                        <NavLink
                                            to="/settings"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                                        >
                                            {t('nav.settings')}
                                        </NavLink>
                                        <hr className="my-1 border-gray-200 dark:border-gray-700" />
                                        <button
                                            onClick={handleLogout}
                                            className="w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2"
                                        >
                                            <Icons.Logout />
                                            {t('nav.logout')}
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                {/* Page content */}
                <main className="p-6">
                    <Outlet />
                </main>
            </div>

            {/* Sidebar overlay for mobile */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-30 lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            )}
        </div>
    );
};

export default MainLayout;
