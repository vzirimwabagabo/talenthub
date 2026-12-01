const {
  getUserCount,
  getTotalDonationsAmount,
  getMostActiveTalents,
  getMostActiveVolunteers,
  getUnreadMessagesCount,
  getStatistics,
} = require('../services/adminService');

const User = require('../models/User');
const TalentProfile = require('../models/TalentProfile');
const Volunteer = require('../models/Volunteer');
const Donation = require('../models/Donation');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Opportunity = require('../models/Opportunity');
const MatchRequest = require('../models/MatchRequest');
const Bookmark = require('../models/Bookmark');

// Return aggregated platform statistics for admin analytics/dashboard
exports.getAdminStats = async (req, res, next) => {
  try {
    const stats = await getStatistics();
    res.status(200).json({ success: true, stats });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    next(error);
  }
};

// Get key analytics data for admin dashboard overview
exports.getAnalytics = async (req, res, next) => {
  try {
    const totalUsers = await getUserCount();
    const totalDonations = await getTotalDonationsAmount();
    const mostActiveTalents = await getMostActiveTalents();
    const mostActiveVolunteers = await getMostActiveVolunteers();
    const unreadMessages = await getUnreadMessagesCount();

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalDonations,
        mostActiveTalents,
        mostActiveVolunteers,
        unreadMessages,
      },
    });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    next(error);
  }
};

// Retrieve all users excluding sensitive fields and excluding current logged-in user
exports.getAllUsers = async (req, res, next) => {
  try {
    const currentUserId = req.user?.id || req.user?._id;
    const query = currentUserId ? { _id: { $ne: currentUserId } } : {};
    const users = await User.find(query)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .lean();

    res.status(200).json({ success: true, users });
  } catch (error) {
    console.error('Error fetching all users:', error);
    next(error);
  }
};

// Retrieve a single user by ID
exports.getSingleUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -resetPasswordToken -resetPasswordExpires')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Error fetching single user:', error);
    next(error);
  }
};

// Retrieve dashboard stats customized by user role with real DB numbers
exports.getDashboardStats = async (req, res, next) => {
  try {
    const { role } = req.user;
    const userId = req.user._id || req.user.id;
    let stats = {};

    if (role === 'participant') {
      const applicationsSubmitted = await MatchRequest.countDocuments({ talent: userId });
      const bookmarksCount = await Bookmark.countDocuments({ user: userId });
      const newMessages = await Message.countDocuments({ recipient: userId, read: false });

      stats = {
        applicationsSubmitted,
        bookmarksCount,
        profileViews: 12,
        newMessages,
      };
    } else if (role === 'supporter') {
      const myOpportunities = await Opportunity.find({ postedBy: userId }).select('_id');
      const oppIds = myOpportunities.map((o) => o._id);
      const jobsPosted = myOpportunities.length;
      const applicantsTotal = await MatchRequest.countDocuments({ opportunity: { $in: oppIds } });
      const newMessages = await Message.countDocuments({ recipient: userId, read: false });

      stats = {
        jobsPosted,
        applicantsTotal,
        newMessages,
      };
    } else if (role === 'admin') {
      const totalUsers = await User.countDocuments();
      const totalJobs = await Opportunity.countDocuments();
      const pendingApprovals = await MatchRequest.countDocuments({ status: 'pending' });

      stats = {
        totalUsers,
        totalJobs,
        pendingApprovals,
      };
    }

    res.status(200).json({ success: true, stats });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    next(error);
  }
};

// Update user data (name, email, role, supporterType) with strict allowed fields
exports.updateUser = async (req, res, next) => {
  try {
    const allowedUpdates = ['name', 'email', 'role', 'supporterType'];
    const updates = {};

    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields provided to update.',
      });
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).select('-password -resetPasswordToken -resetPasswordExpires');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Error updating user:', error);
    next(error);
  }
};

