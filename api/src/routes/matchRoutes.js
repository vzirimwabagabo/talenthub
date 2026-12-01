// src/routes/matchRoutes.js

const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/authMiddleware');
const { adminOnly } = require('../middlewares/authMiddleware');
const { createMatchRequest, updateMatchRequestStatus, getMatchRequestsForTalent, getMatchRequestsForReview } = require('../controllers/matchRequestController');

router.post('/', protect, createMatchRequest);
router.get('/my', protect, getMatchRequestsForTalent);
router.get('/review', protect, adminOnly, getMatchRequestsForReview);
router.patch('/:id/status', protect, updateMatchRequestStatus);

module.exports = router;