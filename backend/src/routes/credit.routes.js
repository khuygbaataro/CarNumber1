const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  createApplication,
  getCoBorrowerInvite,
  submitCoBorrower,
  listApplications,
  getApplication,
  getDocumentLink,
  viewDocument,
  updateApplication,
  deleteApplication,
} = require('../controllers/creditApplication.controller');
const { createUploadSignature } = require('../controllers/creditDocument.controller');
const {
  askAssistant,
  clearAssistant,
} = require('../controllers/creditAssistant.controller');
const {
  startScreening,
  screenCib,
  screenScore,
  getScreening,
} = require('../controllers/creditScreen.controller');
const { transcribeVoice, composeVoice } = require('../controllers/creditVoice.controller');
const {
  analyseStatements,
  setStatementBins,
} = require('../controllers/creditStatement.controller');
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

/**
 * Speech costs money on every press.
 *
 * Chimege bills by the quarter-minute and the model by the token, so an
 * open endpoint here is somebody else's invoice. Thirty clips is far more
 * than describing one job takes, and far less than a bill worth noticing.
 */
const voiceLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Хэт олон удаа оролдлоо. Дараа дахин оролдоно уу.' },
});

/** Enough for two files and a retry or two, not enough to be a bucket. */
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Хэт олон файл илгээлээ. Дараа дахин оролдоно уу.' },
});

/**
 * The gates read a document and call a model, so they cost real money and
 * real seconds. Twelve an hour leaves room for a buyer who picked the wrong
 * file twice and none for anybody feeding the showroom's key a library.
 */
const screenLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Хэт олон удаа шалгууллаа. Дараа дахин оролдоно уу.' },
});

// public — the four steps, in order
router.post('/screen/start', applyLimiter, startScreening);
router.post('/screen/cib', screenLimiter, screenCib);
router.post('/screen/score', screenLimiter, screenScore);
router.get('/screen/:sessionId', getScreening);

// public
router.post('/upload-signature', uploadLimiter, createUploadSignature);
/**
 * Audio arrives as bytes, not as JSON or a form.
 *
 * The limit is the client's own cap plus a little: a minute of 16 kHz mono
 * is about 1.9 MB, and Chimege is given nothing larger either.
 */
router.post(
  '/voice/transcribe',
  voiceLimiter,
  express.raw({ type: '*/*', limit: '2mb' }),
  transcribeVoice
);
router.post('/voice/compose', voiceLimiter, composeVoice);

router.post('/applications', applyLimiter, createApplication);

/**
 * The second borrower's invitation. Public, because the person opening it
 * is not the one who filled the form and has no session here.
 *
 * Reading is cheap and a link does get opened a few times before anybody
 * fills it in, so the read is held at the loose limit and the write at
 * the same one an application gets.
 */
router.get('/coborrower/:token', screenLimiter, getCoBorrowerInvite);
router.post('/coborrower/:token', applyLimiter, submitCoBorrower);

// the economist's side
router.get('/applications', protect, listApplications);
router.get('/applications/:id', protect, getApplication);
router.get('/applications/:id/documents/:docIndex/link', protect, getDocumentLink);

/**
 * Viewing carries its own ticket instead of a session, because a new tab
 * cannot be given a header. The ticket names one document and expires.
 */
router.get('/applications/:id/documents/:docIndex/view', viewDocument);

/**
 * Reading the statements is asked for, not automatic: eighteen pages take a
 * moment to fetch and parse, and nothing is gained by making the applicant
 * wait for it at the moment they press send.
 */
router.post('/applications/:id/statement', protect, analyseStatements);
router.patch('/applications/:id/statement/bins', protect, setStatementBins);
router.patch('/applications/:id', protect, updateApplication);

// The economist's assistant. Staff only, and it reads one file at a time.
router.post('/applications/:id/assistant', protect, askAssistant);
router.delete('/applications/:id/assistant', protect, clearAssistant);
router.delete('/applications/:id', protect, deleteApplication);

module.exports = router;
