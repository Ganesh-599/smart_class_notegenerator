// This script helps set up the database and tables
const { Sequelize } = require('sequelize');
require('dotenv').config();

console.log('Setting up database...');

// Create a connection to MySQL server (without specifying a database)
const sequelize = new Sequelize('', process.env.DB_USER || 'root', process.env.DB_PASSWORD || '', {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  dialect: 'mysql',
  logging: console.log
});

// Function to create database if it doesn't exist
const setupDatabase = async () => {
  try {
    // Connect to MySQL
    await sequelize.authenticate();
    console.log('Connected to MySQL server');
    
    // Create database if it doesn't exist
    const dbName = process.env.DB_NAME || 'railway_emergency';
    await sequelize.query(`CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    console.log(`Database '${dbName}' is ready`);
    
    console.log('\n✅ Database setup completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Update your .env file with your database credentials');
    console.log('2. Run: npm run dev');
    
  } catch (error) {
    console.error('\n❌ Error setting up database:');
    console.error(error.message);
    console.log('\nTroubleshooting:');
    console.log('1. Make sure MySQL server is running');
    console.log('2. Verify your database credentials in .env file');
    console.log('3. Check if MySQL user has proper permissions');
  } finally {
    // Close the connection
    await sequelize.close();
    process.exit();
  }
};

setupDatabase();
