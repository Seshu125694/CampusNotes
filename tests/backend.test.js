const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const path = require('node:path');
const backendRequire = createRequire(path.join(__dirname, '..', 'backend', 'package.json'));
const {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} = backendRequire('@aws-sdk/client-s3');
const { prepareApp } = require('../backend/app');
const db = require('../backend/config/db');
const env = require('../backend/config/env');
const storageService = require('../backend/services/storageService');

let server;
let baseUrl;

test.before(async () => {
  const app = await prepareApp();
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.closeDatabase();
});

test('S3 storage uploads, reads, and deletes private objects', async () => {
  const originalProvider = env.storageProvider;
  const originalBucket = env.awsBucketName;
  const originalSend = S3Client.prototype.send;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusnotes-s3-'));
  const tempFile = path.join(tempDir, 'note.pdf');
  const contents = Buffer.from('%PDF-test');
  const commands = [];

  fs.writeFileSync(tempFile, contents);
  env.storageProvider = 's3';
  env.awsBucketName = 'campusnotes-test';
  S3Client.prototype.send = async function (command) {
    commands.push(command);
    if (command instanceof GetObjectCommand) {
      if (command.input.Key === 'missing.pdf') {
        const error = new Error('The specified key does not exist');
        error.name = 'NoSuchKey';
        throw error;
      }
      return { Body: { transformToByteArray: async () => contents } };
    }
    return {};
  };

  try {
    env.awsBucketName = '';
    assert.throws(storageService.validateStorageConfiguration, /AWS_BUCKET_NAME/);
    env.awsBucketName = 'campusnotes-test';

    await storageService.storeUploadedFile(tempFile, 'notes/test.pdf', 'application/pdf');
    const storedContents = await storageService.getStoredFile('s3', 'notes/test.pdf');
    const missingFile = await storageService.getStoredFile('s3', 'missing.pdf');
    await storageService.deleteStoredFile('notes/test.pdf', 's3');

    assert.deepEqual(storedContents, contents);
    assert.equal(missingFile, null);
    assert.deepEqual(
      commands.map((command) => command.constructor),
      [PutObjectCommand, GetObjectCommand, GetObjectCommand, DeleteObjectCommand]
    );
    assert.ok(commands.every((command) => command.input.Bucket === 'campusnotes-test'));
    assert.deepEqual(
      commands.map((command) => command.input.Key),
      ['notes/test.pdf', 'notes/test.pdf', 'missing.pdf', 'notes/test.pdf']
    );
    assert.deepEqual(commands[0].input.Body, contents);
  } finally {
    S3Client.prototype.send = originalSend;
    env.storageProvider = originalProvider;
    env.awsBucketName = originalBucket;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('S3-backed note uploads can preview, download, and delete', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();
  const taxonomyRes = await fetch(`${baseUrl}/api/notes/taxonomy`);
  const taxonomy = await taxonomyRes.json();
  const subject = taxonomy.subjects.find((item) => item.code === 'AIML301');
  const semester = taxonomy.semesters.find((item) => item.id === subject.semester_id);
  const category = taxonomy.categories.find((item) => item.slug === 'lecture-notes');

  const originalProvider = env.storageProvider;
  const originalBucket = env.awsBucketName;
  const originalSend = S3Client.prototype.send;
  const commands = [];
  const contents = Buffer.from(`%PDF-1.4\nS3 round-trip test ${Date.now()}-${Math.random()}\n%%EOF`);
  const title = `S3 storage integration test ${Date.now()}`;
  let noteId;
  env.storageProvider = 's3';
  env.awsBucketName = 'campusnotes-test';
  S3Client.prototype.send = async function (command) {
    commands.push(command);
    if (command instanceof GetObjectCommand) {
      return { Body: { transformToByteArray: async () => contents } };
    }
    return {};
  };

  try {
    const form = new FormData();
    form.append('title', title);
    form.append('departmentId', String(subject.department_id));
    form.append('semesterId', String(semester.id));
    form.append('subjectId', String(subject.id));
    form.append('categoryId', String(category.id));
    form.append('file', new Blob([contents], { type: 'application/pdf' }), 's3-test.pdf');

    const uploadRes = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const { note } = await uploadRes.json();
    noteId = note.id;
    assert.equal(note.storageProvider, 's3');

    const previewRes = await fetch(`${baseUrl}/api/notes/${note.id}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(previewRes.status, 200);
    assert.deepEqual(Buffer.from(await previewRes.arrayBuffer()), contents);

    const downloadRes = await fetch(`${baseUrl}/api/notes/${note.id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(downloadRes.status, 200);
    assert.deepEqual(Buffer.from(await downloadRes.arrayBuffer()), contents);

    const deleteRes = await fetch(`${baseUrl}/api/notes/${note.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(deleteRes.status, 200);
    noteId = null;
    assert.ok(commands.some((command) => command instanceof PutObjectCommand));
    assert.equal(commands.filter((command) => command instanceof GetObjectCommand).length, 2);
    assert.ok(commands.some((command) => command instanceof DeleteObjectCommand));
  } finally {
    if (noteId) {
      try {
        const cleanupRes = await fetch(`${baseUrl}/api/notes/${noteId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!cleanupRes.ok && cleanupRes.status !== 404) {
          throw new Error(`Unexpected cleanup response: ${cleanupRes.status}`);
        }
      } catch (cleanupErr) {
        console.error('Failed to clean up S3 storage test note:', cleanupErr);
      }
    }
    S3Client.prototype.send = originalSend;
    env.storageProvider = originalProvider;
    env.awsBucketName = originalBucket;
  }
});

test('GET /api/health returns ok with rate-limit headers', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-ratelimit-limit'));
  const data = await res.json();
  assert.equal(data.status, 'ok');
});

test('GET /api/notes returns seeded approved notes and PDF preview streams inline', async () => {
  const res = await fetch(`${baseUrl}/api/notes`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.notes) && data.notes.length >= 6);
  assert.ok(data.notes.every((n) => n.status === 'approved'));

  const previewRes = await fetch(`${baseUrl}/api/notes/1/preview`);
  assert.equal(previewRes.status, 200);
  assert.equal(previewRes.headers.get('content-type'), 'application/pdf');
});

test('AI, machine learning, and deep learning courses include sample resources', async () => {
  const taxonomyRes = await fetch(`${baseUrl}/api/notes/taxonomy`);
  assert.equal(taxonomyRes.status, 200);
  const taxonomy = await taxonomyRes.json();
  const courses = [
    ['CS166', 'Reinforcement Learning'],
    ['AIML301', 'Machine Learning'],
    ['AIML401', 'Deep Learning'],
  ];

  for (const [code, name] of courses) {
    const subject = taxonomy.subjects.find((item) => item.code === code);
    assert.ok(subject, `${name} should be available in the subject filters`);

    const notesRes = await fetch(`${baseUrl}/api/notes?subjectId=${subject.id}`);
    assert.equal(notesRes.status, 200);
    const { notes } = await notesRes.json();
    assert.ok(notes.length > 0, `${name} should have a sample resource`);

    const previewRes = await fetch(`${baseUrl}/api/notes/${notes[0].id}/preview`);
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.headers.get('content-type'), 'application/pdf');
  }
});

