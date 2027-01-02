const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireAdmin);

router.get('/analytics', adminController.getAnalytics);
router.get('/audit-logs', adminController.listAuditLogs);
router.get('/students', adminController.listStudents);
router.get('/students/:id/details', adminController.getStudentDetails);
router.patch('/students/:id/toggle', adminController.toggleStudentStatus);

router.get('/notes', adminController.listAllNotes);
router.patch('/notes/:id/approve', adminController.approveNote);
router.patch('/notes/:id/reject', adminController.rejectNote);
router.delete('/notes/:id', adminController.removeNote);

router.post('/departments', adminController.createDepartment);
router.post('/subjects', adminController.createSubject);

router.get('/reports', adminController.listReports);
router.patch('/reports/:id', adminController.resolveReport);

router.get('/standing', adminController.listStanding);
router.post('/students/:id/reward', adminController.grantReward);
router.post('/students/:id/penalty', adminController.applyPenalty);
router.post('/students/:id/warning', adminController.issueWarning);
router.post('/students/:id/unblock', adminController.unblockStudent);
router.get('/maintenance', adminController.getMaintenance);
router.post('/maintenance', adminController.updateMaintenance);
router.post('/maintenance/run-now', adminController.runMaintenanceCycle);
router.post('/maintenance/schedule', adminController.updateAutoMaintenanceSchedule);
router.post('/maintenance/unlock-1h', adminController.unlockMaintenanceOneHour);
router.post('/maintenance/unlock-admin-signup', adminController.unlockAdminSignup);
router.get('/database/integrity', adminController.getDatabaseIntegrity);
router.post('/database/cleanup', adminController.runDatabaseCleanup);

module.exports = router;
