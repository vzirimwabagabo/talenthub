const notificationService = require('../services/notificationService');

// Create a new notification
exports.createNotification = async (req, res, next) => {
  try {
    const { recipient, type, message, link } = req.body;
    const recipientId = recipient || req.user._id;

    if (!type || !message) {
      return res.status(400).json({
        success: false,
        message: 'Type and message are required',
      });
    }

    const notification = await notificationService.createNotification(
      recipientId,
      type,
      message,
      link || null
    );

    res.status(201).json({
      success: true,
      message: 'Notification created successfully',
      data: notification,
    });
  } catch (error) {
    next(error);
  }
};

// Get all notifications for the logged-in user
exports.getMyNotifications = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const notifications = await notificationService.getUserNotifications(userId);

    res.status(200).json({
      success: true,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
};

// Mark a notification as read
exports.markAsRead = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const notification = await notificationService.markNotificationRead(userId, req.params.id);

    res.status(200).json({
      success: true,
      message: 'Notification marked as read',
      data: notification,
    });
  } catch (error) {
    next(error);
  }
};

// Delete a notification
exports.deleteNotification = async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    await notificationService.deleteNotification(userId, req.params.id);

    res.status(200).json({
      success: true,
      message: 'Notification deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};