/**
 * Atomic per-day document number generator (invoices, returns, ...).
 *
 * Replaces the old COUNT(*)+1 approach, which let two concurrent
 * transactions read the same count and collide on the unique number.
 *
 * Each sequence has ONE permanent row in `number_sequences`. Callers lock it
 * with SELECT ... FOR UPDATE (a plain record lock, no gap locks), so concurrent
 * transactions are serialised and never deadlock; the counter resets when the
 * period (day) changes. All statements run on the caller's transaction
 * connection, never the pool, so bursts of sales cannot exhaust the pool.
 * Rows are created by migrations/upgrade.js at startup.
 */

const db = require('../config/database');

/**
 * Returns the next number for `name` in `period`.
 * @param {Object} tx - Transaction connection (required)
 * @param {string} name - Sequence name, e.g. 'invoice'
 * @param {string} period - Period key, e.g. '20261203'
 * @param {Function} seedValue - async (tx) => highest number already issued in
 *        this period; used when the period rolls over so numbering continues
 *        from existing data.
 * @returns {Promise<number>}
 */
const nextValue = async (tx, name, period, seedValue) => {
    if (!tx) {
        throw new Error('nextValue must be called inside a transaction');
    }

    const selectForUpdate = () => db.getOne(
        'SELECT period, seq_value FROM number_sequences WHERE name = ? FOR UPDATE',
        [name],
        tx
    );

    let row = await selectForUpdate();
    if (!row) {
        // Normally created by the migration; this fallback runs at most once.
        await db.query(
            "INSERT IGNORE INTO number_sequences (name, period, seq_value) VALUES (?, '', 0)",
            [name],
            tx
        );
        row = await selectForUpdate();
    }

    const value = row.period === period
        ? Number(row.seq_value) + 1
        : (Number(await seedValue(tx)) || 0) + 1;

    await db.query(
        'UPDATE number_sequences SET period = ?, seq_value = ? WHERE name = ?',
        [period, value, name],
        tx
    );
    return value;
};

module.exports = { nextValue };
