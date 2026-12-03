const db = require('../config/database');
const { nextValue } = require('../utils/sequence');

class Sale {
    static async create(saleData, tx = null) {
        const {
            invoice_number,
            user_id,
            subtotal,
            tax_amount,
            discount_amount,
            invoice_discount_amount = 0,
            discount_type = 'fixed',
            rounded_total = 0,
            amount_due = 0,
            total_amount,
            payment_method,
            amount_paid,
            change_amount,
            customer_id = null,
            notes = null
        } = saleData;

        const sql = `
      INSERT INTO sales (
        invoice_number, user_id, subtotal, tax_amount, discount_amount,
        invoice_discount_amount, discount_type, rounded_total, amount_due,
        total_amount, payment_method, amount_paid, change_amount, customer_id, notes, sale_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `;

        const result = await db.query(sql, [
            invoice_number, user_id, subtotal, tax_amount, discount_amount,
            invoice_discount_amount, discount_type, rounded_total, amount_due,
            total_amount, payment_method, amount_paid, change_amount, customer_id, notes
        ], tx);

        return result.insertId;
    }

    static async createItem(saleId, itemData, tx = null) {
        const {
            product_id,
            product_name,
            product_barcode,
            unit_price,
            quantity,
            subtotal,
            discount,
            tax_amount
        } = itemData;

        const sql = `
      INSERT INTO sale_items (
        sale_id, product_id, product_name, product_barcode,
        unit_price, quantity, subtotal, discount, tax_amount
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

        const result = await db.query(sql, [
            saleId, product_id, product_name, product_barcode,
            unit_price, quantity, subtotal, discount, tax_amount
        ], tx);

        return result.insertId;
    }

    static async findById(id, tx = null) {
        const sql = `
      SELECT s.*, u.full_name as cashier_name, c.name as customer_name
      FROM sales s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN customers c ON c.id = s.customer_id
      WHERE s.id = ?
    `;

        return db.getOne(sql, [id], tx);
    }

    static async findByIdWithItems(id, tx = null) {
        const sale = await this.findById(id, tx);

        if (!sale) {
            return null;
        }

        const itemsSql = `
      SELECT * FROM sale_items
      WHERE sale_id = ?
      ORDER BY id
    `;

        const items = await db.getMany(itemsSql, [id], tx);
        sale.items = items;

        const paymentsSql = `
      SELECT id, amount, method, reference, notes, created_at
      FROM payments
      WHERE sale_id = ? AND payment_type = 'sale'
      ORDER BY id
    `;
        sale.payments = await db.getMany(paymentsSql, [id], tx);

        return sale;
    }

    static async findAll(options = {}) {
        const {
            page = 1,
            limit = 20,
            startDate = null,
            endDate = null,
            status = null,
            payment_method = null,
            user_id = null,
            invoice = null
        } = options;

        const conditions = [];
        const params = [];

        if (invoice) {
            conditions.push('s.invoice_number LIKE ?');
            params.push(`%${String(invoice).replace(/[%_\\]/g, '\\$&')}%`);
        }

        if (startDate) {
            conditions.push('DATE(s.sale_date) >= ?');
            params.push(startDate);
        }

        if (endDate) {
            conditions.push('DATE(s.sale_date) <= ?');
            params.push(endDate);
        }

        if (status) {
            conditions.push('s.status = ?');
            params.push(status);
        }

        if (payment_method) {
            conditions.push('s.payment_method = ?');
            params.push(payment_method);
        }

        if (user_id) {
            conditions.push('s.user_id = ?');
            params.push(user_id);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const countSql = `
      SELECT COUNT(*) as total 
      FROM sales s
      ${whereClause}
    `;
        const countResult = await db.getOne(countSql, params);
        const total = countResult.total;

        const offset = (page - 1) * limit;
        const sql = `
      SELECT s.*, u.full_name as cashier_name,
        (SELECT COUNT(*) FROM sale_items WHERE sale_id = s.id) as item_count
      FROM sales s
      JOIN users u ON u.id = s.user_id
      ${whereClause}
      ORDER BY s.sale_date DESC
      LIMIT ? OFFSET ?
    `;

        const sales = await db.getMany(sql, [...params, limit, offset]);

        return {
            sales,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    static async voidSale(id, tx = null) {
        const sql = 'UPDATE sales SET status = ? WHERE id = ?';
        const result = await db.query(sql, ['voided', id], tx);

        return result.affectedRows > 0;
    }

    static async getSaleItems(saleId, tx = null) {
        const sql = 'SELECT * FROM sale_items WHERE sale_id = ?';
        return db.getMany(sql, [saleId], tx);
    }

    static async getCreditPaidAmount(saleId, tx = null) {
        const sql = `SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE sale_id = ? AND method = 'credit'`;
        const result = await db.getOne(sql, [saleId], tx);
        return Number(result?.total) || 0;
    }

    static async generateInvoiceNumber(tx) {
        const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const value = await nextValue(tx, 'invoice', datePart, async (conn) => {
            const row = await db.getOne(
                'SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number, 12) AS UNSIGNED)), 0) AS count FROM sales WHERE invoice_number LIKE ?',
                [`INV${datePart}%`],
                conn
            );
            return row.count;
        });
        return `INV${datePart}${value.toString().padStart(4, '0')}`;
    }

    static async logInventoryChange(productId, quantityChange, referenceId, referenceType, userId, notes = null, tx = null) {
        // NOTE: this is always called AFTER the stock has been updated by
        // Product.updateStock, so the current quantity_in_stock is the "after" value.
        const productSql = 'SELECT quantity_in_stock FROM products WHERE id = ?';
        const product = await db.getOne(productSql, [productId], tx);

        if (!product) return;

        const quantityAfter = product.quantity_in_stock;
        const quantityBefore = quantityAfter - quantityChange;

        const sql = `
      INSERT INTO inventory_logs (
        product_id, transaction_type, quantity_change,
        quantity_before, quantity_after, reference_id,
        reference_type, user_id, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

        await db.query(sql, [
            productId,
            quantityChange < 0 ? 'sale' : 'return',
            quantityChange,
            quantityBefore,
            quantityAfter,
            referenceId,
            referenceType,
            userId,
            notes
        ], tx);
    }

    static async getDailySummary(date) {
        const sql = `
      SELECT 
        COUNT(*) as total_transactions,
        COALESCE(SUM(total_amount), 0) as total_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total_amount ELSE 0 END), 0) as card_sales,
        COALESCE(AVG(total_amount), 0) as average_transaction
      FROM sales
      WHERE DATE(sale_date) = ? AND status = 'completed'
    `;

        return db.getOne(sql, [date]);
    }

    static async getMonthlySummary(year, month) {
        const sql = `
      SELECT 
        COUNT(*) as total_transactions,
        COALESCE(SUM(total_amount), 0) as total_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN payment_method = 'card' THEN total_amount ELSE 0 END), 0) as card_sales,
        COALESCE(AVG(total_amount), 0) as average_transaction
      FROM sales
      WHERE YEAR(sale_date) = ? AND MONTH(sale_date) = ? AND status = 'completed'
    `;

        return db.getOne(sql, [year, month]);
    }

    static async getTopProducts(options = {}) {
        const { limit = 10, startDate = null, endDate = null } = options;

        const conditions = ["s.status = 'completed'"];
        const params = [];

        if (startDate) {
            conditions.push('DATE(s.sale_date) >= ?');
            params.push(startDate);
        }

        if (endDate) {
            conditions.push('DATE(s.sale_date) <= ?');
            params.push(endDate);
        }

        const whereClause = `WHERE ${conditions.join(' AND ')}`;

        const sql = `
      SELECT 
        p.id, p.name, p.barcode,
        SUM(si.quantity) as total_quantity,
        SUM(si.subtotal) as total_revenue
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      JOIN products p ON p.id = si.product_id
      ${whereClause}
      GROUP BY p.id, p.name, p.barcode
      ORDER BY total_quantity DESC
      LIMIT ?
    `;

        return db.getMany(sql, [...params, limit]);
    }
}

module.exports = Sale;