test('Registration enforces strong password rules', async () => {
  const weakRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Student',
      email: 'weakpw@campusnotes.edu',
      password: 'password',
    }),
  });
  assert.equal(weakRes.status, 400);
  const weakData = await weakRes.json();
  assert.match(weakData.error, /uppercase/i);
});

test('Upload blocks spoofed executable disguised as .pdf via magic-byte check', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  const { token } = await loginRes.json();

  const form = new FormData();
  form.append('title', 'Spoofed PDF Test');
  form.append('departmentId', '1');
  form.append('semesterId', '3');
  form.append('subjectId', '1');
  form.append('categoryId', '1');
  form.append('file', new Blob(['#!/bin/sh\necho malicious'], { type: 'application/pdf' }), 'fake.pdf');

  const uploadRes = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(uploadRes.status, 400);
  const uploadData = await uploadRes.json();
  assert.match(uploadData.error, /signature/i);
});

test('Student discussions, AI flashcards, and admin audit logs work end-to-end', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  const { token } = await loginRes.json();

  // Peer discussions
  const discList = await fetch(`${baseUrl}/api/notes/1/discussions`);
  assert.equal(discList.status, 200);
  const discData = await discList.json();
  assert.ok(discData.discussions.length >= 1);

  // AI studio summary + flashcards + quiz
  const aiRes = await fetch(`${baseUrl}/api/ai/summarize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ noteId: 1 }),
  });
  assert.equal(aiRes.status, 200);
  const aiData = await aiRes.json();
  assert.ok(Array.isArray(aiData.flashcards) && aiData.flashcards.length >= 2);
  assert.ok(Array.isArray(aiData.mcqs) && aiData.mcqs.length >= 2);

  // Bookmark toggle round-trip
  const bmRes = await fetch(`${baseUrl}/api/notes/2/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(bmRes.status, 200);
  await fetch(`${baseUrl}/api/notes/2/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  // Admin audit logs access
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@campusnotes.edu',
      password: 'Admin@123',
      role: 'admin',
    }),
  });
  const adminData = await adminLogin.json();
  const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
    headers: { Authorization: `Bearer ${adminData.token}` },
  });
  assert.equal(auditRes.status, 200);
  const auditData = await auditRes.json();
  assert.ok(Array.isArray(auditData.logs) && auditData.logs.length >= 1);
});

test('Unified server serves known SPA routes and returns 404 for unknown frontend and API routes', async () => {
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const html = await homeRes.text();
  assert.match(html, /CampusNotes/i);

  const spaRes = await fetch(`${baseUrl}/dashboard`);
  assert.equal(spaRes.status, 200);
  const spaHtml = await spaRes.text();
  assert.match(spaHtml, /<div id="root"><\/div>/);

  const communityRes = await fetch(`${baseUrl}/community`);
  assert.equal(communityRes.status, 200);

  const toolsRes = await fetch(`${baseUrl}/tools`);
  assert.equal(toolsRes.status, 200);

  const plansRes = await fetch(`${baseUrl}/plans`);
  assert.equal(plansRes.status, 200);

  const missingPage = await fetch(`${baseUrl}/missing-page`);
  assert.equal(missingPage.status, 404);
  const missingPageHtml = await missingPage.text();
  assert.match(missingPageHtml, /<div id="root"><\/div>/);

  const favicon = await fetch(`${baseUrl}/favicon.svg`);
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get('content-type'), /image\/svg\+xml/);

  const missingApi = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
  assert.equal(missingApi.status, 404);
  const errJson = await missingApi.json();
  assert.equal(errJson.error, 'API endpoint not found');
});

test('Community leaderboard and Note Request Board work end-to-end', async () => {
  const lbRes = await fetch(`${baseUrl}/api/notes/leaderboard`);
  assert.equal(lbRes.status, 200);
  const lbData = await lbRes.json();
  assert.ok(Array.isArray(lbData.contributors) && lbData.contributors.length >= 1);
  assert.ok(Array.isArray(lbData.trendingSubjects) && lbData.trendingSubjects.length >= 1);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  const { token } = await loginRes.json();

  const createRes = await fetch(`${baseUrl}/api/notes/requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: 'CS402 Unit 4 Indexing & B+ Tree Notes',
      details: 'Need B+ tree insertion and deletion walkthroughs.',
      departmentId: 1,
      subjectId: 2,
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.ok(created.id);

  const upvoteRes = await fetch(`${baseUrl}/api/notes/requests/${created.id}/upvote`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(upvoteRes.status, 200);

  const fulfillRes = await fetch(`${baseUrl}/api/notes/requests/${created.id}/fulfill`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ noteId: 2 }),
  });
  assert.equal(fulfillRes.status, 200);
  const fulfilled = await fulfillRes.json();
  assert.equal(fulfilled.status, 'fulfilled');
  assert.equal(fulfilled.fulfilledNoteId, 2);
});

