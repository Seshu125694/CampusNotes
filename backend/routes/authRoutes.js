const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth, requireStudent } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/logout', requireAuth, authController.logout);
router.post('/change-password', requireAuth, authController.changePassword);
router.get('/profile', requireAuth, authController.getProfile);
router.put('/profile', requireAuth, authController.updateProfile);
router.get('/notifications', requireAuth, authController.getNotifications);
router.patch('/notifications/read', requireAuth, authController.markNotificationsRead);

router.get('/exams', requireStudent, authController.listExams);
router.post('/exams', requireStudent, authController.createExam);
router.patch('/exams/:id/toggle', requireStudent, authController.toggleExam);
router.delete('/exams/:id', requireStudent, authController.deleteExam);

module.exports = router;
