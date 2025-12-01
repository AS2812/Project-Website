require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { poolConnect } = require('./utils/db');

const apiRoutes = require('./routes/api');
const viewRoutes = require('./routes/views');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Attach user to request/locals if a token is present
app.use((req, res, next) => {
  const headerToken = req.headers.authorization && req.headers.authorization.split(' ')[0] === 'Bearer'
    ? req.headers.authorization.split(' ')[1]
    : null;
  const token = req.cookies?.token || headerToken;
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = decoded;
      res.locals.user = decoded;
    } catch (err) {
      // Ignore bad tokens; user stays unauthenticated
    }
  }
  next();
});

app.use('/', viewRoutes);
app.use('/api', apiRoutes);

// Basic health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Not found handler
app.use((req, res) => {
  res.status(404);
  if (req.accepts('html')) {
    return res.render('404', { title: 'Page Not Found' });
  }
  return res.json({ error: 'Not found' });
});

// Generic error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error', err);
  res.status(500).json({ error: 'Something went wrong' });
});

const port = process.env.PORT || 3000;
poolConnect.then(() => {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}).catch(err => {
  console.error('Failed to start server:', err);
});
