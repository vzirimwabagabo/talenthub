const authService = require('../services/authService');
const { success, error } = require('../utils/response');
const userService = require('../services/userService');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

exports.registerUser = async (req, res, next) => {
  try {
    const createdUser = await authService.createUser(req.body);
    // Return the same payload shape as login: { token, user }
    const authPayload = await authService.login(createdUser.email, req.body.password);
    success(res, 'Registration successful', authPayload, 201);
  } catch (err) {
    // Check for Mongoose validation error
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(val => val.message);
      return error(res, messages.join(' '), 400); // 400 Bad Request
    }

    // Check for MongoDB duplicate key error
    if (err.code === 11000 && err.keyPattern && err.keyPattern.email) {
      return error(res, 'An account with this email already exists.', 409); // 409 Conflict
    }

    // Log the full error for debugging and then send response
    console.error('REGISTRATION_ERROR_DETAIL:', err);
    error(res, err.message || 'An unexpected error occurred during registration.', err.statusCode || 500);
  }
};

exports.loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await authService.login(email, password);
    success(res, 'Login successful', user);
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
};

exports.adminLoginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await authService.loginAdmin(email, password);
    success(res, 'Admin login successful', user);
  } catch (err) {
    error(res, err.message, err.statusCode || 403);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    await authService.forgotPassword(email, req.protocol, req.get('host'));
    success(res, 'Password reset email sent');
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password } = req.body;
    await authService.resetPassword(token, password);
    success(res, 'Password reset successful');
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
};

exports.getUserProfile = async (req, res, next) => { 
    // This avoids a second, failing database query.
    if (req.user) {
        // You should only return the necessary fields to the client.
        const userProfile = {
            id: req.user.id,
            name: req.user.name,
            email: req.user.email,
            role: req.user.role,
            // Include other non-sensitive fields as needed (e.g., createdAt)
        };
        success(res, 'User profile retrieved', userProfile);
    } else {
        // Fallback safety check if req.user somehow wasn't set.
        error(res, 'Authentication failed: User data not available', 401);
    }
};

exports.deleteUser = async (req, res, next) => { 
  try {
    await authService.deleteUser(req.user.id);
    success(res, 'User deleted successfully');
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
 };

exports.deleteAllUsers = async (req, res, next) => { 
  try {
    await authService.deleteAllUsers();
    success(res, 'All users deleted successfully');
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
};

exports.createAdminAccount = async (req, res, next) => { 
  try {
    const admin = await authService.createAdminAccount(req.body);
    success(res, 'Admin account created successfully', admin, 201);
  } catch (err) {
    error(res, err.message, err.statusCode);
  }
 };

exports.updateCurrentUserProfile = async (req, res, next) => {
  try {
    const updatedUser = await userService.updateUser(req.user.id, req.body);
    success(res, 'Profile updated successfully', updatedUser);
  } catch (err) {
    error(res, err.message, err.statusCode || 500);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id).select('+password');

    if (!user) {
      return error(res, 'User not found', 404);
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      return error(res, 'Current password is incorrect', 400);
    }

    user.password = newPassword;
    await user.save();

    success(res, 'Password changed successfully');
  } catch (err) {
    error(res, err.message, err.statusCode || 500);
  }
};

exports.logoutUser = async (_req, res) => {
  success(res, 'Logged out successfully');
};

