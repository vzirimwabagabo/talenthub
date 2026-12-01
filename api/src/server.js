// src/server.js
// Load environment variables
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { errorHandler } = require('./middlewares/errorHandlerMiddleware');
const languageRoutes = require('./routes/languageRoutes');
const { seedDatabase } = require('./scripts/seedData');

const app = express();

// SECURITY & MIDDLEWARE
app.use(helmet());

app.use(
  cors({
    origin: [
      process.env.CLIENT_URL,
      'https://talent-hub-ui.vercel.app',
      'https://talent-hub-ui.vercel.app/api/v1',
      'http://localhost:5173',
      'http://localhost:5174',
    ].filter(Boolean),
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('tiny'));
app.use(
  '/api/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
  })
);

// DYNAMIC ROUTES - MOUNT WITH BOTH SINGULAR & PLURAL ALIASES
const routesDir = path.join(__dirname, 'routes');
fs.readdirSync(routesDir).forEach((file) => {
  if (file.endsWith('Routes.js')) {
    const route = require(`./routes/${file}`);
    const baseName = file.replace("Routes.js", "").toLowerCase();
    app.use(`/api/v1/${baseName}`, route);
    console.log(`Mounted: /api/v1/${baseName}`);

    // Alias plural / singular versions
    if (baseName.endsWith('s')) {
      const singular = baseName.slice(0, -1);
      app.use(`/api/v1/${singular}`, route);
    } else {
      const plural = `${baseName}s`;
      app.use(`/api/v1/${plural}`, route);
    }
  }
});

let isConnected = false;

function getMongoUri() {
  return process.env.MONGO_URI || process.env.MONGODB_URI || process.env.DATABASE_URL || process.env.MONGO_URL || '';
}

function maskMongoUri(uri) {
  if (!uri) return '(not configured)';

  try {
    const parsed = new URL(uri);
    if (parsed.password) {
      parsed.password = '***';
    }
    return parsed.toString();
  } catch {
    return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');
  }
}

async function connectDB() {
  if (isConnected) return;

  let mongoURI = getMongoUri();

  // If no Mongo URI is provided and we're in development, spin up an in-memory MongoDB
  if (!mongoURI && process.env.NODE_ENV !== 'production') {
    console.warn('⚠️  No Mongo URI configured — starting in-memory MongoDB for development');
    const mongod = await MongoMemoryServer.create();
    mongoURI = mongod.getUri();
  }

  if (!mongoURI) {
    console.error('❌ No Mongo URI configured. Set MONGO_URI, MONGODB_URI, DATABASE_URL, or MONGO_URL.');
    return;
  }

  try {
    await mongoose.connect(mongoURI, {
      dbName: process.env.MONGO_DB_NAME || process.env.DB_NAME || undefined,
      serverSelectionTimeoutMS: 10000,
    });
    isConnected = true;
    console.log(`✅ MongoDB connected to ${maskMongoUri(mongoURI)}`);

    // Auto seed database if empty
    await seedDatabase();
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
  }
}
connectDB().catch(err => console.log(err));

// ROUTES
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/v1/languages', languageRoutes);
app.get('/', async (req, res) => {
  try {
    res.json({ 
      api: "TalentHub API",
      motDuJour: "Connecting talent with opportunity",
      status: "running"
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "Server error" });
  }
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    message: 'TalentHub backend is running!',
  });
});

app.use(errorHandler);
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot ${req.method} ${req.originalUrl}`
  });
});

if (process.env.vercel) {
  console.log("Running on Vercel → exporting app (no listen)");
  module.exports = app;
} else {
  // Local development: Start normal server
  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });

  module.exports = app;
}
