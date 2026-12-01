const Volunteer = require('../models/Volunteer');

async function getAllVolunteers() {
  return await Volunteer.find().populate('user', 'name email');
}

async function getVolunteerByUserId(userId) {
  return await Volunteer.findOne({ user: userId }).populate('user', 'name email');
}

async function getVolunteerById(id) {
  return await Volunteer.findById(id).populate('user', 'name email');
}

async function createVolunteerProfile(userId, data) {
  return await Volunteer.create({ ...data, user: userId });
}

async function updateVolunteer(id, updateData) {
  return await Volunteer.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
}

async function updateVolunteerByUserId(userId, updateData) {
  return await Volunteer.findOneAndUpdate({ user: userId }, updateData, { new: true, runValidators: true });
}

async function deleteVolunteer(id) {
  return await Volunteer.findByIdAndDelete(id);
}

async function deleteVolunteerByUserId(userId) {
  return await Volunteer.findOneAndDelete({ user: userId });
}

module.exports = {
  getAllVolunteers,
  getVolunteerByUserId,
  getVolunteerById,
  createVolunteerProfile,
  updateVolunteer,
  updateVolunteerByUserId,
  deleteVolunteer,
  deleteVolunteerByUserId,
};
