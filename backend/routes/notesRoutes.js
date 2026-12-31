const express = require('express');
const notesController = require('../controllers/notesController');
const { optionalAuth, requireStudent } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.get('/taxonomy', notesController.getTaxonomy);
router.post('/censor-check', notesController.censorCheck);
router.get('/leaderboard', notesController.getLeaderboard);
router.get('/requests', optionalAuth, notesController.listRequests);
router.post('/requests', requireStudent, notesController.createRequest);
router.post('/requests/:requestId/upvote', requireStudent, notesController.toggleRequestUpvote);
router.patch('/requests/:requestId/fulfill', requireStudent, notesController.fulfillRequest);

router.get('/bookmarks', requireStudent, notesController.listBookmarks);
router.get('/downloads/history', requireStudent, notesController.downloadHistory);
router.get('/collections', requireStudent, notesController.listCollections);
router.post('/collections', requireStudent, notesController.createCollection);
router.delete('/collections/:collectionId', requireStudent, notesController.deleteCollection);
router.get('/collections/:collectionId/notes', requireStudent, notesController.getCollectionNotes);
router.post('/collections/:collectionId/notes', requireStudent, notesController.toggleCollectionNote);

router.get('/', optionalAuth, notesController.listNotes);
router.get('/:id', optionalAuth, notesController.getNote);
router.get('/:id/preview', optionalAuth, notesController.previewNote);
router.get('/:id/download', optionalAuth, notesController.downloadNote);

router.get('/:id/discussions', optionalAuth, notesController.listDiscussions);
router.post('/:id/discussions', requireStudent, notesController.addDiscussion);
router.post('/discussions/:discussionId/upvote', requireStudent, notesController.toggleDiscussionUpvote);

router.post('/', requireStudent, upload.single('file'), notesController.uploadNote);
router.put('/:id', requireStudent, notesController.updateNote);
router.delete('/:id', requireStudent, notesController.deleteNote);

router.post('/:id/bookmark', requireStudent, notesController.toggleBookmark);
router.post('/:id/reviews', requireStudent, notesController.addReview);
router.post('/:id/report', requireStudent, notesController.reportNote);

module.exports = router;
