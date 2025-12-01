const { validationResult } = require('express-validator');
const { pool, sql, poolConnect } = require('../utils/db');
const { ensureCart } = require('./cartController');

const checkout = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { shipping_add, payment_method } = req.body;
  const customerId = req.user.customer_id;

  try {
    let shippingAddress = shipping_add;
    if (!shippingAddress) {
      const addressResult = await pool.request()
        .input('cid', sql.Int, customerId)
        .query('SELECT address FROM customer WHERE customer_id = @cid');
      shippingAddress = addressResult.recordset[0]?.address || null;
    }

    const cart = await ensureCart(customerId);
    const cartItemsResult = await pool.request()
      .input('cartId', sql.Int, cart.cart_id)
      .query(`
        SELECT ci.cart_item_id, ci.product_id, ci.quantity, p.price, p.quantity AS stock
        FROM cart_item ci
        JOIN product p ON p.product_id = ci.product_id
        WHERE ci.cart_id = @cartId
      `);

    const cartItems = cartItemsResult.recordset;
    if (!cartItems.length) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const orderInsert = await new sql.Request(transaction)
        .input('cid', sql.Int, customerId)
        .input('shipping', sql.NVarChar(sql.MAX), shippingAddress || null)
        .query(`
          INSERT INTO orders (customer_id, shipping_add, total_amount)
          OUTPUT INSERTED.order_id, INSERTED.order_date
          VALUES (@cid, @shipping, 0)
        `);

      const orderId = orderInsert.recordset[0].order_id;

      for (const item of cartItems) {
        // verify stock in transaction
        const stockCheck = await new sql.Request(transaction)
          .input('pid', sql.Int, item.product_id)
          .query('SELECT quantity, price FROM product WHERE product_id = @pid');

        const productRow = stockCheck.recordset[0];
        if (!productRow || productRow.quantity < item.quantity) {
          throw new Error('Insufficient stock for a product in cart');
        }

        const price = productRow.price;
        const subtotal = Number(price) * item.quantity;

        await new sql.Request(transaction)
          .input('orderId', sql.Int, orderId)
          .input('pid', sql.Int, item.product_id)
          .input('qty', sql.Int, item.quantity)
          .input('price', sql.Decimal(10, 2), price)
          .input('subtotal', sql.Decimal(10, 2), subtotal)
          .query(`
            INSERT INTO order_item (order_id, product_id, quantity, unit_price, subtotal)
            VALUES (@orderId, @pid, @qty, @price, @subtotal)
          `);
      }

      // Update total
      await new sql.Request(transaction)
        .input('orderId', sql.Int, orderId)
        .query(`
          UPDATE orders
          SET total_amount = (SELECT SUM(subtotal) FROM order_item WHERE order_id = @orderId)
          WHERE order_id = @orderId
        `);

      // Optional payment record
      if (payment_method) {
        await new sql.Request(transaction)
          .input('orderId', sql.Int, orderId)
          .input('method', sql.VarChar(10), payment_method)
          .input('amount', sql.Decimal(10, 2), cartItems.reduce((t, i) => t + Number(i.price) * i.quantity, 0))
          .query('INSERT INTO payment (order_id, payment_method, amount) VALUES (@orderId, @method, @amount)');
      }

      // Clear cart
      await new sql.Request(transaction)
        .input('cartId', sql.Int, cart.cart_id)
        .query('DELETE FROM cart_item WHERE cart_id = @cartId; UPDATE cart SET total_price = 0 WHERE cart_id = @cartId;');

      await transaction.commit();

      const itemsWithNames = await pool.request()
        .input('orderId', sql.Int, orderId)
        .query(`
          SELECT oi.order_item_id, oi.product_id, oi.quantity, oi.unit_price, oi.subtotal, p.product_name
          FROM order_item oi
          JOIN product p ON p.product_id = oi.product_id
          WHERE oi.order_id = @orderId
        `);

      const order = {
        order_id: orderId,
        order_date: orderInsert.recordset[0].order_date,
        shipping_add: shippingAddress || null,
        total_amount: itemsWithNames.recordset.reduce((acc, r) => acc + Number(r.subtotal), 0),
        items: itemsWithNames.recordset
      };

      return res.status(201).json({ order });
    } catch (err) {
      await transaction.rollback();
      console.error('Checkout rollback', err);
      return res.status(400).json({ error: err.message || 'Checkout failed' });
    }
  } catch (err) {
    console.error('Checkout error', err);
    return res.status(500).json({ error: 'Unable to checkout' });
  }
};

const listOrders = async (req, res) => {
  try {
    await poolConnect;
    const ordersResult = await pool.request()
      .input('cid', sql.Int, req.user.customer_id)
      .query(`
        SELECT order_id, order_date, shipping_add, total_amount
        FROM orders
        WHERE customer_id = @cid
        ORDER BY order_date DESC, order_id DESC
      `);

    const orderIds = ordersResult.recordset.map(o => o.order_id);
    let items = [];
    if (orderIds.length) {
      const reqWithIds = pool.request();
      const placeholders = orderIds.map((id, idx) => {
        const name = `id${idx}`;
        reqWithIds.input(name, sql.Int, id);
        return `@${name}`;
      });
      const query = `
        SELECT oi.order_id, oi.order_item_id, oi.product_id, oi.quantity, oi.unit_price, oi.subtotal, p.product_name
        FROM order_item oi
        JOIN product p ON p.product_id = oi.product_id
        WHERE oi.order_id IN (${placeholders.join(',')})
      `;
      items = (await reqWithIds.query(query)).recordset;
    }

    const grouped = ordersResult.recordset.map(order => ({
      ...order,
      items: items.filter(i => i.order_id === order.order_id)
    }));

    return res.json({ orders: grouped });
  } catch (err) {
    console.error('List orders error', err);
    return res.status(500).json({ error: 'Unable to load orders' });
  }
};

const getOrder = async (req, res) => {
  const { id } = req.params;
  try {
    await poolConnect;
    const orderResult = await pool.request()
      .input('id', sql.Int, id)
      .input('cid', sql.Int, req.user.customer_id)
      .query(`
        SELECT order_id, order_date, shipping_add, total_amount
        FROM orders WHERE order_id = @id AND customer_id = @cid
      `);
    const order = orderResult.recordset[0];
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const items = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT oi.order_item_id, oi.product_id, oi.quantity, oi.unit_price, oi.subtotal, p.product_name
        FROM order_item oi
        JOIN product p ON p.product_id = oi.product_id
        WHERE oi.order_id = @id
      `);
    order.items = items.recordset;
    return res.json({ order });
  } catch (err) {
    console.error('Get order error', err);
    return res.status(500).json({ error: 'Unable to load order' });
  }
};

module.exports = { checkout, listOrders, getOrder };
