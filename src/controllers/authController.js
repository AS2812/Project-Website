const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');

const buildToken = (user) => jwt.sign({
  customer_id: user.customer_id,
  email: user.email,
  fname: user.fname,
  lname: user.lname
}, process.env.JWT_SECRET, { expiresIn: '7d' });

const setAuthCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
};

const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { fname, lname, email, password, address, phone } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();

  try {
    await poolConnect;
    const existing = await pool.request()
      .input('email', sql.VarChar(50), emailNorm)
      .query('SELECT customer_id FROM customer WHERE email = @email');

    if (existing.recordset.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const hashed = await bcrypt.hash(password, 10);

    const insertCustomer = await pool.request()
      .input('fname', sql.VarChar(20), fname)
      .input('lname', sql.VarChar(20), lname)
      .input('email', sql.VarChar(50), emailNorm)
      .input('passwordd', sql.VarChar(200), hashed)
      .input('address', sql.NVarChar(sql.MAX), address)
      .input('phone', sql.Char(11), phone || null)
      .query(`
        INSERT INTO customer (fname, lname, email, passwordd, address, phone)
        OUTPUT INSERTED.customer_id, INSERTED.fname, INSERTED.lname, INSERTED.email, INSERTED.address, INSERTED.phone
        VALUES (@fname, @lname, @email, @passwordd, @address, @phone)
      `);

    const user = insertCustomer.recordset[0];

    // Ensure a cart row exists
    await pool.request()
      .input('cid', sql.Int, user.customer_id)
      .query('INSERT INTO cart (customer_id, total_price) VALUES (@cid, 0)');

    const token = buildToken(user);
    setAuthCookie(res, token);

    return res.json({ user, token });
  } catch (err) {
    console.error('Register error', err);
    return res.status(500).json({ error: 'Unable to register' });
  }
};

const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { email, password } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();

  try {
    await poolConnect;
    const userResult = await pool.request()
      .input('email', sql.VarChar(50), emailNorm)
      .query('SELECT TOP 1 * FROM customer WHERE email = @email');

    const user = userResult.recordset[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordd);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = buildToken(user);
    setAuthCookie(res, token);
    delete user.passwordd;

    return res.json({ user, token });
  } catch (err) {
    console.error('Login error', err);
    return res.status(500).json({ error: 'Unable to login' });
  }
};

const me = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  try {
    await poolConnect;
    const userResult = await pool.request()
      .input('cid', sql.Int, req.user.customer_id)
      .query('SELECT customer_id, fname, lname, email, address, phone FROM customer WHERE customer_id = @cid');
    if (!userResult.recordset.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user: userResult.recordset[0] });
  } catch (err) {
    console.error('Me error', err);
    return res.status(500).json({ error: 'Unable to fetch profile' });
  }
};

const logout = (req, res) => {
  res.clearCookie('token');
  return res.json({ message: 'Logged out' });
};

module.exports = { register, login, me, logout };
