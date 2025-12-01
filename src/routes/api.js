const express = require('express');
const { body, param } = require('express-validator');
const { register, login, me, logout } = require('../controllers/authController');
const { list: listCategories, create: createCategory, update: updateCategory, remove: removeCategory } = require('../controllers/categoryController');
const { list: listProducts, getOne: getProduct, create: createProduct, update: updateProduct, remove: removeProduct } = require('../controllers/productController');
const { getCart, addToCart, updateCartItem, removeCartItem } = require('../controllers/cartController');
const { checkout, listOrders, getOrder } = require('../controllers/orderController');
const { getProfile, updateProfile } = require('../controllers/customerController');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// Auth
const passwordRule = body('password')
  .matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/)
  .withMessage('Password must be at least 8 characters and include letters and numbers.');

router.post('/auth/register', [
  body('fname').trim().isLength({ min: 1, max: 20 }),
  body('lname').trim().isLength({ min: 1, max: 20 }),
  body('email').isEmail().normalizeEmail(),
  passwordRule,
  body('address').trim().notEmpty(),
  body('phone').optional({ checkFalsy: true }).matches(/^[0-9]{7,11}$/).withMessage('Phone must be 7-11 digits.')
], register);

router.post('/auth/login', [
  body('email').isEmail().normalizeEmail(),
  passwordRule
], login);

router.get('/auth/me', authRequired, me);
router.post('/auth/logout', authRequired, logout);

// Categories
router.get('/categories', listCategories);
router.post('/categories', [
  body('category_name').isLength({ min: 1, max: 20 })
], createCategory);
router.put('/categories/:id', [
  param('id').isInt(),
  body('category_name').isLength({ min: 1, max: 20 })
], updateCategory);
router.delete('/categories/:id', [
  param('id').isInt()
], removeCategory);

// Products
router.get('/products', listProducts);
router.get('/products/:id', [param('id').isInt()], getProduct);
router.post('/products', [
  body('product_name').isLength({ min: 1, max: 50 }),
  body('category_id').isInt(),
  body('price').isFloat({ gt: 0 }),
  body('quantity').isInt({ gt: 0 })
], createProduct);
router.put('/products/:id', [
  param('id').isInt(),
  body('product_name').isLength({ min: 1, max: 50 }),
  body('category_id').isInt(),
  body('price').isFloat({ gt: 0 }),
  body('quantity').isInt({ gt: 0 })
], updateProduct);
router.delete('/products/:id', [param('id').isInt()], removeProduct);

// Cart
router.get('/cart', authRequired, getCart);
router.post('/cart', [
  authRequired,
  body('product_id').isInt(),
  body('quantity').isInt({ gt: 0 })
], addToCart);
router.patch('/cart/:itemId', [
  authRequired,
  param('itemId').isInt(),
  body('quantity').isInt({ min: 0 })
], updateCartItem);
router.delete('/cart/:itemId', [
  authRequired,
  param('itemId').isInt()
], removeCartItem);

// Orders
router.post('/orders/checkout', [
  authRequired,
  body('shipping_add').optional().isLength({ min: 0, max: 500 }),
  body('payment_method').optional().isIn(['cash', 'visa'])
], checkout);
router.get('/orders', authRequired, listOrders);
router.get('/orders/:id', [authRequired, param('id').isInt()], getOrder);

// Profile
router.get('/profile', authRequired, getProfile);
router.put('/profile', [
  authRequired,
  body('fname').isLength({ min: 1, max: 20 }),
  body('lname').isLength({ min: 1, max: 20 }),
  body('address').notEmpty(),
  body('phone').optional().isLength({ min: 7, max: 11 })
], updateProfile);

module.exports = router;
