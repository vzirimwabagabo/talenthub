const volunteerService = require('../services/volunteerService');

// Create or replace current user's volunteer profile
exports.createVolunteerProfile = async (req, res, next) => {
  try {
    const existing = await volunteerService.getVolunteerByUserId(req.user._id);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Volunteer profile already exists' });
    }

    const volunteer = await volunteerService.createVolunteerProfile(req.user._id, req.body);
    res.status(201).json({ success: true, data: volunteer });
  } catch (error) {
    next(error);
  }
};

// Get all volunteers
exports.getAllVolunteers = async (req, res, next) => {
  try {
    const volunteers = await volunteerService.getAllVolunteers();
    res.status(200).json({ success: true, data: volunteers });
  } catch (error) {
    next(error);
  }
};

// Public volunteer directory with reduced fields
exports.getPublicVolunteerProfiles = async (req, res, next) => {
  try {
    const volunteers = await volunteerService.getAllVolunteers();
    const publicProfiles = volunteers.map((volunteer) => ({
      id: volunteer._id,
      name: volunteer.user?.name || 'Volunteer',
      avatar: volunteer.user?.avatar || null,
      skills: volunteer.skills || [],
      interests: volunteer.interests || [],
      availability: volunteer.availability || 'part-time',
      bio: volunteer.bio?.en || volunteer.bio?.fr || volunteer.bio?.sw || volunteer.bio?.rw || '',
    }));

    res.status(200).json({ success: true, profiles: publicProfiles });
  } catch (error) {
    next(error);
  }
};

// Get volunteer by ID
exports.getVolunteerById = async (req, res, next) => {
  try {
    const volunteer = await volunteerService.getVolunteerById(req.params.id);
    if (!volunteer) return res.status(404).json({ success: false, message: 'Volunteer not found' });
    res.status(200).json({ success: true, data: volunteer });
  } catch (error) {
    next(error);
  }
};

exports.getVolunteerProfile = async (req, res, next) => {
  try {
    const volunteer = await volunteerService.getVolunteerByUserId(req.user._id);
    if (!volunteer) return res.status(404).json({ success: false, message: 'Volunteer profile not found' });
    res.status(200).json({ success: true, data: volunteer });
  } catch (error) {
    next(error);
  }
};

// Update volunteer profile
exports.updateVolunteer = async (req, res, next) => {
  try {
    const updatedVolunteer = await volunteerService.updateVolunteer(req.params.id, req.body);
    res.status(200).json({ success: true, data: updatedVolunteer });
  } catch (error) {
    next(error);
  }
};

exports.updateVolunteerProfile = async (req, res, next) => {
  try {
    const updatedVolunteer = await volunteerService.updateVolunteerByUserId(req.user._id, req.body);
    if (!updatedVolunteer) return res.status(404).json({ success: false, message: 'Volunteer profile not found' });
    res.status(200).json({ success: true, data: updatedVolunteer });
  } catch (error) {
    next(error);
  }
};

// Delete volunteer
exports.deleteVolunteer = async (req, res, next) => {
  try {
    await volunteerService.deleteVolunteer(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

exports.deleteVolunteerProfile = async (req, res, next) => {
  try {
    await volunteerService.deleteVolunteerByUserId(req.user._id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

exports.updateVolunteerStatus = async (req, res, next) => {
  try {
    const updateData = {
      ...req.body,
    };

    if (updateData.status && !updateData.availability) {
      updateData.availability = updateData.status;
    }

    const updatedVolunteer = await volunteerService.updateVolunteer(req.params.id, updateData);
    if (!updatedVolunteer) return res.status(404).json({ success: false, message: 'Volunteer not found' });
    res.status(200).json({ success: true, data: updatedVolunteer });
  } catch (error) {
    next(error);
  }
};
