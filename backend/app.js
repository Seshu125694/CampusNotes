const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const env = require('./config/env');
const db = require('./config/db');
const { seedIfEmpty } = require('./services/seedService');
const { validateStorageConfiguration } = require('./services/storageService');
const { enforceUnpaidSubscriptionHolds } = require('./controllers/authController');
const { getMaintenanceStatus } = require('./services/standingService');
const { getAutoMaintenanceStatus, startAutoMaintenanceScheduler } = require('./services/maintenanceService');
const { apiLimiter } = require('./middleware/rateLimit');
const authRoutes = require('./routes/authRoutes');
const notesRoutes = require('./routes/notesRoutes');
const adminRoutes = require('./routes/adminRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: process.env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
  })
);
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
const defaultAllowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:5000',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5000',
  'https://localhost',
  'capacitor://localhost',
  'https://seshu6159-rh1i.onrender.com',
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (defaultAllowedOrigins.has(origin) || env.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (env.nodeEnv !== 'production') {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Razorpay-Signature'],
  })
);
app.use(
  express.json({
    limit: '2mb',
    verify(req, _res, buf) {
      if (req.originalUrl && req.originalUrl.includes('/razorpay/webhook')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true }));

app.use('/api', (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
}, apiLimiter);

let healthCache = { data: null, expiresAt: 0 };

app.get('/api/health', async (_req, res) => {
  try {
    await db.initDatabase();
    const dbInfo = db.getDatabaseInfo();
    const now = Date.now();
    let maintenance = { enabled: false, message: '' };
    let autoMaintenance = {
      enabled: true,
      scheduleType: 'monthly_window',
      windowStartDay: 1,
      windowEndDay: 4,
      durationMinutes: 20,
      scheduleLabel: 'Monthly 1–4 (20 min)',
    };
    if (healthCache.data && healthCache.expiresAt > now) {
      maintenance = healthCache.data.maintenance;
      autoMaintenance = healthCache.data.autoMaintenance;
    } else {
      try {
        const [m, am] = await Promise.all([
          getMaintenanceStatus(),
          getAutoMaintenanceStatus(),
        ]);
        maintenance = m;
        autoMaintenance = am;
        healthCache = { data: { maintenance, autoMaintenance }, expiresAt: now + 15000 };
      } catch {
        // Keep health check fast and non-blocking even if settings query is slow
      }
    }
    res.json({
      status: 'ok',
      service: 'campusnotes-api',
      database: dbInfo.client,
      databaseInfo: dbInfo,
      maintenance,
      autoMaintenance,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

app.use('/api/admin/maintenance', (_req, res, next) => {
  res.on('finish', () => {
    healthCache = { data: null, expiresAt: 0 };
  });
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

const frontendDist = path.resolve(__dirname, '..', 'frontend', 'dist');
const frontendIndex = path.join(frontendDist, 'index.html');
app.use(express.static(frontendDist));
app.get(/^(?!\/api).*/, (_req, res, next) => {
  if (fs.existsSync(frontendIndex)) {
    const privateRoutes = ['/dashboard', '/profile', '/admin', '/upload'];
    if (privateRoutes.includes(_req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    const isFrontendRoute = [
      '/',
      '/community',
      '/tools',
      '/plans',
      '/auth',
      '/upload',
      '/dashboard',
      '/profile',
      '/admin',
    ].includes(_req.path) || /^\/notes\/[^/]+\/?$/.test(_req.path);
    return res.status(isFrontendRoute ? 200 : 404).sendFile(frontendIndex);
  }
  return next();
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File size exceeds the 20 MB limit' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Request failed' });
  }
  return res.status(404).json({ error: 'Endpoint not found' });
});

async function prepareApp() {
  validateStorageConfiguration();
  await seedIfEmpty();
  await enforceUnpaidSubscriptionHolds();
  startAutoMaintenanceScheduler();
  return app;
}

module.exports = { app, prepareApp };
