const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');

const list = async (req, res) => {
  try {
    await poolConnect;
    const result = await pool.request()
      .query('SELECT category_id, category_name FROM category ORDER BY category_name');
    res.json({ categories: result.recordset });
  } catch (err) {
    console.error('List categories error', err);
    res.status(500).json({ error: 'Unable to load categories' });
  }
};

const create = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { category_name } = req.body;
  try {
    await poolConnect;
    const insert = await pool.request()
      .input('name', sql.VarChar(20), category_name)
      .query(`
        INSERT INTO category (category_name)
        OUTPUT INSERTED.category_id, INSERTED.category_name
        VALUES (@name)
      `);
    res.status(201).json({ category: insert.recordset[0] });
  } catch (err) {
    console.error('Create category error', err);
    res.status(500).json({ error: 'Unable to create category' });
  }
};

const update = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { id } = req.params;
  const { category_name } = req.body;
  try {
    await poolConnect;
    const updateResult = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar(20), category_name)
      .query(`
        UPDATE category
        SET category_name = @name
        WHERE category_id = @id;
        SELECT category_id, category_name FROM category WHERE category_id = @id;
      `);
    if (!updateResult.recordset.length) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json({ category: updateResult.recordset[0] });
  } catch (err) {
    console.error('Update category error', err);
    res.status(500).json({ error: 'Unable to update category' });
  }
};

const remove = async (req, res) => {
  const { id } = req.params;
  try {
    await poolConnect;
    const deletion = await pool.request()
      .input('id', sql.Int, id)
      .query('DELETE FROM category WHERE category_id = @id');
    if (deletion.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json({ message: 'Category deleted' });
  } catch (err) {
    console.error('Delete category error', err);
    res.status(500).json({ error: 'Unable to delete category' });
  }
};

module.exports = { list, create, update, remove };
