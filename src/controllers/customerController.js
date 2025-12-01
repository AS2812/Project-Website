const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');

const getProfile = async (req, res) => {
  try {
    await poolConnect;
    const result = await pool.request()
      .input('cid', sql.Int, req.user.customer_id)
      .query('SELECT customer_id, fname, lname, email, address, phone FROM customer WHERE customer_id = @cid');
    if (!result.recordset.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ user: result.recordset[0] });
  } catch (err) {
    console.error('Get profile error', err);
    res.status(500).json({ error: 'Unable to load profile' });
  }
};

const updateProfile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { fname, lname, address, phone } = req.body;
  try {
    await poolConnect;
    await pool.request()
      .input('cid', sql.Int, req.user.customer_id)
      .input('fname', sql.VarChar(20), fname)
      .input('lname', sql.VarChar(20), lname)
      .input('address', sql.NVarChar(sql.MAX), address)
      .input('phone', sql.Char(11), phone || null)
      .query(`
        UPDATE customer
        SET fname = @fname,
            lname = @lname,
            address = @address,
            phone = @phone
        WHERE customer_id = @cid
      `);

    return getProfile(req, res);
  } catch (err) {
    console.error('Update profile error', err);
    res.status(500).json({ error: 'Unable to update profile' });
  }
};

module.exports = { getProfile, updateProfile };
