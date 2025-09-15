// Load environment variables first
require('dotenv').config();

// Core Node.js modules
const path = require('path');
const http = require('http');

// Third-party modules
const express = require('express');
const socketIo = require('socket.io');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

// Database and models
const sequelize = require('./config/database');
const EmergencyReport = require('./models/EmergencyReport');

// Import routes
const emergencyRoutes = require('./routes/emergencyRoutes');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Test database connection and sync models with retry logic
const syncDatabase = async () => {
  const maxRetries = parseInt(process.env.DB_CONNECT_RETRIES || '10', 10);
  const retryDelayMs = parseInt(process.env.DB_CONNECT_RETRY_DELAY_MS || '2000', 10);

  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      attempt += 1;
      console.log(`Attempt ${attempt}/${maxRetries}: connecting to MySQL...`);
      await sequelize.authenticate();
      console.log('MySQL connection has been established successfully.');

      console.log('Synchronizing database schema...');
      await sequelize.sync({ alter: true });
      console.log('Database synchronized');
      return; // Success, exit the retry loop
    } catch (error) {
      console.error(`Database connection/sync failed (attempt ${attempt}):`, error.message || error);
      if (attempt >= maxRetries) {
        console.error('Max DB connection attempts reached. Exiting.');
        throw error;
      }
      await new Promise((res) => setTimeout(res, retryDelayMs));
    }
  }
};

// Socket.IO connection
io.on('connection', (socket) => {
  console.log('New client connected');
  
  // Join room for specific train or authority
  socket.on('joinRoom', (room) => {
    socket.join(room);
    console.log(`User joined room: ${room}`);
  });

  // Handle emergency alerts
  socket.on('emergencyAlert', (data) => {
    // Broadcast to all connected clients in the same train/authority room
    io.to(`train_${data.trainNumber}`).emit('newEmergency', data);
    // Also notify admin room
    io.to('admin').emit('newEmergency', data);
  });

  // Handle status updates
  socket.on('updateStatus', (data) => {
    io.to(`train_${data.trainNumber}`).emit('statusUpdated', data);
    io.to('admin').emit('statusUpdated', data);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

// Make io accessible to routes
app.set('io', io);

// Routes
app.use('/api/emergency', emergencyRoutes);

// Serve the main HTML file for any other route (for SPA)
app.get('*', (req, res) => {
  // Serve the root index.html at project root (not under public)
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    success: false,
    message: 'Something went wrong!', 
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

const PORT = process.env.PORT || 3000;

// Start the server
const startServer = async () => {
  try {
    await syncDatabase();
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = { app, server };