test('Student Study Collections and Exam Countdown planner work end-to-end', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  const { token } = await loginRes.json();

  // Study Collections
  const colRes = await fetch(`${baseUrl}/api/notes/collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Midterm Revision', color: 'violet' }),
  });
  assert.equal(colRes.status, 201);
  const { collection } = await colRes.json();
  assert.ok(collection.id);

  const toggleRes = await fetch(`${baseUrl}/api/notes/collections/${collection.id}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ noteId: 1 }),
  });
  assert.equal(toggleRes.status, 200);
  const toggled = await toggleRes.json();
  assert.equal(toggled.added, true);

  const colNotesRes = await fetch(`${baseUrl}/api/notes/collections/${collection.id}/notes`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(colNotesRes.status, 200);
  const colNotesData = await colNotesRes.json();
  assert.equal(colNotesData.notes.length, 1);

  await fetch(`${baseUrl}/api/notes/collections/${collection.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });

  // Exam Countdown Planner
  const examRes = await fetch(`${baseUrl}/api/auth/exams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      subjectCode: 'CS301',
      title: 'Algorithms Midterm Exam',
      examDate: '2026-12-28',
    }),
  });
  assert.equal(examRes.status, 201);
  const { exam } = await examRes.json();

  const toggleExamRes = await fetch(`${baseUrl}/api/auth/exams/${exam.id}/toggle`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(toggleExamRes.status, 200);
  const toggledExam = await toggleExamRes.json();
  assert.equal(toggledExam.isCompleted, true);

  await fetch(`${baseUrl}/api/auth/exams/${exam.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
});

test('App Security Pass setup, verification, rejection, disable, and security headers work', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.ok(healthRes.headers.get('permissions-policy'));
  assert.ok(healthRes.headers.get('referrer-policy'));

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  const { token } = await loginRes.json();

  const setupRes = await fetch(`${baseUrl}/api/auth/security-pass/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ pin: '2468', biometricEnabled: true, platformLabel: 'Windows 10/11' }),
  });
  assert.equal(setupRes.status, 200);
  const setupData = await setupRes.json();
  assert.equal(setupData.enabled, true);
  assert.equal(setupData.biometricEnabled, true);

  const badVerify = await fetch(`${baseUrl}/api/auth/security-pass/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ pin: '0000' }),
  });
  assert.equal(badVerify.status, 401);

  const goodVerify = await fetch(`${baseUrl}/api/auth/security-pass/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ pin: '2468' }),
  });
  assert.equal(goodVerify.status, 200);
  const goodData = await goodVerify.json();
  assert.equal(goodData.verified, true);

  const disableRes = await fetch(`${baseUrl}/api/auth/security-pass`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(disableRes.status, 200);
});

test('Plans catalog and student subscription switching persist cleanly', async () => {
  const catalogRes = await fetch(`${baseUrl}/api/auth/plans`);
  assert.equal(catalogRes.status, 200);
  const catalog = await catalogRes.json();
  assert.ok(Array.isArray(catalog.plans) && catalog.plans.length === 3);
  assert.deepEqual(
    catalog.plans.map((p) => p.code),
    ['free', 'pro', 'campus']
  );

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  assert.equal(loginRes.status, 200);
  const { token, user } = await loginRes.json();

  // Ensure clean unpaid baseline for demo student in this test
  await db.execute("DELETE FROM payment_orders WHERE user_id = ? AND user_role = 'student'", [user.id]);
  await db.execute("DELETE FROM user_subscriptions WHERE user_id = ? AND user_role = 'student'", [user.id]);

  const currentRes = await fetch(`${baseUrl}/api/auth/subscription`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(currentRes.status, 200);
  const current = await currentRes.json();
  assert.equal(current.subscription.planCode, 'free');

  const upgradeRes = await fetch(`${baseUrl}/api/auth/subscription`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planCode: 'pro', billingCycle: 'yearly' }),
  });
  // Direct unpaid upgrade must be blocked with 402 Payment Required
  assert.equal(upgradeRes.status, 402);

  const resetRes = await fetch(`${baseUrl}/api/auth/subscription`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planCode: 'free', billingCycle: 'monthly' }),
  });
  assert.equal(resetRes.status, 200);
  const reset = await resetRes.json();
  assert.equal(reset.subscription.planCode, 'free');
});

