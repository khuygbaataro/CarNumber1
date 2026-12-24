const express = require('express');
const {
  getSettings,
  getSettingsFull,
  updateSettings,
} = require('../controllers/settings.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', getSettings); // public — creditPolicy reduced to { enabled }
router.get('/full', protect, getSettingsFull); // admin — the whole document
router.put('/', protect, updateSettings); // admin

module.exports = router;
