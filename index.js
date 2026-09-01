require('dotenv').config({ path: __dirname + '/.env' });
const express = require('express');
const http = require('http');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const db = require('./src/models');
const { initSocket } = require('./src/socket');
const jwt = require('jsonwebtoken');

const authRoutes = require('./src/routes/auth');
const identityRoutes = require('./src/routes/identity');
const professionalRoutes = require('./src/routes/professional');
const professionalVerificationRoutes = require('./src/routes/professionalVerification');
const vehicleRoutes = require('./src/routes/vehicle');
const beneficiaryLinkRoutes = require('./src/routes/beneficiaryLink');
const medicalRecordRoutes = require('./src/routes/medicalRecord');
const serviceRoutes = require('./src/routes/service');
const planRoutes = require('./src/routes/plan');
const subscriptionRoutes = require('./src/routes/subscription');
const medicalRequestRoutes = require('./src/routes/medicalRequest');
const assignmentRoutes = require('./src/routes/assignment');
const medicalCaseRoutes = require('./src/routes/medicalCase');
const prescriptionRoutes = require('./src/routes/prescription');
const attachmentRoutes = require('./src/routes/attachment');
const paymentRoutes = require('./src/routes/payment');
const qrConfirmationRoutes = require('./src/routes/qrConfirmation');
const agentLocationRoutes = require('./src/routes/agentLocation');
const userRoutes = require('./src/routes/user');
const roleRoutes = require('./src/routes/role');
const dependentRoutes = require('./src/routes/dependent');
const appointmentRoutes = require('./src/routes/appointment');
const recommendationRoutes = require('./src/routes/recommendation');
const onboardingRoutes = require('./src/routes/onboarding');
const dashboardRoutes = require('./src/routes/dashboard');
const sinistreRoutes = require('./src/routes/sinistre');
const notificationRoutes = require('./src/routes/notifications');

const app = express();
const server = http.createServer(app);
const io = initSocket(server);
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1);

const fs = require('fs');
['uploads', 'uploads/profils', 'uploads/documents', 'uploads/vehicules'].forEach(dir => {
  const p = path.join(__dirname, dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

app.use(helmet());

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Trop de requêtes. Veuillez réessayer plus tard.' },
});
app.use(globalLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.' },
});

const cors = require('cors');
const { allowedOrigins, isOriginAllowed } = require('./src/config/cors');
if (!allowedOrigins.length) {
  console.error('ATTENTION: FRONTEND_URL n\'est pas défini. CORS bloqué en production.');
}
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || isOriginAllowed(origin)) return callback(null, true);
    console.warn(`[CORS] Origine refusée: ${origin}`);
    return callback(new Error('Origine non autorisée par CORS.'));
  },
  credentials: true,
}));

const uploadsAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentification requise.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    return res.status(401).json({ message: 'Token invalide.' });
  }
};

app.use('/uploads', uploadsAuth, (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  res.header('Access-Control-Allow-Methods', 'GET');
  next();
}, express.static(path.join(__dirname, 'uploads')));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/identity', identityRoutes);
app.use('/api/professional', professionalRoutes);
app.use('/api/professional-verifications', professionalVerificationRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/beneficiary-links', beneficiaryLinkRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/medical-requests', medicalRequestRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/medical-cases', medicalCaseRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/attachments', attachmentRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/qr-confirmations', qrConfirmationRoutes);
app.use('/api/agent-locations', agentLocationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/dependents', dependentRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/sinistres', sinistreRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/geo', require('./src/routes/geo'));

app.get('/', (req, res) => {
  res.json({ message: 'Bienvenue sur Medconnect API' });
});

const errorHandler = require('./src/middleware/errorHandler');
app.use(errorHandler);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ Serveur démarré sur ${PORT}`);
});

const demarrer = async (retries = 5) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`Tentative de connexion à la base de données (${attempt}/${retries})...`);
      await db.sequelize.authenticate();
      console.log('✓ Connexion à la base de données établie');
      break;
    } catch (err) {
      console.error(`Échec connexion DB (tentative ${attempt})`);
      if (attempt < retries) {
        const delay = attempt * 5000;
        console.log(`Nouvelle tentative dans ${delay / 1000}s...`);
        await new Promise(r => setTimeout(r, delay));
      } else {
        console.error('Toutes les tentatives de connexion DB ont échoué. Le serveur continue sans base de données.');
        return;
      }
    }
  }

  try {
    try {
      await db.sequelize.sync();
      console.log('✓ Base de données synchronisée');
    } catch (syncErr) {
      console.error('⚠ sync() a échoué.');
    }

    await db.initialiserRoles();
    console.log('✓ Rôles initialisés');

    await require('./src/seeders/seed-admin')();
    await require('./src/seeders/seed-geo')();

    const startAppointmentScheduler = require('./src/scheduler');
    startAppointmentScheduler();
    console.log('✓ Scheduler démarré');
  } catch (err) {
    console.error('Erreur de démarrage');
  }
};

demarrer();