test('PostgreSQL placeholder converter and Join Now + Forgot/Reset Password flow work', async () => {
  const converted = db.toPostgresParams(
    "SELECT * FROM students WHERE email = ? AND bio != 'what?' AND is_active = ?"
  );
  assert.equal(
    converted,
    "SELECT * FROM students WHERE email = $1 AND bio != 'what?' AND is_active = $2"
  );

  const uniqueTag = `${Date.now()}`;
  const email = `student-${uniqueTag}@campusnotes.edu`;
  const rollNumber = `cse-test-${uniqueTag.slice(-6)}`;
  const initialPassword = 'StrongPassword1';
  const updatedPassword = 'UpdatedPassword2';

  const registerRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Postgres Test Student',
      email: `  ${email.toUpperCase()}  `,
      password: initialPassword,
      rollNumber: rollNumber.toLowerCase(),
      departmentId: 1,
      semesterId: 4,
    }),
  });
  assert.equal(registerRes.status, 201);
  const registered = await registerRes.json();
  assert.equal(registered.user.email, email);
  assert.equal(registered.user.rollNumber, rollNumber.toUpperCase());

  // Duplicate roll number (different case) must be rejected
  const dupRollRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Dup Roll',
      email: `other-${uniqueTag}@campusnotes.edu`,
      password: initialPassword,
      rollNumber: rollNumber.toLowerCase(),
    }),
  });
  assert.equal(dupRollRes.status, 409);

  // Forgot & Reset password flow
  const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  assert.equal(forgotRes.status, 200);
  const forgotData = await forgotRes.json();
  assert.match(String(forgotData.resetCode), /^\d{6}$/);

  const resetPwRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      code: forgotData.resetCode,
      newPassword: updatedPassword,
    }),
  });
  assert.equal(resetPwRes.status, 200);

  // Old password should fail, new password should succeed
  const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: initialPassword, role: 'student' }),
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: updatedPassword, role: 'student' }),
  });
  assert.equal(newLogin.status, 200);
});

test('Razorpay order creation, verification, payment history, and subscription activation work', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'aarav@campusnotes.edu',
      password: 'Student@123',
      role: 'student',
    }),
  });
  assert.equal(loginRes.status, 200);
  const { token, user } = await loginRes.json();

  // Clean prior orders so this test runs from an unpaid baseline
  await db.execute("DELETE FROM payment_orders WHERE user_id = ? AND user_role = 'student'", [user.id]);
  await db.execute("DELETE FROM user_subscriptions WHERE user_id = ? AND user_role = 'student'", [user.id]);

  // Free plan cannot create a Razorpay order
  const freeOrderRes = await fetch(`${baseUrl}/api/auth/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ planCode: 'free', billingCycle: 'monthly' }),
  });
  assert.equal(freeOrderRes.status, 400);

  // Create Razorpay order for Pro Student (yearly)
  const orderRes = await fetch(`${baseUrl}/api/auth/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ planCode: 'pro', billingCycle: 'yearly' }),
  });
  assert.equal(orderRes.status, 201);
  const order = await orderRes.json();
  assert.equal(order.amountInr, 1199);
  assert.equal(order.amount, 119900);
  assert.ok(order.orderId);

  // Unapproved sandbox verification must fail
  const badVerifyRes = await fetch(`${baseUrl}/api/auth/razorpay/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ razorpay_order_id: order.orderId, sandboxApprove: false }),
  });
  assert.equal(badVerifyRes.status, 400);

  // Approved verification activates subscription & records paid order
  const verifyRes = await fetch(`${baseUrl}/api/auth/razorpay/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ razorpay_order_id: order.orderId, sandboxApprove: true }),
  });
  assert.equal(verifyRes.status, 200);
  const verified = await verifyRes.json();
  assert.equal(verified.verified, true);
  assert.equal(verified.subscription.planCode, 'pro');

  // Verify payment history includes paid order
  const historyRes = await fetch(`${baseUrl}/api/auth/payments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(historyRes.status, 200);
  const historyData = await historyRes.json();
  assert.ok(historyData.payments.some((p) => p.razorpay_order_id === order.orderId && p.status === 'paid'));

  // Reset demo student back to free plan
  await fetch(`${baseUrl}/api/auth/subscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ planCode: 'free', billingCycle: 'monthly' }),
  });
});

