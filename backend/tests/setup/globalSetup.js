/**
 * Recreates the test database once per test run:
 * DROP/CREATE DB_NAME, load schema.sql + seed.sql, then run the same
 * migrations server.js runs at startup.
 *
 * Refuses to touch any database whose name does not end in "_test".
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

module.exports = async () => {
    require('./env');
    const dbName = process.env.DB_NAME;
    if (!/_test$/.test(dbName)) {
        throw new Error(`Refusing to reset database "${dbName}": test database names must end in "_test".`);
    }

    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT, 10),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        multipleStatements: true
    });

    try {
        await conn.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
        await conn.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await conn.query(`USE \`${dbName}\``);

        const root = path.resolve(__dirname, '../../../database');
        for (const file of ['schema.sql', 'seed.sql']) {
            // The files contain `USE pos_system;` — strip it so nothing is ever
            // written to a real database.
            const sql = fs.readFileSync(path.join(root, file), 'utf8')
                .replace(/^\s*USE\s+[`\w]+\s*;\s*$/gim, '');
            if (/^\s*(USE|CREATE\s+DATABASE|DROP\s+DATABASE)\b/im.test(sql)) {
                throw new Error(`${file} switches database; refusing to load it into the test DB.`);
            }
            await conn.query(sql);
        }
    } finally {
        await conn.end();
    }

    // Same migrations server.js runs at startup (they read DB_* from env).
    const originalLog = console.log;
    console.log = () => {};
    try {
        await require('../../src/migrations/upgrade')();
        await require('../../src/migrations/reconcile_v3')();
    } finally {
        console.log = originalLog;
    }
};
