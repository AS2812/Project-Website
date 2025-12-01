const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');

const list = async (req, res) => {
  try {
    await poolConnect;
    const result = await pool.request()
      .query(`
        SELECT p.product_id, p.product_name, p.price, p.quantity, c.category_name, p.category_id
        FROM product p
        JOIN category c ON p.category_id = c.category_id
        ORDER BY p.product_id DESC
      `);
    res.json({ products: result.recordset });
  } catch (err) {
    console.error('List products error', err);
    res.status(500).json({ error: 'Unable to load products' });
  }
};

const getOne = async (req, res) => {
  const { id } = req.params;
  try {
    await poolConnect;
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT p.product_id, p.product_name, p.price, p.quantity, c.category_name, p.category_id
        FROM product p
        JOIN category c ON p.category_id = c.category_id
        WHERE p.product_id = @id
      `);
    const product = result.recordset[0];
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ product });
  } catch (err) {
    console.error('Get product error', err);
    res.status(500).json({ error: 'Unable to load product' });
  }
};

const create = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { product_name, category_id, price, quantity } = req.body;
  try {
    await poolConnect;
    const insert = await pool.request()
      .input('name', sql.VarChar(50), product_name)
      .input('cat', sql.Int, category_id)
      .input('price', sql.Decimal(10, 2), price)
      .input('qty', sql.Int, quantity)
      .query(`
        INSERT INTO product (product_name, category_id, price, quantity)
        OUTPUT INSERTED.product_id, INSERTED.product_name, INSERTED.category_id, INSERTED.price, INSERTED.quantity
        VALUES (@name, @cat, @price, @qty)
      `);
    res.status(201).json({ product: insert.recordset[0] });
  } catch (err) {
    console.error('Create product error', err);
    res.status(500).json({ error: 'Unable to create product' });
  }
};

const update = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { id } = req.params;
  const { product_name, category_id, price, quantity } = req.body;
  try {
    await poolConnect;
    const updateResult = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar(50), product_name)
      .input('cat', sql.Int, category_id)
      .input('price', sql.Decimal(10, 2), price)
      .input('qty', sql.Int, quantity)
      .query(`
        UPDATE product
        SET product_name = @name,
            category_id = @cat,
            price = @price,
            quantity = @qty
        WHERE product_id = @id;
        SELECT product_id, product_name, category_id, price, quantity FROM product WHERE product_id = @id;
      `);
    if (!updateResult.recordset.length) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ product: updateResult.recordset[0] });
  } catch (err) {
    console.error('Update product error', err);
    res.status(500).json({ error: 'Unable to update product' });
  }
};

const remove = async (req, res) => {
  const { id } = req.params;
  try {
    await poolConnect;
    const deletion = await pool.request()
      .input('id', sql.Int, id)
      .query('DELETE FROM product WHERE product_id = @id');
    if (deletion.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json({ message: 'Product deleted' });
  } catch (err) {
    console.error('Delete product error', err);
    res.status(500).json({ error: 'Unable to delete product' });
  }
};

module.exports = { list, getOne, create, update, remove };
