const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');

const ensureCart = async (customerId) => {
  await poolConnect;
  const existing = await pool.request()
    .input('cid', sql.Int, customerId)
    .query('SELECT TOP 1 cart_id, total_price FROM cart WHERE customer_id = @cid');
  if (existing.recordset.length) {
    return existing.recordset[0];
  }
  const created = await pool.request()
    .input('cid', sql.Int, customerId)
    .query('INSERT INTO cart (customer_id, total_price) OUTPUT INSERTED.cart_id, INSERTED.total_price VALUES (@cid, 0)');
  return created.recordset[0];
};

const getCart = async (req, res) => {
  try {
    const cart = await ensureCart(req.user.customer_id);
    const itemsResult = await pool.request()
      .input('cartId', sql.Int, cart.cart_id)
      .query(`
        SELECT ci.cart_item_id, ci.product_id, ci.quantity,
               p.product_name, p.price, p.quantity AS stock,
               (ci.quantity * p.price) AS subtotal
        FROM cart_item ci
        JOIN product p ON p.product_id = ci.product_id
        WHERE ci.cart_id = @cartId
      `);

    const total = itemsResult.recordset.reduce((acc, item) => acc + Number(item.subtotal), 0);
    res.json({ cart: { ...cart, total_price: total, items: itemsResult.recordset } });
  } catch (err) {
    console.error('Get cart error', err);
    res.status(500).json({ error: 'Unable to load cart' });
  }
};

const addToCart = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { product_id, quantity } = req.body;

  try {
    const cart = await ensureCart(req.user.customer_id);

    const productResult = await pool.request()
      .input('pid', sql.Int, product_id)
      .query('SELECT product_id, price, quantity FROM product WHERE product_id = @pid');
    const product = productResult.recordset[0];
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    if (product.quantity < quantity) {
      return res.status(400).json({ error: 'Insufficient stock' });
    }

    const existing = await pool.request()
      .input('cartId', sql.Int, cart.cart_id)
      .input('pid', sql.Int, product_id)
      .query('SELECT cart_item_id, quantity FROM cart_item WHERE cart_id = @cartId AND product_id = @pid');

    if (existing.recordset.length) {
      const newQty = existing.recordset[0].quantity + quantity;
      if (newQty > product.quantity) {
        return res.status(400).json({ error: 'Not enough stock for requested quantity' });
      }
      await pool.request()
        .input('qty', sql.Int, newQty)
        .input('id', sql.Int, existing.recordset[0].cart_item_id)
        .query('UPDATE cart_item SET quantity = @qty WHERE cart_item_id = @id');
    } else {
      await pool.request()
        .input('cartId', sql.Int, cart.cart_id)
        .input('pid', sql.Int, product_id)
        .input('qty', sql.Int, quantity)
        .query('INSERT INTO cart_item (cart_id, product_id, quantity) VALUES (@cartId, @pid, @qty)');
    }

    return getCart(req, res);
  } catch (err) {
    console.error('Add to cart error', err);
    res.status(500).json({ error: 'Unable to add to cart' });
  }
};

const updateCartItem = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { itemId } = req.params;
  const { quantity } = req.body;
  try {
    const cart = await ensureCart(req.user.customer_id);
    const itemResult = await pool.request()
      .input('id', sql.Int, itemId)
      .input('cartId', sql.Int, cart.cart_id)
      .query(`
        SELECT ci.cart_item_id, ci.product_id, ci.quantity, p.quantity AS stock
        FROM cart_item ci
        JOIN product p ON p.product_id = ci.product_id
        WHERE ci.cart_item_id = @id AND ci.cart_id = @cartId
      `);
    const item = itemResult.recordset[0];
    if (!item) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    if (quantity <= 0) {
      await pool.request()
        .input('id', sql.Int, item.cart_item_id)
        .query('DELETE FROM cart_item WHERE cart_item_id = @id');
    } else {
      if (quantity > item.stock) {
        return res.status(400).json({ error: 'Insufficient stock' });
      }
      await pool.request()
        .input('qty', sql.Int, quantity)
        .input('id', sql.Int, item.cart_item_id)
        .query('UPDATE cart_item SET quantity = @qty WHERE cart_item_id = @id');
    }

    return getCart(req, res);
  } catch (err) {
    console.error('Update cart item error', err);
    res.status(500).json({ error: 'Unable to update cart item' });
  }
};

const removeCartItem = async (req, res) => {
  const { itemId } = req.params;
  try {
    const cart = await ensureCart(req.user.customer_id);
    await pool.request()
      .input('id', sql.Int, itemId)
      .input('cartId', sql.Int, cart.cart_id)
      .query('DELETE FROM cart_item WHERE cart_item_id = @id AND cart_id = @cartId');
    return getCart(req, res);
  } catch (err) {
    console.error('Remove cart item error', err);
    res.status(500).json({ error: 'Unable to remove cart item' });
  }
};

module.exports = { getCart, addToCart, updateCartItem, removeCartItem, ensureCart };
