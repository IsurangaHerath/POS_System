/**
 * Dashboard Controller
 * 
 * Handles dashboard analytics operations.
 */

const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const PurchaseOrder = require('../models/PurchaseOrder');
const { successResponse } = require('../utils/response');

/**
 * @description Aggregates the dashboard KPI payload: today's sales (total/transactions/cash/card),
 *              current month totals, inventory stats (products, low stock, out of stock), and pending orders.
 * @access      Authenticated.
 * @triggeredBy DashboardPage load (parallel Promise.all batch).
 * @request     GET /api/dashboard/summary
 * @params      none.
 * @dbOps       Sale.getDailySummary, Sale.getMonthlySummary, Product.getTotalCount,
 *              Inventory.getLowStockCount, Inventory.getOutOfStockCount, PurchaseOrder.getPendingCount.
 * @returns     { success, data: { today, month, inventory, pending_orders } }.
 */
const getSummary = async (req, res, next) => {
    try {
        const today = new Date().toISOString().slice(0, 10);
        const currentMonth = new Date().getMonth() + 1;
        const currentYear = new Date().getFullYear();

        // Get today's sales
        const todaySales = await Sale.getDailySummary(today);

        // Get monthly sales
        const monthlySales = await Sale.getMonthlySummary(currentYear, currentMonth);

        // Get inventory stats
        const totalProducts = await Product.getTotalCount();
        const lowStockCount = await Inventory.getLowStockCount();
        const outOfStockCount = await Inventory.getOutOfStockCount();

        // Get pending orders
        const pendingOrders = await PurchaseOrder.getPendingCount();

        const summary = {
            today: {
                total_sales: parseFloat(todaySales?.total_sales || 0),
                transactions: todaySales?.total_transactions || 0,
                cash_sales: parseFloat(todaySales?.cash_sales || 0),
                card_sales: parseFloat(todaySales?.card_sales || 0)
            },
            month: {
                total_sales: parseFloat(monthlySales?.total_sales || 0),
                transactions: monthlySales?.total_transactions || 0,
                revenue_growth: 0 
            },
            inventory: {
                total_products: totalProducts || 0,
                low_stock_count: lowStockCount || 0,
                out_of_stock_count: outOfStockCount || 0
            },
            pending_orders: pendingOrders || 0
        };

        return successResponse(res, summary);
    } catch (error) {
        next(error);
    }
};

/**
 * @description Builds label/value chart series for completed sales across a requested period
 *              ('day' hourly, 'week' daily, 'month' daily, 'year' monthly).
 * @access      Authenticated.
 * @triggeredBy No frontend caller today — SalesChart.jsx is not rendered (see PROJECT_INTERACTION_MAPPING.md §14 #5).
 * @request     GET /api/dashboard/sales-chart
 * @params      Query: period ('day'|'week'|'month'|'year').
 * @dbOps       Raw aggregate SELECT over sales grouped by HOUR/DATE/DAY/MONTH(sale_date) WHERE status='completed'.
 * @returns     { success, data: { labels: string[], datasets: [{ label: 'Sales', data }] } }.
 */
const getSalesChartData = async (req, res, next) => {
    try {
        const period = ['day', 'week', 'month', 'year'].includes(req.query.period) ? req.query.period : 'week';
        const db = require('../config/database');

        // "Now" from the database, so buckets match the sale_date values it stores.
        const now = await db.getOne(
            "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS today, DAY(NOW()) AS day, MONTH(NOW()) AS month"
        );
        const totals = async (keyExpr, where) => {
            const rows = await db.getMany(`
                SELECT ${keyExpr} AS bucket, COALESCE(SUM(total_amount), 0) AS value
                FROM sales
                WHERE status = 'completed' AND ${where}
                GROUP BY bucket
            `);
            return new Map(rows.map((r) => [String(r.bucket), Number(r.value) || 0]));
        };

        // Every bucket is returned (zero when there were no sales) so the chart
        // shows quiet periods instead of silently skipping them.
        let points = [];
        switch (period) {
            case 'day': {
                const byHour = await totals('HOUR(sale_date)', 'DATE(sale_date) = CURRENT_DATE');
                points = Array.from({ length: 24 }, (_, h) => ({
                    key: String(h),
                    label: `${String(h).padStart(2, '0')}:00`,
                    value: byHour.get(String(h)) || 0
                }));
                break;
            }
            case 'week': {
                const byDate = await totals(
                    "DATE_FORMAT(sale_date, '%Y-%m-%d')",
                    'sale_date >= DATE_SUB(CURRENT_DATE, INTERVAL 6 DAY)'
                );
                const today = new Date(`${now.today}T00:00:00Z`);
                points = Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(today);
                    d.setUTCDate(today.getUTCDate() - (6 - i));
                    const key = d.toISOString().slice(0, 10);
                    const label = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
                    return { key, label, value: byDate.get(key) || 0 };
                });
                break;
            }
            case 'month': {
                const byDay = await totals(
                    'DAY(sale_date)',
                    'MONTH(sale_date) = MONTH(CURRENT_DATE) AND YEAR(sale_date) = YEAR(CURRENT_DATE)'
                );
                points = Array.from({ length: Number(now.day) }, (_, i) => ({
                    key: String(i + 1),
                    label: String(i + 1),
                    value: byDay.get(String(i + 1)) || 0
                }));
                break;
            }
            case 'year': {
                const byMonth = await totals('MONTH(sale_date)', 'YEAR(sale_date) = YEAR(CURRENT_DATE)');
                const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                points = Array.from({ length: Number(now.month) }, (_, i) => ({
                    key: String(i + 1),
                    label: names[i],
                    value: byMonth.get(String(i + 1)) || 0
                }));
                break;
            }
        }

        const chartData = {
            period,
            points,
            total: points.reduce((sum, p) => sum + p.value, 0),
            // Kept for backwards compatibility with earlier clients.
            labels: points.map((p) => p.label),
            datasets: [{ label: 'Sales', data: points.map((p) => p.value) }]
        };

        return successResponse(res, chartData);
    } catch (error) {
        next(error);
    }
};

