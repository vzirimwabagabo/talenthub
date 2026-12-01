const Portfolio = require('../models/Portfolio');
const TalentProfile = require('../models/TalentProfile');

async function createPortfolio(data) {
  const portfolio = new Portfolio(data);
  return await portfolio.save();
}

async function getAllPortfolios() {
  return await Portfolio.find().populate('talentProfile');
}

async function getPortfolioById(id) {
  return await Portfolio.findById(id).populate('talentProfile');
}

async function updatePortfolio(id, data) {
  return await Portfolio.findByIdAndUpdate(id, data, { new: true, runValidators: true });
}

async function deletePortfolio(id) {
  return await Portfolio.findByIdAndDelete(id);
}

async function resolveTalentProfileByUserId(userId) {
  if (!userId) return null;
  return TalentProfile.findOne({ user: userId });
}

async function addPortfolioItem(userId, data) {
  const talentProfile = await resolveTalentProfileByUserId(userId);
  if (!talentProfile) {
    const err = new Error('Create your talent profile first before adding portfolio items.');
    err.statusCode = 404;
    throw err;
  }

  const portfolio = new Portfolio({
    ...data,
    talentProfile: talentProfile._id,
  });

  const saved = await portfolio.save();

  if (!talentProfile.portfolio.some((id) => String(id) === String(saved._id))) {
    talentProfile.portfolio.push(saved._id);
    await talentProfile.save();
  }

  return saved;
}

async function getMyPortfolioItems(userId) {
  const talentProfile = await resolveTalentProfileByUserId(userId);
  if (!talentProfile) return [];

  return Portfolio.find({ talentProfile: talentProfile._id }).sort({ createdAt: -1 });
}

async function updatePortfolioItem(userId, itemId, data) {
  const talentProfile = await resolveTalentProfileByUserId(userId);
  if (!talentProfile) {
    const err = new Error('Talent profile not found.');
    err.statusCode = 404;
    throw err;
  }

  const item = await Portfolio.findOneAndUpdate(
    { _id: itemId, talentProfile: talentProfile._id },
    data,
    { new: true, runValidators: true }
  );

  if (!item) {
    const err = new Error('Portfolio item not found.');
    err.statusCode = 404;
    throw err;
  }

  return item;
}

async function deletePortfolioItem(userId, itemId) {
  const talentProfile = await resolveTalentProfileByUserId(userId);
  if (!talentProfile) {
    const err = new Error('Talent profile not found.');
    err.statusCode = 404;
    throw err;
  }

  const deleted = await Portfolio.findOneAndDelete({
    _id: itemId,
    talentProfile: talentProfile._id,
  });

  if (!deleted) {
    const err = new Error('Portfolio item not found.');
    err.statusCode = 404;
    throw err;
  }

  talentProfile.portfolio = talentProfile.portfolio.filter((id) => String(id) !== String(itemId));
  await talentProfile.save();

  return deleted;
}

module.exports = {
  createPortfolio,
  getAllPortfolios,
  getPortfolioById,
  updatePortfolio,
  deletePortfolio,
  addPortfolioItem,
  getMyPortfolioItems,
  updatePortfolioItem,
  deletePortfolioItem,
};