test('Payment-before-registration, duplicate protection, and unpaid ₹499 hold enforcement work', async () => {
  const uniqueTag = `${Date.now()}`;
  const guestEmail = `paidguest-${uniqueTag}@campusnotes.edu`;

  // Step 1: Registering for paid ₹499 Campus Plus WITHOUT payment must return 402
  const blockedReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Unpaid Guest',
      email: guestEmail,
      password: 'StrongPassword1',
      planCode: 'campus',
      billingCycle: 'monthly',
    }),
  });
  assert.equal(blockedReg.status, 402);

  // Guest creates Razorpay order for ₹499 Campus Plus (monthly)
  const guestOrderRes = await fetch(`${baseUrl}/api/auth/razorpay/guest-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planCode: 'campus', billingCycle: 'monthly', email: guestEmail }),
  });
  assert.equal(guestOrderRes.status, 201);
  const guestOrder = await guestOrderRes.json();
  assert.equal(guestOrder.amountInr, 499);

  // Verify guest Razorpay payment
  const guestVerifyRes = await fetch(`${baseUrl}/api/auth/razorpay/guest-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ razorpay_order_id: guestOrder.orderId, sandboxApprove: true }),
  });
  assert.equal(guestVerifyRes.status, 200);
  const guestVerified = await guestVerifyRes.json();
  assert.equal(guestVerified.verified, true);
  assert.ok(guestVerified.paymentToken);

  // Now register succeeds & activates verified ₹499 Campus Plus
  const paidReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Paid Guest',
      email: guestEmail,
      password: 'StrongPassword1',
      planCode: 'campus',
      billingCycle: 'monthly',
      paymentOrderId: guestVerified.paymentOrderId,
      paymentToken: guestVerified.paymentToken,
    }),
  });
  assert.equal(paidReg.status, 201);
  const paidUser = await paidReg.json();
  assert.equal(paidUser.subscription.planCode, 'campus');
  assert.equal(paidUser.subscription.paymentVerified, true);

  // Reusing the same payment token for a second account must fail (409)
  const reuseReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Second Account',
      email: `reuse-${uniqueTag}@campusnotes.edu`,
      password: 'StrongPassword1',
      planCode: 'campus',
      billingCycle: 'monthly',
      paymentOrderId: guestVerified.paymentOrderId,
      paymentToken: guestVerified.paymentToken,
    }),
  });
  assert.equal(reuseReg.status, 409);

  // Step 4: Paid student trying to pay again for the same active plan/cycle gets 409
  const dupPayRes = await fetch(`${baseUrl}/api/auth/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${paidUser.token}` },
    body: JSON.stringify({ planCode: 'campus', billingCycle: 'monthly' }),
  });
  assert.equal(dupPayRes.status, 409);

  // Step 3: Unpaid existing ₹499 upgraded student is placed on hold & notified
  const unpaidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  assert.equal(unpaidLogin.status, 200);
  const meera = await unpaidLogin.json();

  // Simulate legacy unpaid ₹499 upgrade directly in DB
  await db.execute(
    `DELETE FROM user_subscriptions WHERE user_id = ? AND user_role = 'student'`,
    [meera.user.id]
  );
  await db.execute(
    `DELETE FROM payment_orders WHERE user_id = ? AND user_role = 'student'`,
    [meera.user.id]
  );
  await db.execute(
    `DELETE FROM notifications WHERE student_id = ? AND title = 'Payment Required: Plan On Hold'`,
    [meera.user.id]
  );
  await db.execute(
    `INSERT INTO user_subscriptions (user_id, user_role, plan_code, billing_cycle, status, price_inr)
     VALUES (?, 'student', 'campus', 'monthly', 'active', 499)`,
    [meera.user.id]
  );

  const subRes = await fetch(`${baseUrl}/api/auth/subscription`, {
    headers: { Authorization: `Bearer ${meera.token}` },
  });
  assert.equal(subRes.status, 200);
  const subData = await subRes.json();
  assert.equal(subData.subscription.status, 'payment_hold');
  assert.equal(subData.subscription.onHold, true);
  assert.equal(subData.subscription.paymentVerified, false);

  const notifRes = await fetch(`${baseUrl}/api/auth/notifications`, {
    headers: { Authorization: `Bearer ${meera.token}` },
  });
  const notifData = await notifRes.json();
  assert.ok(notifData.notifications.some((n) => /Payment Required: Plan On Hold/i.test(n.title)));

  // Cleanup Meera back to free
  await fetch(`${baseUrl}/api/auth/subscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meera.token}` },
    body: JSON.stringify({ planCode: 'free', billingCycle: 'monthly' }),
  });
});

