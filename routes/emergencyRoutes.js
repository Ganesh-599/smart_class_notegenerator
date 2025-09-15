const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const EmergencyReport = require('../models/EmergencyReport');

// Create a new emergency report
router.post('/', async (req, res) => {
  try {
    const emergency = await EmergencyReport.create(req.body);
    
    // Get the created emergency with virtual fields
    const createdEmergency = await EmergencyReport.findByPk(emergency.id, {
      raw: true
    });
    
    // Add virtual fields for compatibility
    const emergencyWithVirtuals = {
      ...createdEmergency,
      emergencyTypeLabel: emergency.getEmergencyTypeLabel(),
      statusLabel: emergency.getStatusLabel()
    };
    
    // Emit real-time update
    req.app.get('io').to(`train_${emergency.trainNumber}`).emit('newEmergency', emergencyWithVirtuals);
    req.app.get('io').to('admin').emit('newEmergency', emergencyWithVirtuals);
    
    res.status(201).json({
      success: true,
      data: emergencyWithVirtuals
    });
  } catch (error) {
    console.error('Error creating emergency report:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get all emergency reports
router.get('/', async (req, res) => {
  try {
    const { status, trainNumber, limit = 50, page = 1 } = req.query;
    const where = {};
    
    if (status) where.status = status;
    if (trainNumber) where.trainNumber = { [Op.like]: `%${trainNumber}%` };
    
    const offset = (page - 1) * limit;
    
    const { count, rows: emergencies } = await EmergencyReport.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: offset,
      raw: true
    });
    
    // Add virtual fields to each emergency
    const emergenciesWithVirtuals = emergencies.map(emergency => ({
      ...emergency,
      emergencyTypeLabel: new EmergencyReport(emergency).getEmergencyTypeLabel(),
      statusLabel: new EmergencyReport(emergency).getStatusLabel()
    }));
    
    res.json({
      success: true,
      count: emergenciesWithVirtuals.length,
      total: count,
      data: emergenciesWithVirtuals
    });
  } catch (error) {
    console.error('Error fetching emergency reports:', error);
    res.status(500).json({
      success: false,
      error: 'Server Error'
    });
  }
});

// Get a single emergency report
router.get('/:id', async (req, res) => {
  try {
    const emergency = await EmergencyReport.findByPk(req.params.id, {
      raw: true
    });
    
    if (!emergency) {
      return res.status(404).json({
        success: false,
        error: 'Emergency report not found'
      });
    }
    
    // Add virtual fields
    const emergencyWithVirtuals = {
      ...emergency,
      emergencyTypeLabel: new EmergencyReport(emergency).getEmergencyTypeLabel(),
      statusLabel: new EmergencyReport(emergency).getStatusLabel()
    };
    
    res.json({
      success: true,
      data: emergencyWithVirtuals
    });
  } catch (error) {
    console.error('Error fetching emergency report:', error);
    res.status(500).json({
      success: false,
      error: 'Server Error'
    });
  }
});

// Update emergency report status
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, additionalNotes, assignedTo } = req.body;
    
    const update = {};
    if (status) update.status = status;
    if (additionalNotes) update.additionalNotes = additionalNotes;
    if (assignedTo) update.assignedTo = assignedTo;
    
    const [updated] = await EmergencyReport.update(update, {
      where: { id: req.params.id },
      returning: true,
      plain: true
    });
    
    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'Emergency report not found'
      });
    }
    
    // Fetch the updated emergency with virtual fields
    const emergency = await EmergencyReport.findByPk(req.params.id, {
      raw: true
    });
    
    if (!emergency) {
      return res.status(404).json({
        success: false,
        error: 'Emergency report not found after update'
      });
    }
    
    // Add virtual fields
    const emergencyWithVirtuals = {
      ...emergency,
      emergencyTypeLabel: new EmergencyReport(emergency).getEmergencyTypeLabel(),
      statusLabel: new EmergencyReport(emergency).getStatusLabel()
    };
    
    // Emit real-time update
    req.app.get('io').to(`train_${emergency.trainNumber}`).emit('statusUpdated', emergencyWithVirtuals);
    req.app.get('io').to('admin').emit('statusUpdated', emergencyWithVirtuals);
    
    res.json({
      success: true,
      data: emergencyWithVirtuals
    });
  } catch (error) {
    console.error('Error updating emergency status:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Get emergency statistics
router.get('/stats/overview', async (req, res) => {
  try {
    const stats = await EmergencyReport.getStats();
    
    // Get count by emergency type
    const typeCounts = await EmergencyReport.findAll({
      attributes: [
        'emergencyType',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['emergencyType'],
      raw: true
    });
    
    // Convert to the format expected by the frontend
    const byType = typeCounts.reduce((acc, { emergencyType, count }) => {
      acc[emergencyType] = parseInt(count);
      return acc;
    }, {});
    
    res.json({
      success: true,
      data: {
        ...stats,
        byType
      }
    });
  } catch (error) {
    console.error('Error fetching emergency stats:', error);
    res.status(500).json({
      success: false,
      error: 'Server Error'
    });
  }
});

module.exports = router;
