const portfolioService = require('../services/portfolioService');

function normalizeTechnologies(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => String(item).trim())
      .filter(Boolean);
  }

  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function getUserId(req) {
  return req.user?._id || req.user?.id;
}

exports.addPortfolioItem = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const payload = {
      projectName: req.body.projectName,
      description: req.body.description,
      projectUrl: req.body.projectUrl || null,
      technologies: normalizeTechnologies(req.body.technologies),
      startDate: req.body.startDate || null,
      endDate: req.body.endDate || null,
    };

    const item = await portfolioService.addPortfolioItem(userId, payload);
    res.status(201).json({ success: true, data: item });
  } catch (error) {
    next(error);
  }
};

exports.getMyPortfolioItems = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const items = await portfolioService.getMyPortfolioItems(userId);
    res.status(200).json({ success: true, data: items });
  } catch (error) {
    next(error);
  }
};

exports.updatePortfolioItem = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const updates = {
      ...req.body,
      technologies: req.body.technologies !== undefined
        ? normalizeTechnologies(req.body.technologies)
        : undefined,
    };

    if (updates.technologies === undefined) {
      delete updates.technologies;
    }

    const updated = await portfolioService.updatePortfolioItem(userId, req.params.id, updates);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

exports.deletePortfolioItem = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    await portfolioService.deletePortfolioItem(userId, req.params.id);
    res.status(200).json({ success: true, message: 'Portfolio item deleted' });
  } catch (error) {
    next(error);
  }
};


exports.createPortfolio = async (req, res, next) => {
  try {
    const portfolio = await portfolioService.createPortfolio(req.body);
    res.status(201).json({ success: true, data: portfolio });
  } catch (error) {
    next(error);
  }
};

exports.getAllPortfolios = async (req, res, next) => {
  try {
    const portfolios = await portfolioService.getAllPortfolios();
    res.status(200).json({ success: true, data: portfolios });
  } catch (error) {
    next(error);
  }
};

exports.getPortfolioById = async (req, res, next) => {
  try {
    const portfolio = await portfolioService.getPortfolioById(req.params.id);
    if (!portfolio) return res.status(404).json({ success: false, message: 'Portfolio not found' });
    res.status(200).json({ success: true, data: portfolio });
  } catch (error) {
    next(error);
  }
};

exports.updatePortfolio = async (req, res, next) => {
  try {
    const updatedPortfolio = await portfolioService.updatePortfolio(req.params.id, req.body);
    res.status(200).json({ success: true, data: updatedPortfolio });
  } catch (error) {
    next(error);
  }
};

exports.deletePortfolio = async (req, res, next) => {
  try {
    await portfolioService.deletePortfolio(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};