test('Rewards, penalties, >7 warnings 24h auto-block, unblock, and account maintenance work', async () => {
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campusnotes.edu', password: 'Admin@123', role: 'admin' }),
  });
  const admin = await adminLogin.json();

  const studentLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  const meera = await studentLogin.json();

  // Reset Meera's standing row cleanly
  await db.execute('DELETE FROM account_events WHERE student_id = ?', [meera.user.id]);
  await db.execute('DELETE FROM account_standing WHERE student_id = ?', [meera.user.id]);

  // Award +20 reward & apply -5 penalty
  const rewardRes = await fetch(`${baseUrl}/api/admin/students/${meera.user.id}/reward`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ points: 20, reason: 'Verified ECE lab manual' }),
  });
  assert.equal(rewardRes.status, 200);

  const penaltyRes = await fetch(`${baseUrl}/api/admin/students/${meera.user.id}/penalty`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ points: 5, reason: 'Duplicate PDF upload' }),
  });
  assert.equal(penaltyRes.status, 200);

  const standingRes = await fetch(`${baseUrl}/api/auth/standing`, {
    headers: { Authorization: `Bearer ${meera.token}` },
  });
  assert.equal(standingRes.status, 200);
  const { standing } = await standingRes.json();
  assert.equal(standing.rewardPoints, 20);
  assert.equal(standing.penaltyPoints, 5);
  assert.equal(standing.netScore, 15);
  assert.equal(standing.tier, 'Bronze');

  // Warnings 1..7 do NOT block account
  for (let i = 1; i <= 7; i += 1) {
    const wRes = await fetch(`${baseUrl}/api/admin/students/${meera.user.id}/warning`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ reason: `Warning #${i}` }),
    });
    assert.equal(wRes.status, 200);
    const wData = await wRes.json();
    assert.equal(wData.autoBlocked, false);
  }

  // Warning #8 (> 7 warnings) MUST auto-block for 24 hours!
  const w8Res = await fetch(`${baseUrl}/api/admin/students/${meera.user.id}/warning`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ reason: 'Warning #8 threshold exceeded' }),
  });
  assert.equal(w8Res.status, 200);
  const w8Data = await w8Res.json();
  assert.equal(w8Data.autoBlocked, true);
  assert.equal(w8Data.standing.isBlocked, true);

  // Blocked student cannot sign in (403 ACCOUNT_BLOCKED_24H)
  const blockedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  assert.equal(blockedLogin.status, 403);
  const blockedJson = await blockedLogin.json();
  assert.equal(blockedJson.code, 'ACCOUNT_BLOCKED_24H');

  // Admin unblocks student & resets warnings
  const unblockRes = await fetch(`${baseUrl}/api/admin/students/${meera.user.id}/unblock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ resetWarnings: true, reason: 'Appeal approved' }),
  });
  assert.equal(unblockRes.status, 200);

  const restoredLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  assert.equal(restoredLogin.status, 200);

  // Maintenance mode toggle persists & appears in /api/health
  const maintOn = await fetch(`${baseUrl}/api/admin/maintenance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ enabled: true, message: 'Scheduled DB maintenance' }),
  });
  assert.equal(maintOn.status, 200);
  const healthOn = await (await fetch(`${baseUrl}/api/health`)).json();
  assert.equal(healthOn.maintenance.enabled, true);

  // Reset maintenance mode off
  await fetch(`${baseUrl}/api/admin/maintenance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ enabled: false, message: '' }),
  });

  // Monthly 1-4 (20 min) auto-maintenance cycle runs, persists lastRun/nextRun, and appears in /api/health
  const runMaintRes = await fetch(`${baseUrl}/api/admin/maintenance/run-now`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({}),
  });
  assert.equal(runMaintRes.status, 200);
  const runMaintJson = await runMaintRes.json();
  assert.equal(runMaintJson.autoMaintenance.enabled, true);
  assert.equal(runMaintJson.autoMaintenance.windowStartDay, 1);
  assert.equal(runMaintJson.autoMaintenance.windowEndDay, 4);
  assert.equal(runMaintJson.autoMaintenance.durationMinutes, 20);
  assert.ok(runMaintJson.autoMaintenance.lastRun);
  assert.ok(runMaintJson.autoMaintenance.nextRun);

  const healthAfter = await (await fetch(`${baseUrl}/api/health`)).json();
  assert.equal(healthAfter.autoMaintenance.windowStartDay, 1);
  assert.equal(healthAfter.autoMaintenance.windowEndDay, 4);
  assert.equal(healthAfter.autoMaintenance.durationMinutes, 20);
  assert.ok(healthAfter.autoMaintenance.lastRun);

  // Unlock 1-hour testing window persists and reports active remaining minutes
  const unlockRes = await fetch(`${baseUrl}/api/admin/maintenance/unlock-1h`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ minutes: 60 }),
  });
  assert.equal(unlockRes.status, 200);
  const unlockJson = await unlockRes.json();
  assert.equal(unlockJson.autoMaintenance.testingActive, true);
  assert.ok(unlockJson.autoMaintenance.testingRemainingMinutes >= 59);
});

test('Admin account creation window opens for 5 minutes and locks until 5/1/2027 after use', async () => {
  await db.execute(
    "DELETE FROM site_settings WHERE setting_key IN ('admin_signup_locked_until', 'admin_signup_window_ends_at', 'admin_signup_lock_reason')"
  );

  // Check window opens for 5 minutes
  const statusRes = await fetch(`${baseUrl}/api/auth/admin/signup-status`);
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.adminSignup.isOpen, true);
  assert.ok(statusJson.adminSignup.remainingSeconds > 200 && statusJson.adminSignup.remainingSeconds <= 300);
  assert.equal(statusJson.adminSignup.reopenDateLabel, '5/1/2027');

  // Calling status a second time must keep the SAME windowEndsAt (must NOT reset to 300s)
  const statusRes2 = await fetch(`${baseUrl}/api/auth/admin/signup-status`);
  const statusJson2 = await statusRes2.json();
  assert.equal(statusJson2.adminSignup.windowEndsAt, statusJson.adminSignup.windowEndsAt);

  // If windowEndsAt is in the past, it must auto-lock until 5/1/2027
  await db.execute(
    "UPDATE site_settings SET setting_value = ? WHERE setting_key = 'admin_signup_window_ends_at'",
    [String(Date.now() - 1000)]
  );
  const expiredRes = await fetch(`${baseUrl}/api/auth/admin/signup-status`);
  const expiredJson = await expiredRes.json();
  assert.equal(expiredJson.adminSignup.isOpen, false);
  assert.equal(expiredJson.adminSignup.reopenDateLabel, '5/1/2027');

  // Reset for creation test
  await db.execute(
    "DELETE FROM site_settings WHERE setting_key IN ('admin_signup_locked_until', 'admin_signup_window_ends_at', 'admin_signup_lock_reason')"
  );

  // Create one admin account inside the 5-minute window
  const adminEmail = `temp-admin-${Date.now()}@campusnotes.edu`;
  const regRes = await fetch(`${baseUrl}/api/auth/admin/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Window Admin',
      email: adminEmail,
      password: 'StrongPassword1',
    }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  assert.equal(regJson.adminSignup.isOpen, false);
  assert.equal(regJson.adminSignup.reopenDateLabel, '5/1/2027');

  // Second attempt must be blocked until 5/1/2027 (403 ADMIN_SIGNUP_LOCKED)
  const blockedRes = await fetch(`${baseUrl}/api/auth/admin/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Second Admin',
      email: `second-admin-${Date.now()}@campusnotes.edu`,
      password: 'StrongPassword1',
    }),
  });
  assert.equal(blockedRes.status, 403);
  const blockedJson = await blockedRes.json();
  assert.equal(blockedJson.code, 'ADMIN_SIGNUP_LOCKED');
  assert.match(blockedJson.error, /5\/1\/2027/);

  // Admin can explicitly reopen/extend admin registration window for 66 minutes
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campusnotes.edu', password: 'Admin@123', role: 'admin' }),
  });
  const adminAuth = await adminLogin.json();
  const extendRes = await fetch(`${baseUrl}/api/admin/maintenance/unlock-admin-signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
    body: JSON.stringify({ minutes: 66 }),
  });
  assert.equal(extendRes.status, 200);
  const extendJson = await extendRes.json();
  assert.equal(extendJson.adminSignup.isOpen, true);
  assert.ok(extendJson.adminSignup.remainingSeconds >= 3900);

  // Cleanup test admin row
  await db.execute('DELETE FROM admins WHERE email = ?', [adminEmail]);
});

