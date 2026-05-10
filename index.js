require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const passport = require('passport');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const ejsLayouts = require('express-ejs-layouts');

// Conectar ao MongoDB (mesmo do bot)
if (mongoose.connection.readyState === 0) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('Dashboard: MongoDB conectado'))
    .catch((err) => console.error('Dashboard: MongoDB erro', err.message));
}

// Passport strategy
require('./middleware/passportStrategy');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(ejsLayouts);
app.set('layout', 'layout');
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net", "cdnjs.cloudflare.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net", "cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "cdn.discordapp.com", "i.imgur.com", "*"],
      connectSrc: ["'self'"],
    },
  },
}));

app.use(cors({ origin: process.env.DASHBOARD_ORIGIN || false, credentials: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'baliz-dashboard-secret',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    collectionName: 'dashboardSessions',
    ttl: 7 * 24 * 60 * 60, // 7 dias
  }),
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));

app.use(passport.initialize());
app.use(passport.session());

// Disponibilizar user nas views
app.use((req, res, next) => {
  res.locals.user = req.user || null;
  next();
});

// Rotas
app.use('/auth', require('./routes/auth'));
app.use('/api/config', require('./routes/config'));
app.use('/api/products', require('./routes/products'));
app.use('/api/coupons', require('./routes/coupons'));
app.use('/api/faqs', require('./routes/faqs'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/tickets', require('./routes/tickets'));
app.use('/api/orders', require('./routes/orders'));

// Rotas de views (SSR)
const { requireAuth } = require('./middleware/auth');

app.get('/', (req, res) => {
  if (req.isAuthenticated()) return res.redirect('/dashboard');
  res.render('login');
});

app.get('/dashboard', requireAuth, async (req, res) => {
  res.render('dashboard', { page: 'dashboard' });
});

app.get('/dashboard/config', requireAuth, (req, res) => res.render('config', { page: 'config' }));
app.get('/dashboard/products', requireAuth, (req, res) => res.render('products', { page: 'products' }));
app.get('/dashboard/products/new', requireAuth, (req, res) => res.render('products-edit', { produto: null, page: 'products' }));
app.get('/dashboard/products/:id/edit', requireAuth, async (req, res) => {
  const Product = require('../src/models/Product');
  const produto = await Product.findById(req.params.id).lean();
  if (!produto) return res.redirect('/dashboard/products');
  res.render('products-edit', { produto, page: 'products' });
});
app.get('/dashboard/coupons', requireAuth, (req, res) => res.render('coupons', { page: 'coupons' }));
app.get('/dashboard/faqs', requireAuth, (req, res) => res.render('faqs', { page: 'faqs' }));
app.get('/dashboard/stats', requireAuth, (req, res) => res.render('stats', { page: 'stats' }));
app.get('/dashboard/tickets', requireAuth, (req, res) => res.render('tickets', { page: 'tickets' }));
app.get('/dashboard/orders', requireAuth, (req, res) => res.render('orders', { page: 'orders' }));

// 404
app.use((req, res) => res.status(404).redirect('/dashboard'));

const PORT = process.env.DASHBOARD_PORT || 4000;
app.listen(PORT, () => console.log(`Dashboard rodando em http://localhost:${PORT}`));

module.exports = app;
