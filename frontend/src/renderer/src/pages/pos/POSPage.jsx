/**
 * POS Page
 *
 * Cashier checkout screen: scan-first product entry, keyboard shortcuts,
 * hold/resume bills, customer selection, split payments and 80mm receipts.
 *
 * Shortcuts: F2 search/scan · F4 hold · F6 held bills · F8 customer · F10 pay
 *            Enter (in payment) complete · Esc close / clear search
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useCurrency } from '../../context/CurrencyContext';
import Modal from '../../components/common/Modal';
import { buildReceiptHtml, printHtml, PAYMENT_LABELS } from './receipt';

// Payment methods offered on the payment screen ('split' maps to backend 'mixed').
const PAYMENT_OPTIONS = [
    { id: 'cash', label: 'Cash', key: '1' },
    { id: 'card', label: 'Card', key: '2' },
    { id: 'qr', label: 'LankaQR', key: '3' },
    { id: 'bank_transfer', label: 'Bank', key: '4' },
    { id: 'credit', label: 'Credit', key: '5' },
    { id: 'split', label: 'Split', key: '6' }
];
const SPLIT_METHODS = ['cash', 'card', 'qr', 'bank_transfer', 'credit'];

// Sri Lankan note denominations used for quick-cash suggestions.
const DENOMINATIONS = [100, 500, 1000, 2000, 5000];

const apiErrorMessage = (err, fallback) =>
    err?.response?.data?.error?.message || err?.response?.data?.message || fallback;

const mapProduct = (item) => ({
    ...item,
    price: parseFloat(item.selling_price) || 0,
    stock_quantity: Number(item.quantity_in_stock) || 0,
    min_stock_level: item.reorder_level
});

const Kbd = ({ children }) => (
    <kbd className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border border-gray-300 dark:border-gray-600 bg-white/70 dark:bg-gray-800/70 text-gray-600 dark:text-gray-300 leading-none">
        {children}
    </kbd>
);

const Icon = ({ d, className = 'w-5 h-5' }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
);

const ICONS = {
    search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
    box: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
    cart: 'M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z',
    trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
    user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    pause: 'M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z',
    clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    close: 'M6 18L18 6M6 6l12 12',
    plus: 'M12 4v16m8-8H4',
    minus: 'M20 12H4'
};

const POSPage = () => {
    const { user } = useAuth();
    const { success, error } = useToast();
    const { formatPrice, currencySettings } = useCurrency();
    const { cart, addToCart, updateCartQuantity, removeFromCart, clearCart, refreshCart } = useCart();

    // Catalogue
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Sale context
    const [discount, setDiscount] = useState({ type: 'percentage', value: 0 });
    const [customers, setCustomers] = useState([]);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [heldBills, setHeldBills] = useState([]);
    const [storeInfo, setStoreInfo] = useState({});

    // Modals / drawers
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showHeldBills, setShowHeldBills] = useState(false);
    const [showCustomerPicker, setShowCustomerPicker] = useState(false);
    const [showCartDrawer, setShowCartDrawer] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');

    // Payment
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [amountReceived, setAmountReceived] = useState('');
    const [splitRows, setSplitRows] = useState([{ method: 'cash', amount: '' }, { method: 'card', amount: '' }]);
    const [isProcessing, setIsProcessing] = useState(false);

    const searchInputRef = useRef(null);
    const cashInputRef = useRef(null);
    const customerSearchRef = useRef(null);

    const focusSearch = useCallback(() => {
        setTimeout(() => searchInputRef.current?.focus(), 0);
    }, []);

    // ------------------------------------------------------------------
    // Data loading
    // ------------------------------------------------------------------
    const loadProducts = useCallback(async () => {
        const productsRes = await api.get('/products', { params: { limit: 100, is_active: true } });
        const productsData = (productsRes.data.data || []).map(mapProduct);
        setProducts(productsData);
        refreshCart(productsData);
        return productsData;
    }, [refreshCart]);

    const loadHeldBills = useCallback(async () => {
        try {
            const res = await api.get('/held-bills', { params: { limit: 50 } });
            setHeldBills(res.data.data || []);
        } catch (err) {
            console.error('Failed to load held bills:', err);
        }
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setIsLoading(true);
                const [, categoriesRes] = await Promise.all([loadProducts(), api.get('/categories')]);
                setCategories(categoriesRes.data.data || []);
            } catch (err) {
                error('Failed to load products');
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
        focusSearch();
    }, [error, loadProducts, focusSearch]);

    useEffect(() => {
        const loadSupportData = async () => {
            const [custRes, storeRes] = await Promise.allSettled([
                api.get('/customers', { params: { limit: 200, is_active: true } }),
                api.get('/settings/store')
            ]);
            if (custRes.status === 'fulfilled') setCustomers(custRes.value.data.data || []);
            if (storeRes.status === 'fulfilled') setStoreInfo(storeRes.value.data.data || {});
        };
        loadSupportData();
        loadHeldBills();
    }, [loadHeldBills]);

    // ------------------------------------------------------------------
    // Cart helpers
    // ------------------------------------------------------------------
    const handleAddToCart = useCallback((product) => {
        if (product.stock_quantity < 1) {
            error(`${product.name} is out of stock`);
            return;
        }
        const inCart = cart.find((item) => item.id === product.id);
        if (inCart && inCart.quantity >= product.stock_quantity) {
            error(`Only ${product.stock_quantity} of ${product.name} in stock`);
            return;
        }
        addToCart(product);
    }, [addToCart, cart, error]);

    const resetSale = useCallback(() => {
        clearCart();
        setDiscount({ type: 'percentage', value: 0 });
        setSelectedCustomer(null);
        setAmountReceived('');
        setPaymentMethod('cash');
        setSplitRows([{ method: 'cash', amount: '' }, { method: 'card', amount: '' }]);
    }, [clearCart]);

    // ------------------------------------------------------------------
    // Search / scan: Enter adds an exact barcode/SKU match, or the only result.
    // ------------------------------------------------------------------
    const filteredProducts = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return products.filter((product) => {
            const matchesSearch = !term ||
                product.name.toLowerCase().includes(term) ||
                product.sku?.toLowerCase().includes(term) ||
                product.barcode?.toLowerCase().includes(term);
            const matchesCategory = !selectedCategory || product.category_id === selectedCategory;
            return matchesSearch && matchesCategory;
        });
    }, [products, searchTerm, selectedCategory]);

    const handleSearchKeyDown = async (e) => {
        if (e.key === 'Escape') {
            setSearchTerm('');
            return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const code = searchTerm.trim();
        if (!code) return;

        const exact = products.find((p) => p.barcode === code || p.sku === code);
        const inStockResults = filteredProducts.filter((p) => p.stock_quantity > 0);
        const target = exact || (inStockResults.length === 1 ? inStockResults[0] : null);

        if (target) {
            handleAddToCart(target);
            setSearchTerm('');
            return;
        }
        if (filteredProducts.length > 1) return; // let the cashier pick from the grid

        try {
            const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
            if (res.data.data) {
                handleAddToCart(mapProduct(res.data.data));
                setSearchTerm('');
            } else {
                error(`No product matches "${code}"`);
            }
        } catch (err) {
            error(`No product matches "${code}"`);
        }
    };

    // ------------------------------------------------------------------
    // Hold / resume
    // ------------------------------------------------------------------
    const handleHoldBill = useCallback(async () => {
        if (cart.length === 0) { error('Cart is empty'); return; }
        try {
            await api.post('/held-bills', {
                customer_id: selectedCustomer?.id || null,
                cart,
                notes: selectedCustomer ? `Customer: ${selectedCustomer.name}` : null
            });
            success('Bill held');
            resetSale();
            setShowCartDrawer(false);
            loadHeldBills();
            focusSearch();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to hold bill'));
        }
    }, [cart, selectedCustomer, success, error, resetSale, loadHeldBills, focusSearch]);

    const handleResumeBill = async (bill) => {
        if (cart.length > 0) {
            error('Hold or clear the current bill before resuming another');
            return;
        }
        const restored = (bill.cart || []).map((ci) => {
            const current = products.find((p) => p.id === ci.id);
            return current ? { ...current, quantity: ci.quantity } : { ...ci };
        });
        restored.forEach((ci) => addToCart(ci));
        restored.forEach((ci) => {
            const heldQty = Math.max(1, parseInt(ci.quantity, 10) || 1);
            if (heldQty > 1) updateCartQuantity(ci.id, heldQty, products);
        });
        setSelectedCustomer(bill.customer_id ? customers.find((c) => c.id === bill.customer_id) || null : null);
        try {
            await api.delete(`/held-bills/${bill.id}`);
        } catch (err) {
            console.error('Failed to remove resumed held bill:', err);
        }
        loadHeldBills();
        setShowHeldBills(false);
        focusSearch();
    };

    const handleDeleteHeldBill = async (bill) => {
        try {
            await api.delete(`/held-bills/${bill.id}`);
            loadHeldBills();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to delete held bill'));
        }
    };

    // ------------------------------------------------------------------
    // Totals (mirrors saleController.createSale; server total is authoritative)
    // ------------------------------------------------------------------
    const subtotal = cart.reduce((sum, item) => sum + (parseFloat(item.price) || 0) * item.quantity, 0);
    const discountAmount = Math.min(
        subtotal,
        discount.type === 'percentage' ? (subtotal * discount.value) / 100 : discount.value
    );
    const taxAmount = cart.reduce(
        (sum, item) => sum + ((parseFloat(item.price) || 0) * item.quantity * (parseFloat(item.tax_rate) || 0)) / 100,
        0
    );
    const total = Math.round((subtotal + taxAmount - discountAmount) * 100) / 100;
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    const cashReceived = parseFloat(amountReceived) || 0;
    const splitTotal = splitRows.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
    const splitHasCredit = splitRows.some((r) => r.method === 'credit' && parseFloat(r.amount) > 0);
    const change = paymentMethod === 'cash'
        ? cashReceived - total
        : paymentMethod === 'split' ? splitTotal - total : 0;

    const quickCash = useMemo(() => {
        if (total <= 0) return [];
        const values = DENOMINATIONS.map((d) => Math.ceil(total / d) * d).filter((v) => v > total);
        return [...new Set(values)].sort((a, b) => a - b).slice(0, 4);
    }, [total]);

    const paymentBlocker = (() => {
        if (cart.length === 0) return 'Cart is empty';
        if (paymentMethod === 'cash' && cashReceived < total) return 'Amount received is less than the total';
        if (paymentMethod === 'credit' && !selectedCustomer) return 'Select a customer for a credit sale';
        if (paymentMethod === 'split') {
            if (splitTotal < total - 0.005) return `Remaining ${formatPrice(total - splitTotal)}`;
            if (splitHasCredit && !selectedCustomer) return 'Select a customer for the credit portion';
        }
        return null;
    })();

    // ------------------------------------------------------------------
    // Payment
    // ------------------------------------------------------------------
    const openPayment = useCallback(() => {
        if (cart.length === 0) { error('Cart is empty'); return; }
        setShowCartDrawer(false);
        setShowPaymentModal(true);
    }, [cart.length, error]);

    useEffect(() => {
        if (showPaymentModal && paymentMethod === 'cash') {
            setTimeout(() => cashInputRef.current?.focus(), 0);
        }
    }, [showPaymentModal, paymentMethod]);

    const closePayment = useCallback(() => {
        setShowPaymentModal(false);
        focusSearch();
    }, [focusSearch]);

    const handlePayment = async () => {
        if (paymentBlocker || isProcessing) {
            if (paymentBlocker) error(paymentBlocker);
            return;
        }

        let tendered;
        const saleData = {
            items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity, discount: 0 })),
            discount_amount: discountAmount,
            customer_id: selectedCustomer?.id || null
        };

        if (paymentMethod === 'split') {
            tendered = splitRows
                .map((r) => ({ method: r.method, amount: Math.round((parseFloat(r.amount) || 0) * 100) / 100 }))
                .filter((r) => r.amount > 0);
            saleData.payment_method = 'mixed';
            saleData.payments = tendered;
        } else if (paymentMethod === 'credit') {
            tendered = [{ method: 'credit', amount: total }];
            saleData.payment_method = 'credit';
        } else {
            const paid = paymentMethod === 'cash' ? cashReceived : total;
            tendered = [{ method: paymentMethod, amount: paid }];
            saleData.payment_method = paymentMethod;
            saleData.amount_paid = paid;
        }

        setIsProcessing(true);
        try {
            const response = await api.post('/sales', saleData);
            const sale = response.data.data;
            success(`Sale ${sale.invoice_number} completed`);

            printHtml(buildReceiptHtml({
                sale,
                items: sale.items?.length
                    ? sale.items.map((i) => ({ name: i.product_name, quantity: i.quantity, price: i.unit_price }))
                    : cart,
                payments: tendered,
                store: storeInfo,
                cashierName: user?.full_name || user?.username,
                customerName: selectedCustomer?.name,
                formatPrice
            }));

            resetSale();
            setShowPaymentModal(false);
            loadProducts().catch(() => {});
            focusSearch();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to process sale'));
        } finally {
            setIsProcessing(false);
        }
    };

    // ------------------------------------------------------------------
    // Keyboard shortcuts (handlers read through a ref to stay current)
    // ------------------------------------------------------------------
    const shortcutRef = useRef({});
    shortcutRef.current = {
        anyModal: showPaymentModal || showHeldBills || showCustomerPicker,
        showPaymentModal,
        handleHoldBill,
        openPayment,
        handlePayment,
        setPaymentMethod
    };

    useEffect(() => {
        const onKeyDown = (e) => {
            const s = shortcutRef.current;
            if (s.showPaymentModal) {
                if (e.key === 'F10') { e.preventDefault(); s.handlePayment(); }
                // Alt+1..6 switches payment method
                if (e.altKey) {
                    const opt = PAYMENT_OPTIONS.find((o) => o.key === e.key);
                    if (opt) { e.preventDefault(); s.setPaymentMethod(opt.id); }
                }
                return;
            }
            if (s.anyModal) return;
            switch (e.key) {
                case 'F2':
                    e.preventDefault();
                    searchInputRef.current?.focus();
                    searchInputRef.current?.select();
                    break;
                case 'F4':
                    e.preventDefault();
                    s.handleHoldBill();
                    break;
                case 'F6':
                    e.preventDefault();
                    setShowHeldBills(true);
                    break;
                case 'F8':
                    e.preventDefault();
                    setShowCustomerPicker(true);
                    break;
                case 'F10':
                    e.preventDefault();
                    s.openPayment();
                    break;
                default:
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    useEffect(() => {
        if (showCustomerPicker) setTimeout(() => customerSearchRef.current?.focus(), 0);
    }, [showCustomerPicker]);

    const filteredCustomers = useMemo(() => {
        const term = customerSearch.trim().toLowerCase();
        return customers
            .filter((c) => !term || c.name?.toLowerCase().includes(term) || c.phone?.includes(term))
            .slice(0, 50);
    }, [customers, customerSearch]);

    // ------------------------------------------------------------------
    // Render helpers
    // ------------------------------------------------------------------
    const renderCart = () => (
        <div className="card flex flex-col h-full overflow-hidden">
            {/* Header: customer + bill actions */}
            <div className="p-3 border-b border-gray-200 dark:border-gray-700 space-y-2">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        Current bill <span className="text-gray-400 font-normal">({itemCount})</span>
                    </h2>
                    {cart.length > 0 && (
                        <button
                            onClick={() => { resetSale(); focusSearch(); }}
                            className="text-sm font-medium text-red-600 hover:text-red-700 px-2 min-h-[44px]"
                        >
                            Clear
                        </button>
                    )}
                </div>
                <button
                    onClick={() => setShowCustomerPicker(true)}
                    className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg border border-dashed border-gray-300 dark:border-gray-600 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 text-left"
                >
                    <Icon d={ICONS.user} className="w-5 h-5 text-gray-400 shrink-0" />
                    <span className="flex-1 min-w-0">
                        {selectedCustomer ? (
                            <>
                                <span className="block font-medium text-gray-900 dark:text-white truncate">{selectedCustomer.name}</span>
                                <span className="block text-xs text-gray-500">
                                    {selectedCustomer.phone || 'No phone'} · Balance {formatPrice(selectedCustomer.balance)}
                                </span>
                            </>
                        ) : (
                            <span className="text-gray-500">Walk-in customer</span>
                        )}
                    </span>
                    <Kbd>F8</Kbd>
                </button>
                <div className="grid grid-cols-2 gap-2">
                    <button onClick={handleHoldBill} disabled={cart.length === 0} className="btn btn-secondary min-h-[44px] gap-2">
                        <Icon d={ICONS.pause} className="w-4 h-4" /> Hold <Kbd>F4</Kbd>
                    </button>
                    <button onClick={() => setShowHeldBills(true)} className="btn btn-secondary min-h-[44px] gap-2 relative">
                        <Icon d={ICONS.clock} className="w-4 h-4" /> Held <Kbd>F6</Kbd>
                        {heldBills.length > 0 && (
                            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center">
                                {heldBills.length}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Items */}
            <div className="flex-1 overflow-y-auto p-3">
                {cart.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 py-8">
                        <Icon d={ICONS.cart} className="w-14 h-14 mb-3 text-gray-300 dark:text-gray-600" />
                        <p className="font-medium">No items yet</p>
                        <p className="text-sm">Scan a barcode or tap a product</p>
                    </div>
                ) : (
                    <ul className="space-y-2">
                        {cart.map((item) => (
                            <li key={item.id} className="p-2.5 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-medium text-gray-900 dark:text-white leading-tight">{item.name}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">{formatPrice(item.price)} each</p>
                                    </div>
                                    <p className="font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                                        {formatPrice((parseFloat(item.price) || 0) * item.quantity)}
                                    </p>
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => updateCartQuantity(item.id, item.quantity - 1, products)}
                                            aria-label={`Decrease ${item.name}`}
                                            className="w-11 h-11 rounded-lg bg-white dark:bg-gray-600 border border-gray-200 dark:border-gray-500 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-500"
                                        >
                                            <Icon d={ICONS.minus} className="w-4 h-4" />
                                        </button>
                                        <span className="w-10 text-center text-lg font-semibold tabular-nums">{item.quantity}</span>
                                        <button
                                            onClick={() => updateCartQuantity(item.id, item.quantity + 1, products)}
                                            aria-label={`Increase ${item.name}`}
                                            className="w-11 h-11 rounded-lg bg-white dark:bg-gray-600 border border-gray-200 dark:border-gray-500 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-500"
                                        >
                                            <Icon d={ICONS.plus} className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <button
                                        onClick={() => removeFromCart(item.id)}
                                        aria-label={`Remove ${item.name}`}
                                        className="w-11 h-11 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center"
                                    >
                                        <Icon d={ICONS.trash} className="w-5 h-5" />
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Summary */}
            <div className="border-t border-gray-200 dark:border-gray-700 p-3 space-y-3">
                <div className="flex items-center gap-2">
                    <label htmlFor="pos-discount" className="text-sm font-medium text-gray-700 dark:text-gray-300 w-20">Discount</label>
                    <div className="flex rounded-lg border border-gray-300 dark:border-gray-600 overflow-hidden">
                        {[['percentage', '%'], ['fixed', currencySettings.currency_symbol]].map(([type, label]) => (
                            <button
                                key={type}
                                onClick={() => setDiscount((prev) => ({ ...prev, type }))}
                                className={`px-3 min-h-[40px] text-sm font-medium ${discount.type === type
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300'}`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <input
                        id="pos-discount"
                        type="number"
                        min="0"
                        value={discount.value || ''}
                        onChange={(e) => setDiscount((prev) => ({ ...prev, value: Math.max(0, parseFloat(e.target.value) || 0) }))}
                        className="form-input flex-1 min-h-[40px]"
                        placeholder="0"
                    />
                </div>

                <dl className="space-y-1 text-sm">
                    <div className="flex justify-between text-gray-600 dark:text-gray-400">
                        <dt>Subtotal</dt><dd className="tabular-nums">{formatPrice(subtotal)}</dd>
                    </div>
                    {discountAmount > 0 && (
                        <div className="flex justify-between text-green-600 dark:text-green-400">
                            <dt>Discount</dt><dd className="tabular-nums">-{formatPrice(discountAmount)}</dd>
                        </div>
                    )}
                    <div className="flex justify-between text-gray-600 dark:text-gray-400">
                        <dt>Tax</dt><dd className="tabular-nums">{formatPrice(taxAmount)}</dd>
                    </div>
                </dl>

                <button
                    onClick={openPayment}
                    disabled={cart.length === 0}
                    className="w-full btn btn-success min-h-[56px] text-lg flex items-center justify-between px-5"
                >
                    <span className="flex items-center gap-2">Pay <Kbd>F10</Kbd></span>
                    <span className="text-xl font-bold tabular-nums">{formatPrice(total)}</span>
                </button>
            </div>
        </div>
    );

    // ------------------------------------------------------------------
    // Layout
    // ------------------------------------------------------------------
    return (
        <div className="h-[calc(100vh-7rem)] flex gap-4">
            {/* Products */}
            <section className="flex-1 min-w-0 flex flex-col" aria-label="Products">
                <div className="card p-3 mb-3 space-y-3">
                    <div className="relative">
                        <Icon d={ICONS.search} className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                            ref={searchInputRef}
                            type="text"
                            inputMode="search"
                            autoComplete="off"
                            aria-label="Scan barcode or search products"
                            placeholder="Scan barcode or search by name / SKU, then press Enter"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            className="form-input pl-10 pr-14 min-h-[48px] text-base"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2"><Kbd>F2</Kbd></span>
                    </div>

                    {/* Category chips */}
                    <div className="flex gap-2 overflow-x-auto pb-1 -mb-1" role="tablist" aria-label="Categories">
                        {[{ id: '', name: 'All' }, ...categories].map((category) => {
                            const active = selectedCategory === category.id;
                            return (
                                <button
                                    key={category.id || 'all'}
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setSelectedCategory(category.id)}
                                    className={`shrink-0 px-4 min-h-[40px] rounded-full text-sm font-medium border transition-colors ${active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-blue-500'}`}
                                >
                                    {category.name}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto pb-20 lg:pb-0">
                    {isLoading ? (
                        <div className="flex items-center justify-center h-full">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" role="status" aria-label="Loading" />
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500">
                            <Icon d={ICONS.box} className="w-12 h-12 mb-2 text-gray-300" />
                            <p>No products match your search</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                            {filteredProducts.map((product) => {
                                const outOfStock = product.stock_quantity <= 0;
                                const lowStock = !outOfStock && product.min_stock_level != null &&
                                    product.stock_quantity <= Number(product.min_stock_level);
                                const inCart = cart.find((c) => c.id === product.id);
                                return (
                                    <button
                                        key={product.id}
                                        onClick={() => handleAddToCart(product)}
                                        disabled={outOfStock}
                                        aria-label={`${product.name}, ${formatPrice(product.price)}${outOfStock ? ', out of stock' : ''}`}
                                        className={`card p-3 text-left relative transition-all ${outOfStock
                                            ? 'opacity-50 cursor-not-allowed grayscale'
                                            : 'hover:ring-2 hover:ring-blue-500 active:scale-[0.98]'} ${inCart ? 'ring-2 ring-blue-500' : ''}`}
                                    >
                                        {inCart && (
                                            <span className="absolute top-2 right-2 z-10 min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                                                {inCart.quantity}
                                            </span>
                                        )}
                                        <div className="w-full h-20 bg-gray-100 dark:bg-gray-700 rounded-lg mb-2 flex items-center justify-center overflow-hidden">
                                            {product.image_url ? (
                                                <img src={product.image_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <Icon d={ICONS.box} className="w-8 h-8 text-gray-400" />
                                            )}
                                        </div>
                                        <h3 className="font-medium text-gray-900 dark:text-white text-sm leading-tight line-clamp-2 min-h-[2.5rem]">
                                            {product.name}
                                        </h3>
                                        <p className="text-lg font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                                            {formatPrice(product.price)}
                                        </p>
                                        <p className={`text-xs font-medium ${outOfStock
                                            ? 'text-red-600'
                                            : lowStock ? 'text-amber-600 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400'}`}>
                                            {outOfStock ? 'Out of stock' : `${product.stock_quantity} in stock${lowStock ? ' · low' : ''}`}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Shortcut legend (desktop) */}
                <div className="hidden lg:flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs text-gray-500 dark:text-gray-400">
                    <span><Kbd>F2</Kbd> Search</span>
                    <span><Kbd>F4</Kbd> Hold</span>
                    <span><Kbd>F6</Kbd> Held bills</span>
                    <span><Kbd>F8</Kbd> Customer</span>
                    <span><Kbd>F10</Kbd> Pay</span>
                    <span><Kbd>Esc</Kbd> Close / clear</span>
                </div>
            </section>

            {/* Cart: side panel on large screens */}
            <aside className="hidden lg:flex w-[380px] xl:w-[420px] shrink-0" aria-label="Current bill">
                {renderCart()}
            </aside>

            {/* Cart: bottom bar + drawer on tablets / phones */}
            <button
                onClick={() => setShowCartDrawer(true)}
                className="lg:hidden fixed bottom-4 left-4 right-4 z-30 btn btn-success min-h-[56px] text-lg flex items-center justify-between px-5 shadow-lg"
            >
                <span className="flex items-center gap-2">
                    <Icon d={ICONS.cart} /> Bill ({itemCount})
                </span>
                <span className="font-bold tabular-nums">{formatPrice(total)}</span>
            </button>
            {showCartDrawer && (
                <div className="lg:hidden fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Current bill">
                    <div className="absolute inset-0 bg-black/40" onClick={() => setShowCartDrawer(false)} />
                    <div className="relative w-full max-w-md h-full p-2 animate-slide-up">
                        <button
                            onClick={() => setShowCartDrawer(false)}
                            aria-label="Close bill"
                            className="absolute top-4 right-4 z-10 w-11 h-11 rounded-full bg-white dark:bg-gray-700 shadow flex items-center justify-center"
                        >
                            <Icon d={ICONS.close} />
                        </button>
                        {renderCart()}
                    </div>
                </div>
            )}

            {/* Payment */}
            <Modal
                isOpen={showPaymentModal}
                onClose={() => { if (!showCustomerPicker) closePayment(); }}
                title="Payment"
                size="lg"
            >
                <form
                    className="p-5 space-y-4"
                    onSubmit={(e) => { e.preventDefault(); handlePayment(); }}
                >
                    <div className="text-center py-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Total{selectedCustomer ? ` · ${selectedCustomer.name}` : ''}
                        </p>
                        <p className="text-4xl font-bold text-gray-900 dark:text-white tabular-nums">{formatPrice(total)}</p>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2" role="radiogroup" aria-label="Payment method">
                        {PAYMENT_OPTIONS.map((opt) => (
                            <button
                                type="button"
                                key={opt.id}
                                role="radio"
                                aria-checked={paymentMethod === opt.id}
                                onClick={() => setPaymentMethod(opt.id)}
                                className={`min-h-[52px] rounded-lg border-2 text-sm font-semibold transition-colors ${paymentMethod === opt.id
                                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                    : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-400'}`}
                            >
                                {opt.label}
                                <span className="block text-[10px] font-normal text-gray-400">Alt+{opt.key}</span>
                            </button>
                        ))}
                    </div>

                    {paymentMethod === 'cash' && (
                        <div className="space-y-3">
                            <div>
                                <label htmlFor="pos-cash" className="form-label">Cash received</label>
                                <input
                                    id="pos-cash"
                                    ref={cashInputRef}
                                    type="number"
                                    inputMode="decimal"
                                    min="0"
                                    step="0.01"
                                    value={amountReceived}
                                    onChange={(e) => setAmountReceived(e.target.value)}
                                    className="form-input text-2xl min-h-[56px] tabular-nums"
                                    placeholder={total.toFixed(2)}
                                />
                            </div>
                            <div className="grid grid-cols-5 gap-2">
                                <button type="button" onClick={() => setAmountReceived(total.toFixed(2))} className="btn btn-secondary min-h-[48px]">
                                    Exact
                                </button>
                                {quickCash.map((amount) => (
                                    <button
                                        type="button"
                                        key={amount}
                                        onClick={() => setAmountReceived(String(amount))}
                                        className="btn btn-secondary min-h-[48px] tabular-nums"
                                    >
                                        {amount.toLocaleString('en-LK')}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {['card', 'qr', 'bank_transfer'].includes(paymentMethod) && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
                            Charge {formatPrice(total)} via {PAYMENT_LABELS[paymentMethod]}, then press Complete.
                        </p>
                    )}

                    {paymentMethod === 'credit' && (
                        <div className="text-sm rounded-lg p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200">
                            {selectedCustomer ? (
                                <>
                                    {formatPrice(total)} will be added to <strong>{selectedCustomer.name}</strong>'s balance
                                    (current {formatPrice(selectedCustomer.balance)}, limit {formatPrice(selectedCustomer.credit_limit)}).
                                </>
                            ) : (
                                <span className="flex items-center justify-between gap-2">
                                    A credit sale needs a customer.
                                    <button type="button" onClick={() => setShowCustomerPicker(true)} className="btn btn-secondary btn-sm">
                                        Select customer
                                    </button>
                                </span>
                            )}
                        </div>
                    )}

                    {paymentMethod === 'split' && (
                        <div className="space-y-2">
                            {splitRows.map((row, idx) => (
                                <div key={idx} className="flex gap-2">
                                    <select
                                        aria-label={`Payment ${idx + 1} method`}
                                        value={row.method}
                                        onChange={(e) => setSplitRows((rows) => rows.map((r, i) => (i === idx ? { ...r, method: e.target.value } : r)))}
                                        className="form-input w-40 min-h-[48px]"
                                    >
                                        {SPLIT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>)}
                                    </select>
                                    <input
                                        aria-label={`Payment ${idx + 1} amount`}
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="0.01"
                                        value={row.amount}
                                        onChange={(e) => setSplitRows((rows) => rows.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)))}
                                        className="form-input flex-1 min-h-[48px] tabular-nums"
                                        placeholder="0.00"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const others = splitRows.reduce((s, r, i) => (i === idx ? s : s + (parseFloat(r.amount) || 0)), 0);
                                            const rest = Math.max(0, Math.round((total - others) * 100) / 100);
                                            setSplitRows((rows) => rows.map((r, i) => (i === idx ? { ...r, amount: rest.toFixed(2) } : r)));
                                        }}
                                        className="btn btn-secondary min-h-[48px] text-sm"
                                    >
                                        Rest
                                    </button>
                                    {splitRows.length > 2 && (
                                        <button
                                            type="button"
                                            aria-label={`Remove payment ${idx + 1}`}
                                            onClick={() => setSplitRows((rows) => rows.filter((_, i) => i !== idx))}
                                            className="w-12 min-h-[48px] rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center"
                                        >
                                            <Icon d={ICONS.close} />
                                        </button>
                                    )}
                                </div>
                            ))}
                            {splitRows.length < 4 && (
                                <button
                                    type="button"
                                    onClick={() => setSplitRows((rows) => [...rows, { method: 'cash', amount: '' }])}
                                    className="text-sm font-medium text-blue-600 hover:text-blue-700 min-h-[40px]"
                                >
                                    + Add payment
                                </button>
                            )}
                            <p className="text-sm text-gray-600 dark:text-gray-400 tabular-nums">
                                Paid {formatPrice(splitTotal)} of {formatPrice(total)}
                            </p>
                        </div>
                    )}

                    {(paymentMethod === 'cash' || paymentMethod === 'split') && change > 0 && (
                        <div className="flex items-center justify-between rounded-lg p-3 bg-green-50 dark:bg-green-900/20">
                            <span className="font-medium text-green-800 dark:text-green-300">Change</span>
                            <span className="text-3xl font-bold text-green-700 dark:text-green-300 tabular-nums">{formatPrice(change)}</span>
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={closePayment} className="flex-1 btn btn-secondary min-h-[52px]">
                            Cancel <span className="ml-2"><Kbd>Esc</Kbd></span>
                        </button>
                        <button
                            type="submit"
                            disabled={!!paymentBlocker || isProcessing}
                            title={paymentBlocker || ''}
                            className="flex-[2] btn btn-success min-h-[52px] text-lg"
                        >
                            {isProcessing ? 'Processing…' : <>Complete sale <span className="ml-2"><Kbd>Enter</Kbd></span></>}
                        </button>
                    </div>
                    {paymentBlocker && cart.length > 0 && (
                        <p className="text-sm text-center text-gray-500" role="status">{paymentBlocker}</p>
                    )}
                </form>
            </Modal>

            {/* Held bills */}
            <Modal isOpen={showHeldBills} onClose={() => { setShowHeldBills(false); focusSearch(); }} title="Held bills" size="lg">
                <div className="p-4 max-h-[60vh] overflow-y-auto">
                    {heldBills.length === 0 ? (
                        <p className="text-center text-gray-500 py-8">No held bills</p>
                    ) : (
                        <ul className="space-y-2">
                            {heldBills.map((bill) => {
                                const lines = bill.cart || [];
                                const billTotal = lines.reduce((s, l) => s + (parseFloat(l.price) || 0) * (Number(l.quantity) || 0), 0);
                                const qty = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
                                return (
                                    <li key={bill.id} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-gray-900 dark:text-white truncate">
                                                {bill.notes || bill.reference || `Bill #${bill.id}`}
                                            </p>
                                            <p className="text-xs text-gray-500">
                                                {new Date(bill.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                                                {' · '}{qty} items{bill.cashier_name ? ` · ${bill.cashier_name}` : ''}
                                            </p>
                                        </div>
                                        <span className="font-semibold tabular-nums">{formatPrice(billTotal)}</span>
                                        <button onClick={() => handleResumeBill(bill)} className="btn btn-primary min-h-[44px]">Resume</button>
                                        <button
                                            onClick={() => handleDeleteHeldBill(bill)}
                                            aria-label="Delete held bill"
                                            className="w-11 h-11 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center"
                                        >
                                            <Icon d={ICONS.trash} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </Modal>

            {/* Customer picker */}
            <Modal
                isOpen={showCustomerPicker}
                onClose={() => { setShowCustomerPicker(false); setCustomerSearch(''); if (!showPaymentModal) focusSearch(); }}
                title="Select customer"
                size="lg"
            >
                <div className="p-4 space-y-3">
                    <input
                        ref={customerSearchRef}
                        type="text"
                        aria-label="Search customers"
                        placeholder="Search by name or phone"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && filteredCustomers.length > 0) {
                                setSelectedCustomer(filteredCustomers[0]);
                                setShowCustomerPicker(false);
                                setCustomerSearch('');
                                if (!showPaymentModal) focusSearch();
                            }
                        }}
                        className="form-input min-h-[48px]"
                    />
                    <ul className="max-h-[50vh] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
                        <li>
                            <button
                                onClick={() => { setSelectedCustomer(null); setShowCustomerPicker(false); setCustomerSearch(''); if (!showPaymentModal) focusSearch(); }}
                                className="w-full text-left px-3 min-h-[48px] hover:bg-gray-50 dark:hover:bg-gray-700/50 text-gray-600 dark:text-gray-300"
                            >
                                Walk-in customer (no account)
                            </button>
                        </li>
                        {filteredCustomers.map((c) => (
                            <li key={c.id}>
                                <button
                                    onClick={() => { setSelectedCustomer(c); setShowCustomerPicker(false); setCustomerSearch(''); if (!showPaymentModal) focusSearch(); }}
                                    className={`w-full flex items-center justify-between gap-3 text-left px-3 py-2 min-h-[48px] hover:bg-gray-50 dark:hover:bg-gray-700/50 ${selectedCustomer?.id === c.id ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                                >
                                    <span className="min-w-0">
                                        <span className="block font-medium text-gray-900 dark:text-white truncate">{c.name}</span>
                                        <span className="block text-xs text-gray-500">{c.phone || 'No phone'}</span>
                                    </span>
                                    <span className="text-right text-xs text-gray-500 whitespace-nowrap">
                                        Balance<br />
                                        <span className={`font-semibold ${Number(c.balance) > 0 ? 'text-amber-600' : 'text-gray-700 dark:text-gray-300'}`}>
                                            {formatPrice(c.balance)}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        ))}
                        {filteredCustomers.length === 0 && (
                            <li className="text-center text-gray-500 py-6 text-sm">No customers found</li>
                        )}
                    </ul>
                </div>
            </Modal>
        </div>
    );
};

export default POSPage;