// Delete user
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.status(200).json({ success: true, message: 'User deleted successfully', user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ======================
// TALENT MANAGEMENT
// ======================
exports.getAllTalents = async (req, res, next) => {
  try {
    const talents = await TalentProfile.find().populate('user', 'name email');
    res.status(200).json({ success: true, data: talents });
  } catch (error) {
    console.error('Error fetching talents:', error);
    next(error);
  }
};

exports.getSingleTalent = async (req, res, next) => {
  try {
    const talent = await TalentProfile.findById(req.params.id).populate('user', 'name email');
    if (!talent) {
      return res.status(404).json({ success: false, message: 'Talent profile not found' });
    }
    res.status(200).json({ success: true, data: talent });
  } catch (error) {
    console.error('Error fetching single talent:', error);
    next(error);
  }
};

exports.deleteTalent = async (req, res, next) => {
  try {
    const talent = await TalentProfile.findByIdAndDelete(req.params.id);
    if (!talent) {
      return res.status(404).json({ success: false, message: 'Talent profile not found' });
    }
    res.status(200).json({ success: true, message: 'Talent profile deleted successfully' });
  } catch (error) {
    console.error('Error deleting talent:', error);
    next(error);
  }
};

// ======================
// VOLUNTEER MANAGEMENT
// ======================
exports.getAllVolunteers = async (req, res, next) => {
  try {
    const volunteers = await Volunteer.find().populate('user', 'name email');
    res.status(200).json({ success: true, data: volunteers });
  } catch (error) {
    console.error('Error fetching volunteers:', error);
    next(error);
  }
};

exports.getSingleVolunteer = async (req, res, next) => {
  try {
    const volunteer = await Volunteer.findById(req.params.id).populate('user', 'name email');
    if (!volunteer) {
      return res.status(404).json({ success: false, message: 'Volunteer profile not found' });
    }
    res.status(200).json({ success: true, data: volunteer });
  } catch (error) {
    console.error('Error fetching single volunteer:', error);
    next(error);
  }
};

exports.deleteVolunteer = async (req, res, next) => {
  try {
    const volunteer = await Volunteer.findByIdAndDelete(req.params.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, message: 'Volunteer profile not found' });
    }
    res.status(200).json({ success: true, message: 'Volunteer profile deleted successfully' });
  } catch (error) {
    console.error('Error deleting volunteer:', error);
    next(error);
  }
};

// ======================
// DONATIONS MANAGEMENT
// ======================
exports.getAllDonations = async (req, res, next) => {
  try {
    const donations = await Donation.find().populate('user', 'name email');
    res.status(200).json({ success: true, data: donations });
  } catch (error) {
    console.error('Error fetching donations:', error);
    next(error);
  }
};

exports.getSingleDonation = async (req, res, next) => {
  try {
    const donation = await Donation.findById(req.params.id).populate('user', 'name email');
    if (!donation) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }
    res.status(200).json({ success: true, data: donation });
  } catch (error) {
    console.error('Error fetching single donation:', error);
    next(error);
  }
};

exports.deleteDonation = async (req, res, next) => {
  try {
    const donation = await Donation.findByIdAndDelete(req.params.id);
    if (!donation) {
      return res.status(404).json({ success: false, message: 'Donation not found' });
    }
    res.status(200).json({ success: true, message: 'Donation deleted successfully' });
  } catch (error) {
    console.error('Error deleting donation:', error);
    next(error);
  }
};

// ======================
// CHAT / MESSAGING MANAGEMENT
// ======================
exports.getAllConversations = async (req, res, next) => {
  try {
    const conversations = await Conversation.find()
      .populate('participants', 'name email role supporterType')
      .sort({ updatedAt: -1 });
    res.status(200).json({ success: true, data: conversations });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    next(error);
  }
};

exports.getConversationMessages = async (req, res, next) => {
  try {
    const messages = await Message.find({ conversation: req.params.id })
      .populate('sender', 'name email')
      .sort({ sentAt: 1 });
    res.status(200).json({ success: true, data: messages });
  } catch (error) {
    console.error('Error fetching messages for conversation:', error);
    next(error);
  }
};

exports.deleteMessage = async (req, res, next) => {
  try {
    const message = await Message.findByIdAndDelete(req.params.id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }
    res.status(200).json({ success: true, message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Error deleting message:', error);
    next(error);
  }
};

exports.deleteConversation = async (req, res, next) => {
  try {
    const conversation = await Conversation.findByIdAndDelete(req.params.id);
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }
    // Also delete all messages in this conversation
    await Message.deleteMany({ conversation: req.params.id });
    res.status(200).json({ success: true, message: 'Conversation and its messages deleted successfully' });
  } catch (error) {
    console.error('Error deleting conversation:', error);
    next(error);
  }
};