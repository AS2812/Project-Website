// src/utils/db.js
const sql = require('mssql');
require('dotenv').config();

const sqlConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || 'OnlineStore',
  port: Number(process.env.DB_PORT) || 1433,

  options: {
    // For local dev with default/self-signed certificates:
    encrypt: false,                  // disable TLS encryption
    trustServerCertificate: true    // accept self‑signed/untrusted certs
  },

  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

const pool = new sql.ConnectionPool(sqlConfig);
const poolConnect = pool.connect()
  .then(() => {
    console.log('✅ SQL Server: Connected successfully');
  })
  .catch(err => {
    console.error('❌ SQL Server connection error:', err);
    process.exit(1);
  });

module.exports = {
  sql,
  pool,
  poolConnect
};
