const User = require('../models/User');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Jwt = require('jsonwebtoken');

async function createUser(data) {
  try {
    return await User.create(data);
  } catch (error) {
    throw error;
  }
}

async function createAdminAccount(data) {
  return await User.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: 'admin',
    supporterType: null,
  });
}

async function login(email, password) {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    const err = new Error('Invalid email address');
    err.statusCode = 401;
    throw err;
  }

  const isPasswordValid = await user.matchPassword(password);
  if (!isPasswordValid) {
    const err = new Error('Invalid password');
    err.statusCode = 401;
    throw err;
  }

  const token = Jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '1d' });

  return {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      supporterType: user.supporterType || null,
    },
    token,
  };
}

async function loginAdmin(email, password) {
  const authPayload = await login(email, password);

  if (authPayload.user.role !== 'admin') {
    const err = new Error('Admin access only');
    err.statusCode = 403;
    throw err;
  }

  return authPayload;
}

async function findUserByEmail(email, selectPassword = false) {
  return await User.findOne({ email }).select(selectPassword ? '+password' : '');
}

async function verifyPassword(user, enteredPassword) {
  return await bcrypt.compare(enteredPassword, user.password);
}

async function generateResetTokenForUser(user) {
  const resetToken = crypto.randomBytes(20).toString('hex');
  user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.resetPasswordExpires = Date.now() + 10 * 60 * 1000;
  await user.save({ validateBeforeSave: false });
  return resetToken;
}

async function resetUserPasswordByToken(token, password) {
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: Date.now() } });
  if (!user) throw new Error('Invalid or expired token');
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  return await user.save();
}

async function forgotPassword(email, protocol, host) {
  const user = await findUserByEmail(email);
  if (!user) {
    const err = new Error('User with this email was not found');
    err.statusCode = 404;
    throw err;
  }

  const token = await generateResetTokenForUser(user);
  const resetUrl = `${protocol}://${host}/reset-password/${token}`;

  // Do not fail password reset if mail queue is temporarily unavailable.
  try {
    const { enqueueResetPasswordEmail } = require('./emailService');
    await enqueueResetPasswordEmail(user.email, resetUrl);
  } catch (mailError) {
    console.warn('RESET_EMAIL_QUEUE_WARNING:', mailError.message);
  }

  return {
    email: user.email,
    resetUrl,
  };
}

async function resetPassword(token, password) {
  return await resetUserPasswordByToken(token, password);
}

async function deleteUser(userId) {
  const deleted = await User.findByIdAndDelete(userId);
  if (!deleted) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }
  return deleted;
}

async function deleteAllUsers() {
  return await User.deleteMany({});
}

module.exports = {
  createUser,
  createAdminAccount,
  login,
  loginAdmin,
  forgotPassword,
  resetPassword,
  deleteUser,
  deleteAllUsers,
  findUserByEmail,
  verifyPassword,
  generateResetTokenForUser,
  resetUserPasswordByToken,
};
