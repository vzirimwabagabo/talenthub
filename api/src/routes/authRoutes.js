const express = require('express');
const router = express.Router();
const asyncHandler = require('express-async-handler');
const {
  registerUser,
  loginUser,
  adminLoginUser,
  getUserProfile,
  updateCurrentUserProfile,
  changePassword,
  logoutUser,
  deleteUser,
  deleteAllUsers,
  forgotPassword,
  resetPassword,
  createAdminAccount
} = require('../controllers/authController');
const { protect, adminOnly } = require('../middlewares/authMiddleware');
const { verifyAdminSecret, checkAdminCount } = require('../middlewares/adminCountMiddleware');
const {
  registerValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation
} = require('../middlewares/validation');
const { validateRequest } = require('../middlewares/validateRequest');
router.post('/register', registerValidation, validateRequest, asyncHandler(registerUser));
router.post('/login', loginValidation, validateRequest, asyncHandler(loginUser));
router.post('/admin/login', loginValidation, validateRequest, asyncHandler(adminLoginUser));
router.get('/me', protect, asyncHandler(getUserProfile));
router.patch('/profile', protect, asyncHandler(updateCurrentUserProfile));
router.post('/change-password', protect, asyncHandler(changePassword));
router.post('/logout', protect, asyncHandler(logoutUser));
router.delete('/all', protect, adminOnly, asyncHandler(deleteAllUsers));
router.delete('/:id', protect, adminOnly, asyncHandler(deleteUser));
router.post('/forgot-password', forgotPasswordValidation, validateRequest, asyncHandler(forgotPassword));
router.post('/reset-password/:token', resetPasswordValidation, validateRequest, asyncHandler(resetPassword));
router.post('/admin/create', registerValidation, validateRequest, verifyAdminSecret, asyncHandler(checkAdminCount), asyncHandler(createAdminAccount));

module.exports = router;
