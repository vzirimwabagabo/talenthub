const express = require('express');
const asyncHandler = require('express-async-handler');
const { getExternalJobs } = require('../controllers/jobsController');

const router = express.Router();

router.get('/external', asyncHandler(getExternalJobs));

module.exports = router;