/**
 * @description Returns the top-selling products by quantity/revenue for the dashboard widget,
 *              optionally scoped to a time period (day/week/month/year).
 * @access      Authenticated.
 * @triggeredBy DashboardPage load → TopProducts widget.
 * @request     GET /api/dashboard/top-products
 * @params      Query: limit (default 10), period (default 'month').
 * @dbOps       Sale.getTopProducts → aggregated SELECT over sale_items/sales.
 * @returns     { success, data: products[] }.
 */
const getTopProducts = async (req, res, next) => {
    try {
        const { limit = 10, period = 'month' } = req.query;

        let startDate = null;
        let endDate = null;

        switch (period) {
            case 'day': {
                startDate = new Date().toISOString().slice(0, 10);
                endDate = startDate;
                break;
            }
            case 'week': {
                const weekAgo = new Date();
                weekAgo.setDate(weekAgo.getDate() - 7);
                startDate = weekAgo.toISOString().slice(0, 10);
                break;
            }
            case 'month': {
                const monthAgo = new Date();
                monthAgo.setMonth(monthAgo.getMonth() - 1);
                startDate = monthAgo.toISOString().slice(0, 10);
                break;
            }
            case 'year': {
                const yearAgo = new Date();
                yearAgo.setFullYear(yearAgo.getFullYear() - 1);
                startDate = yearAgo.toISOString().slice(0, 10);
                break;
            }
        }

        const products = await Sale.getTopProducts({
            limit: parseInt(limit),
            startDate,
            endDate
        });

        return successResponse(res, products);
    } catch (error) {
        next(error);
    }
};

/**
 * @description Returns products at/below their reorder level for the low-stock alert widget.
 * @access      Authenticated.
 * @triggeredBy DashboardPage load → LowStockAlert widget.
 * @request     GET /api/dashboard/low-stock
 * @params      none.
 * @dbOps       Product.getLowStock → SELECT products WHERE quantity_in_stock <= reorder_level.
 * @returns     { success, data: alerts[] }.
 */
const getLowStockAlerts = async (req, res, next) => {
    try {
        const products = await Product.getLowStock();

        const alerts = products.map(p => ({
            product_id: p.id,
            product_name: p.name,
            barcode: p.barcode,
            quantity_in_stock: p.quantity_in_stock,
            reorder_level: p.reorder_level,
            status: p.stock_status
        }));

        return successResponse(res, alerts);
    } catch (error) {
        next(error);
    }
};

/**
 * @description Returns the most recent completed sales for the recent-transactions widget.
 * @access      Authenticated.
 * @triggeredBy DashboardPage load → RecentSales widget.
 * @request     GET /api/dashboard/recent-sales
 * @params      Query: limit (default 10).
 * @dbOps       Sale.findAll (status='completed') → SELECT sales ORDER BY sale_date DESC LIMIT n.
 * @returns     { success, data: recentSales[] }.
 */
const getRecentSales = async (req, res, next) => {
    try {
        const { limit = 10 } = req.query;

        const { sales: salesData } = await Sale.findAll({
            limit: parseInt(limit),
            status: 'completed'
        });

        const recentSales = salesData.map(s => ({
            id: s.id,
            invoice_number: s.invoice_number,
            total_amount: s.total_amount,
            payment_method: s.payment_method,
            sale_date: s.sale_date,
            cashier_name: s.cashier_name,
            item_count: s.item_count
        }));

        return successResponse(res, recentSales);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getSummary,
    getSalesChartData,
    getTopProducts,
    getLowStockAlerts,
    getRecentSales
};
