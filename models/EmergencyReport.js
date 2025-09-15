const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Define the EmergencyReport model
const EmergencyReport = sequelize.define('EmergencyReport', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  trainNumber: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  coachNumber: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  seatNumber: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  patientName: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  mobileNumber: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
      is: /^[6-9]\d{9}$/
    }
  },
  emergencyType: {
    type: DataTypes.ENUM('heart', 'breathing', 'injury', 'unconscious', 'other'),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  currentStation: {
    type: DataTypes.STRING,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('reported', 'acknowledged', 'assistance_sent', 'resolved'),
    defaultValue: 'reported'
  },
  latitude: {
    type: DataTypes.FLOAT,
    allowNull: true
  },
  longitude: {
    type: DataTypes.FLOAT,
    allowNull: true
  },
  additionalNotes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  reportedBy: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  assignedTo: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
}, {
  tableName: 'emergency_reports', // Custom table name
  timestamps: true, // Adds createdAt and updatedAt timestamps
  underscored: true // Uses snake_case for column names
});

// Instance method to get emergency type label
EmergencyReport.prototype.getEmergencyTypeLabel = function() {
  const types = {
    'heart': 'Heart Attack/Chest Pain',
    'breathing': 'Breathing Difficulty',
    'injury': 'Injury/Accident',
    'unconscious': 'Unconsciousness',
    'other': 'Other Medical Emergency'
  };
  return types[this.emergencyType] || this.emergencyType;
};

// Instance method to get status label
EmergencyReport.prototype.getStatusLabel = function() {
  const statuses = {
    'reported': 'Reported',
    'acknowledged': 'Acknowledged',
    'assistance_sent': 'Assistance Sent',
    'resolved': 'Resolved'
  };
  return statuses[this.status] || this.status;
};

// Add a class method to get emergency statistics
EmergencyReport.getStats = async function() {
  const results = await this.findAll({
    attributes: [
      [sequelize.fn('COUNT', sequelize.col('id')), 'total'],
      [sequelize.literal('SUM(CASE WHEN status = "reported" THEN 1 ELSE 0 END)'), 'reported'],
      [sequelize.literal('SUM(CASE WHEN status = "acknowledged" THEN 1 ELSE 0 END)'), 'acknowledged'],
      [sequelize.literal('SUM(CASE WHEN status = "assistance_sent" THEN 1 ELSE 0 END)'), 'assistance_sent'],
      [sequelize.literal('SUM(CASE WHEN status = "resolved" THEN 1 ELSE 0 END)'), 'resolved']
    ],
    raw: true
  });

  const stats = results[0] || {
    total: 0,
    reported: 0,
    acknowledged: 0,
    assistance_sent: 0,
    resolved: 0
  };

  // Convert string values to numbers
  for (const key in stats) {
    if (stats.hasOwnProperty(key)) {
      stats[key] = parseInt(stats[key]) || 0;
    }
  }

  return stats;
};

module.exports = EmergencyReport;
