// src/middlewares/adminCountMiddleware.js
const User = require('../models/User');

/**
 * Middleware to check if an admin already exists in the system
 * This prevents creation of multiple admin accounts
 */
exports.checkAdminCount = async (req, res, next) => {
  try {
    // Count existing admin users.
    const adminCount = await User.countDocuments({ role: 'admin' });

    // If an admin already exists, prevent creation.
    if (adminCount > 0) {
      return res.status(403).json({
        success: false,
        message: 'Admin account already exists. Use admin role management from the dashboard.'
      });
    }

    next();
  } catch (error) {
    console.error('Admin count check failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error during admin validation'
    });
  }
};

/**
 * Middleware to verify admin creation secret
 * This ensures only authorized users can create an admin account
 */
exports.verifyAdminSecret = (req, res, next) => {
  const { adminSecret } = req.body;

  if (!adminSecret || adminSecret !== process.env.ADMIN_SECRET) {
    return res.status(401).json({
      success: false,
      message: 'Invalid admin creation secret'
    });
  }

  delete req.body.adminSecret;
  next();
};
