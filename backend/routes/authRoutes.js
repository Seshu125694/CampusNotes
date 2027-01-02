const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth, requireStudent } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', authLimiter, authController.register);
router.get('/admin/signup-status', authController.getAdminSignupStatus);
router.post('/admin/register', authLimiter, authController.registerAdmin);
router.post('/login', authLimiter, authController.login);
router.post('/forgot-password', authLimiter, authController.forgotPassword);
router.post('/reset-password', authLimiter, authController.resetPassword);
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

router.get('/security-pass', requireAuth, authController.getSecurityPass);
router.post('/security-pass/setup', requireAuth, authController.setupSecurityPass);
router.post('/security-pass/verify', requireAuth, authController.verifySecurityPass);
router.delete('/security-pass', requireAuth, authController.disableSecurityPass);

router.get('/plans', authController.listPlans);
router.get('/standing', requireStudent, authController.getStanding);
router.get('/subscription', requireAuth, authController.getSubscription);
router.post('/subscription', requireAuth, authController.updateSubscription);
router.post('/razorpay/guest-order', authLimiter, authController.createGuestRazorpayOrder);
router.post('/razorpay/guest-verify', authLimiter, authController.verifyGuestRazorpayPayment);
router.post('/razorpay/order', requireAuth, authController.createRazorpayOrder);
router.post('/razorpay/verify', requireAuth, authController.verifyRazorpayPayment);
router.post('/razorpay/webhook', authController.handleRazorpayWebhook);
router.get('/payments', requireAuth, authController.listPayments);

module.exports = router;
