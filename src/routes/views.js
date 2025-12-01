const express = require('express');
const router = express.Router();
const { pool, sql, poolConnect } = require('../utils/db');

const ensureLoggedIn = (req, res, next) => {
  if (!req.user) {
    return res.redirect('/account');
  }
  next();
};

router.get('/', async (req, res) => {
  try {
    await poolConnect;
    const categories = await pool.request()
      .query('SELECT category_id, category_name FROM category ORDER BY category_name');
    const featured = await pool.request()
      .query(`
        SELECT TOP 8 product_id, product_name, price, quantity, category_id
        FROM product
        ORDER BY product_id DESC
      `);
    res.render('home', {
      title: 'Aura | Home',
      categories: categories.recordset,
      featured: featured.recordset
    });
  } catch (err) {
    console.error('Render home error', err);
    res.status(500).send('Unable to load homepage');
  }
});

router.get('/products', async (req, res) => {
  try {
    await poolConnect;
    const categories = await pool.request()
      .query('SELECT category_id, category_name FROM category ORDER BY category_name');

    const request = pool.request();
    let query = `
      SELECT p.product_id, p.product_name, p.price, p.quantity, c.category_name, p.category_id
      FROM product p
      JOIN category c ON p.category_id = c.category_id
    `;
    if (req.query.category) {
      query += ' WHERE p.category_id = @catId';
      request.input('catId', sql.Int, req.query.category);
    }
    query += ' ORDER BY p.product_id DESC';

    const products = await request.query(query);
    res.render('products', {
      title: 'Products',
      products: products.recordset,
      categories: categories.recordset,
      activeCategory: req.query.category || ''
    });
  } catch (err) {
    console.error('Render products error', err);
    res.status(500).send('Unable to load products');
  }
});

router.get('/products/:id', async (req, res) => {
  try {
    await poolConnect;
    const product = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(`
        SELECT p.product_id, p.product_name, p.price, p.quantity, c.category_name
        FROM product p
        JOIN category c ON p.category_id = c.category_id
        WHERE p.product_id = @id
      `);
    const item = product.recordset[0];
    if (!item) {
      return res.status(404).render('404', { title: 'Not found' });
    }
    res.render('product', { title: item.product_name, product: item });
  } catch (err) {
    console.error('Render product error', err);
    res.status(500).send('Unable to load product');
  }
});

router.get('/account', (req, res) => {
  res.render('account', { title: 'Account' });
});

router.get('/cart', ensureLoggedIn, (req, res) => {
  res.render('cart', { title: 'Your Cart' });
});

router.get('/orders', ensureLoggedIn, async (req, res) => {
  try {
    await poolConnect;
    const orders = await pool.request()
      .input('cid', sql.Int, req.user.customer_id)
      .query(`
        SELECT order_id, order_date, shipping_add, total_amount
        FROM orders
        WHERE customer_id = @cid
        ORDER BY order_date DESC, order_id DESC
      `);
    res.render('orders', { title: 'Order History', orders: orders.recordset });
  } catch (err) {
    console.error('Render orders error', err);
    res.status(500).send('Unable to load orders');
  }
});

module.exports = router;
