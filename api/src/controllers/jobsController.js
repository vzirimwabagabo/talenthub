const externalJobService = require('../services/externalJobService');

exports.getExternalJobs = async (_req, res, next) => {
  try {
    const jobs = await externalJobService.getExternalJobs();
    res.status(200).json({ success: true, jobs });
  } catch (error) {
    next(error);
  }
};