test('Database integrity report and duplicate identity cleanup remove case-insensitive duplicates', async () => {
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campusnotes.edu', password: 'Admin@123', role: 'admin' }),
  });
  const admin = await adminLogin.json();

  // Seed duplicate mixed-case student email directly to simulate legacy dirty data
  const baseEmail = `dedup-${Date.now()}@campusnotes.edu`;
  const roll = `DEDUP-${Date.now().toString().slice(-5)}`;
  await db.execute(
    'INSERT INTO students (full_name, email, password_hash, roll_number) VALUES (?, ?, ?, ?)',
    ['Original Student', baseEmail, 'hash1', roll]
  );
  await db.execute(
    'INSERT INTO students (full_name, email, password_hash, roll_number) VALUES (?, ?, ?, ?)',
    ['Duplicate Student', baseEmail.toUpperCase(), 'hash2', `${roll}-2`]
  );

  const reportRes = await fetch(`${baseUrl}/api/admin/database/integrity`, {
    headers: { Authorization: `Bearer ${admin.token}` },
  });
  assert.equal(reportRes.status, 200);
  const reportJson = await reportRes.json();
  assert.ok(reportJson.integrity.duplicates.studentEmails >= 1);

  const cleanupRes = await fetch(`${baseUrl}/api/admin/database/cleanup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({}),
  });
  assert.equal(cleanupRes.status, 200);
  const cleanupJson = await cleanupRes.json();
  assert.ok(cleanupJson.removed.students >= 1);
  assert.equal(cleanupJson.report.duplicates.studentEmails, 0);

  // Cleanup test row
  await db.execute('DELETE FROM students WHERE LOWER(email) = ?', [baseEmail]);
});

test('Publication Book Censor blocks copyrighted textbooks and allows original notes', async () => {
  // Clean original lecture notes pass
  const okCheck = await fetch(`${baseUrl}/api/notes/censor-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'CS301 Unit 3 AVL Trees Handwritten Notes',
      description: 'My classroom summary with diagrams and solved problems.',
    }),
  });
  assert.equal(okCheck.status, 200);
  const okJson = await okCheck.json();
  assert.equal(okJson.censor.flagged, false);
  assert.equal(okJson.censor.severity, 'none');

  // Copyrighted textbook metadata is blocked
  const badCheck = await fetch(`${baseUrl}/api/notes/censor-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Pearson Complete Textbook Operating Systems',
      description: 'ISBN 978-0134685991 full textbook scan PDF',
    }),
  });
  assert.equal(badCheck.status, 200);
  const badJson = await badCheck.json();
  assert.equal(badJson.censor.severity, 'blocked');
  assert.ok(badJson.censor.matchedTerms.includes('Pearson'));
  assert.ok(badJson.censor.matchedTerms.includes('ISBN'));

  // Uploading a blocked publication book returns 403 COPYRIGHT_CENSOR_BLOCKED
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aarav@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  const { token } = await loginRes.json();

  const form = new FormData();
  form.append('title', 'Pearson Full Textbook ISBN 978-0134685991');
  form.append('description', 'Complete scanned textbook copy from LibGen');
  form.append('departmentId', '1');
  form.append('semesterId', '3');
  form.append('subjectId', '1');
  form.append('categoryId', '1');
  form.append(
    'file',
    new Blob([Buffer.from(`%PDF-1.4\nCensor test ${Date.now()}\n%%EOF`)], { type: 'application/pdf' }),
    'pearson-full-book.pdf'
  );

  const uploadRes = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(uploadRes.status, 403);
  const uploadJson = await uploadRes.json();
  assert.equal(uploadJson.code, 'COPYRIGHT_CENSOR_BLOCKED');

  // Evaluate against the full labeled training corpus (15 copyrighted + 10 clean samples)
  const corpus = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'database', 'censor-training-corpus.json'), 'utf8')
  );
  for (const sample of corpus.copyrightedSamples) {
    const r = await fetch(`${baseUrl}/api/notes/censor-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sample),
    });
    const j = await r.json();
    assert.equal(j.censor.severity, 'blocked', `Expected blocked for "${sample.title}", got ${j.censor.severity} (score ${j.censor.riskScore})`);
  }
  for (const sample of corpus.cleanStudentSamples) {
    const r = await fetch(`${baseUrl}/api/notes/censor-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sample),
    });
    const j = await r.json();
    assert.equal(j.censor.flagged, false, `Expected clean for "${sample.title}", got ${j.censor.matchedTerms.join(', ')}`);
  }
});

test('Student and Admin profile view & details APIs and /profile route work end-to-end', async () => {
  // SPA /profile route returns 200
  const pageRes = await fetch(`${baseUrl}/profile`);
  assert.equal(pageRes.status, 200);

  // Student profile details
  const stuLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aarav@campusnotes.edu', password: 'Student@123', role: 'student' }),
  });
  const stuAuth = await stuLogin.json();
  const stuProfRes = await fetch(`${baseUrl}/api/auth/profile`, {
    headers: { Authorization: `Bearer ${stuAuth.token}` },
  });
  assert.equal(stuProfRes.status, 200);
  const stuProf = await stuProfRes.json();
  assert.equal(stuProf.user.role, 'student');
  assert.ok(stuProf.stats && typeof stuProf.stats.uploadsCount === 'number');
  assert.ok(stuProf.subscription && stuProf.subscription.planCode);
  assert.ok(stuProf.securityPass && typeof stuProf.securityPass.enabled === 'boolean');
  assert.ok(Array.isArray(stuProf.recentUploads));

  // Admin profile details
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@campusnotes.edu', password: 'Admin@123', role: 'admin' }),
  });
  const adminAuth = await adminLogin.json();
  const adminProfRes = await fetch(`${baseUrl}/api/auth/profile`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(adminProfRes.status, 200);
  const adminProf = await adminProfRes.json();
  assert.equal(adminProf.user.isAdmin, true);
  assert.ok(adminProf.stats && typeof adminProf.stats.totalStudents === 'number');
  assert.ok(adminProf.securityPass && typeof adminProf.securityPass.enabled === 'boolean');
  assert.ok(Array.isArray(adminProf.recentActivity));

  // Admin GET /api/admin/students/:id/details
  const detailsRes = await fetch(`${baseUrl}/api/admin/students/${stuAuth.user.id}/details`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(detailsRes.status, 200);
  const details = await detailsRes.json();
  assert.equal(details.student.email, 'aarav@campusnotes.edu');
  assert.ok(details.stats && typeof details.stats.uploadsCount === 'number');
  assert.ok(details.standing && typeof details.standing.warningsCount === 'number');
  assert.ok(details.subscription && details.subscription.planCode);
  assert.ok(Array.isArray(details.payments));
  assert.ok(Array.isArray(details.uploads));
});

test('Security headers protect private routes from indexing and Razorpay webhook rejects unsigned calls', async () => {
  const dashRes = await fetch(`${baseUrl}/dashboard`);
  assert.equal(dashRes.status, 200);
  assert.match(dashRes.headers.get('x-robots-tag') || '', /noindex/i);

  const profRes = await fetch(`${baseUrl}/profile`);
  assert.equal(profRes.status, 200);
  assert.match(profRes.headers.get('x-robots-tag') || '', /noindex/i);

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.match(healthRes.headers.get('x-robots-tag') || '', /noindex/i);

  const webhookRes = await fetch(`${baseUrl}/api/auth/razorpay/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'payment.captured' }),
  });
  assert.ok(
    webhookRes.status === 400 || webhookRes.status === 503,
    `Expected 400 or 503 for unsigned webhook, got ${webhookRes.status}`
  );
});
