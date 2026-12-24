const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  createApplication,
  listApplications,
  getApplication,
  updateApplication,
  deleteApplication,
} = require('../controllers/creditApplication.controller');
const { createUploadSignature } = require('../controllers/creditDocument.controller');
const {
  askAssistant,
  clearAssistant,
} = require('../controllers/creditAssistant.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * Tighter than the leads form, and for a different reason. A spammed leads
 * table is a nuisance; a spammed signature endpoint is somebody filling the
 * showroom's Cloudinary account with files nobody asked for. Four
 * applications an hour is more than any honest buyer needs.
 */
const applyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 4,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Хэт олон хүсэлт илгээлээ. Дараа дахин оролдоно уу.' },
});

/** Enough for two files and a retry or two, not enough to be a bucket. */
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Хэт олон файл илгээлээ. Дараа дахин оролдоно уу.' },
});

// public
router.post('/upload-signature', uploadLimiter, createUploadSignature);
router.post('/applications', applyLimiter, createApplication);

// the economist's side
router.get('/applications', protect, listApplications);
router.get('/applications/:id', protect, getApplication);
router.patch('/applications/:id', protect, updateApplication);

// The economist's assistant. Staff only, and it reads one file at a time.
router.post('/applications/:id/assistant', protect, askAssistant);
router.delete('/applications/:id/assistant', protect, clearAssistant);
router.delete('/applications/:id', protect, deleteApplication);

module.exports = router;
