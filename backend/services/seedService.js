const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const {
  buildSamplePdfBuffer,
  storeFileBuffer,
  getStorageMetadata,
} = require('./storageService');

async function seedIfEmpty() {
  await db.initDatabase();

  const existingDepts = await db.queryOne('SELECT COUNT(*) AS count FROM departments');
  if (existingDepts && Number(existingDepts.count) > 0) {
    const existingDisc = await db.queryOne('SELECT COUNT(*) AS count FROM note_discussions');
    if (!existingDisc || Number(existingDisc.count) === 0) {
      await db.execute(
        'INSERT INTO note_discussions (note_id, student_id, body, upvotes) VALUES (?, ?, ?, ?)',
        [1, 2, 'Quick question: does LR rotation always resolve to two single rotations?', 4]
      );
      await db.execute(
        'INSERT INTO note_discussions (note_id, student_id, parent_id, body, upvotes) VALUES (?, ?, ?, ?, ?)',
        [1, 1, 1, 'Yes! Left rotation on the left child followed by a right rotation on the unbalanced node.', 3]
      );
    }
    await ensureAiLearningResources();
    await ensureNoteRequests();
    return;
  }

  const departments = [
    ['CSE', 'Computer Science & Engineering', 'Algorithms, systems, AI, databases, and software engineering'],
    ['ECE', 'Electronics & Communication', 'VLSI, embedded systems, signal processing, and RF design'],
    ['ME', 'Mechanical Engineering', 'Thermodynamics, fluid mechanics, CAD, and robotics'],
    ['BBA', 'Business Administration', 'Corporate finance, organizational behavior, economics, and strategy'],
    ['AIML', 'Artificial Intelligence & Machine Learning', 'Machine learning, deep learning, and reinforcement learning'],
  ];

  for (const [code, name, description] of departments) {
    await db.execute(
      'INSERT INTO departments (code, name, description) VALUES (?, ?, ?)',
      [code, name, description]
    );
  }

  for (let i = 1; i <= 8; i += 1) {
    await db.execute('INSERT INTO semesters (number, label) VALUES (?, ?)', [i, `Semester ${i}`]);
  }

  const categories = [
    ['lecture-notes', 'Lecture Notes', 'Unit-wise classroom and handwritten lecture notes'],
    ['question-papers', 'Question Papers', 'Previous semester examination and midterm papers'],
    ['lab-manuals', 'Lab Manuals', 'Practical records, code listings, and experiment guides'],
    ['assignments', 'Assignments', 'Solved tutorials, problem sets, and project briefs'],
    ['slides', 'Presentation Slides', 'Faculty decks and seminar slide decks'],
  ];

  for (const [slug, name, description] of categories) {
    await db.execute(
      'INSERT INTO categories (slug, name, description) VALUES (?, ?, ?)',
      [slug, name, description]
    );
  }

  const subjects = [
    [1, 3, 'CS301', 'Data Structures & Algorithms', 4],
    [1, 4, 'CS402', 'Database Management Systems', 4],
    [1, 5, 'CS501', 'Operating Systems', 4],
    [1, 6, 'CS603', 'Cloud Computing & Distributed Systems', 3],
    [2, 4, 'EC401', 'Signals & Systems', 4],
    [2, 5, 'EC502', 'Microprocessors & Interfacing', 4],
    [3, 3, 'ME302', 'Engineering Thermodynamics', 4],
    [4, 2, 'BA201', 'Corporate Finance & Accounting', 3],
  ];

  for (const [deptId, semId, code, name, credits] of subjects) {
    await db.execute(
      'INSERT INTO subjects (department_id, semester_id, code, name, credits) VALUES (?, ?, ?, ?, ?)',
      [deptId, semId, code, name, credits]
    );
  }

  const studentPass = await bcrypt.hash('Student@123', 10);
  const adminPass = await bcrypt.hash('Admin@123', 10);

  await db.execute(
    'INSERT INTO students (full_name, email, password_hash, roll_number, department_id, semester_id, bio, avatar_color) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      'Aarav Sharma',
      'aarav@campusnotes.edu',
      studentPass,
      'CSE-23-042',
      1,
      4,
      '3rd year CSE undergraduate sharing clean unit-wise notes and exam prep guides.',
      '#2563EB',
    ]
  );

  await db.execute(
    'INSERT INTO students (full_name, email, password_hash, roll_number, department_id, semester_id, bio, avatar_color) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      'Meera Nair',
      'meera@campusnotes.edu',
      studentPass,
      'ECE-23-018',
      2,
      4,
      'ECE student focused on signal processing, embedded labs, and past paper archives.',
      '#0F766E',
    ]
  );

  await db.execute(
    'INSERT INTO admins (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    ['Dr. Kavita Rao', 'admin@campusnotes.edu', adminPass, 'super_admin']
  );

  const sampleNotes = [
    {
      title: 'Trees, AVL Balancing & Graph Traversals — Complete Unit 3 Guide',
      description:
        'Comprehensive lecture notes covering binary search trees, AVL rotations (LL, RR, LR, RL), BFS/DFS complexity proofs, and Dijkstra shortest path worked examples.',
      studentId: 1,
      departmentId: 1,
      semesterId: 3,
      subjectId: 1,
      categoryId: 1,
      unitNumber: 3,
      fileName: 'cs301-unit3-trees-graphs.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 148,
      tags: 'trees,avl,graphs,dijkstra,algorithms',
      body: [
        'Course: CS301 - Data Structures & Algorithms (Unit 3)',
        'Topics Covered:',
        '1. Binary Search Trees: insertion, deletion, and height bounds.',
        '2. AVL Trees: balance factor invariants and single/double rotations.',
        '3. Graph Representations: adjacency list vs adjacency matrix.',
        '4. BFS and DFS traversal trees, topological sorting.',
        '5. Dijkstra algorithm with min-heap priority queue: O((V + E) log V).',
      ],
    },
    {
      title: 'Normalization (1NF to BCNF) & Transaction ACID Properties',
      description:
        'Clear step-by-step relational schema decomposition examples, functional dependency closures, canonical covers, and two-phase locking schedules.',
      studentId: 1,
      departmentId: 1,
      semesterId: 4,
      subjectId: 2,
      categoryId: 1,
      unitNumber: 2,
      fileName: 'cs402-unit2-normalization-acid.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 214,
      tags: 'dbms,sql,bcnf,normalization,acid',
      body: [
        'Course: CS402 - Database Management Systems (Unit 2)',
        'Key Takeaways:',
        '- Closure of attribute sets and candidate key discovery.',
        '- Lossless-join and dependency-preserving decomposition.',
        '- 3NF vs BCNF trade-offs in production relational schemas.',
        '- Conflict serializability via precedence graphs and 2PL.',
      ],
    },
    {
      title: 'OS End-Semester Question Paper Archive (2022–2025 Solved)',
      description:
        'Previous 4 years of CS501 Operating Systems end-semester question papers with concise marking-scheme solutions for CPU scheduling, deadlocks, and paging.',
      studentId: 1,
      departmentId: 1,
      semesterId: 5,
      subjectId: 3,
      categoryId: 2,
      unitNumber: 1,
      fileName: 'cs501-question-papers-solved.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 305,
      tags: 'pyq,operating-systems,scheduling,deadlock,paging',
      body: [
        'Course: CS501 - Operating Systems (Solved Question Bank)',
        'Included Sections:',
        '- Round Robin vs SRTF Gantt chart problems with turnaround calculations.',
        '- Banker algorithm safety sequence verification.',
        '- Multi-level page tables, TLB hit ratios, and Belady anomaly.',
      ],
    },
    {
      title: 'AWS S3, EC2 & RDS Cloud Architecture Lab Manual',
      description:
        'Hands-on cloud lab guide covering IAM least-privilege policies, S3 presigned URLs, EC2 reverse proxy setup, and automated RDS snapshots.',
      studentId: 1,
      departmentId: 1,
      semesterId: 6,
      subjectId: 4,
      categoryId: 3,
      unitNumber: 4,
      fileName: 'cs603-aws-cloud-lab-manual.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 92,
      tags: 'aws,s3,ec2,rds,cloud,lab',
      body: [
        'Course: CS603 - Cloud Computing & Distributed Systems (Unit 4)',
        'Lab Experiments:',
        'Exp 1: Provisioning an S3 bucket with CORS and bucket policies.',
        'Exp 2: Deploying Node.js + Express behind Nginx on EC2.',
        'Exp 3: Connecting MySQL RDS instances using TLS and security groups.',
      ],
    },
    {
      title: 'Fourier Transform & Laplace Region of Convergence Cheat Sheet',
      description:
        'High-yield formula sheet and solved numericals for continuous-time Fourier transform pairs, Parseval theorem, and Laplace ROC stability.',
      studentId: 2,
      departmentId: 2,
      semesterId: 4,
      subjectId: 5,
      categoryId: 1,
      unitNumber: 2,
      fileName: 'ec401-fourier-laplace-notes.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 167,
      tags: 'signals,fourier,laplace,ece',
      body: [
        'Course: EC401 - Signals & Systems (Unit 2)',
        'Formula Summary:',
        '- Continuous-Time Fourier Transform (CTFT) linearity & duality.',
        '- Convolution property: time-domain convolution = frequency multiplication.',
        '- Laplace ROC rules for causal and stable LTI systems.',
      ],
    },
    {
      title: 'Thermodynamics Laws, Entropy & Carnot Cycle Solved Assignment',
      description:
        'Complete worked solutions for Tutorial Set 3 covering first/second law steady-flow energy equations and reversible heat engine efficiency.',
      studentId: 2,
      departmentId: 3,
      semesterId: 3,
      subjectId: 7,
      categoryId: 4,
      unitNumber: 1,
      fileName: 'me302-thermodynamics-assignment.pdf',
      fileType: 'PDF',
      status: 'approved',
      downloadCount: 74,
      tags: 'thermodynamics,carnot,entropy,mechanical',
      body: [
        'Course: ME302 - Engineering Thermodynamics (Unit 1)',
        'Solved Problems:',
        '- Steady-flow turbine enthalpy and shaft work balance.',
        '- Carnot cycle efficiency between reservoir temperatures T_H and T_C.',
        '- Clausius inequality and entropy generation in irreversible processes.',
      ],
    },
    {
      title: '8086 Microprocessor Instruction Set & Interrupt Vector Slides',
      description:
        'Clean lecture slide deck summarizing 8086 memory segmentation, addressing modes, and hardware/software interrupt handling.',
      studentId: 2,
      departmentId: 2,
      semesterId: 5,
      subjectId: 6,
      categoryId: 5,
      unitNumber: 2,
      fileName: 'ec502-8086-slides.pdf',
      fileType: 'PDF',
      status: 'pending',
      downloadCount: 0,
      tags: '8086,microprocessor,assembly,slides',
      body: [
        'Course: EC502 - Microprocessors & Interfacing (Unit 2)',
        'Pending admin moderation review.',
        'Covers 20-bit physical address calculation and IVT layout.',
      ],
    },
    {
      title: 'Capital Budgeting, NPV & IRR Case Study Workbook',
      description:
        'Corporate finance workbook with Excel-ready discounted cash flow tables, WACC derivation, and sensitivity analysis templates.',
      studentId: 1,
      departmentId: 4,
      semesterId: 2,
      subjectId: 8,
      categoryId: 4,
      unitNumber: 3,
      fileName: 'ba201-npv-irr-workbook.pdf',
      fileType: 'PDF',
      status: 'pending',
      downloadCount: 0,
      tags: 'finance,npv,irr,wacc,bba',
      body: [
        'Course: BA201 - Corporate Finance & Accounting (Unit 3)',
        'Pending admin moderation review.',
        'Includes capital budgeting decision rules and cash flow schedules.',
      ],
    },
  ];

  const storageMeta = getStorageMetadata();
  for (let i = 0; i < sampleNotes.length; i += 1) {
    const note = sampleNotes[i];
    const storageKey = `samples/${note.fileName}`;
    const pdfBuf = buildSamplePdfBuffer(note.title, `CampusNotes Academic Resource | ${note.tags}`, note.body);
    await storeFileBuffer(storageKey, pdfBuf, 'application/pdf');
    const fileHash = crypto.createHash('sha256').update(pdfBuf).digest('hex');

    await db.execute(
      `INSERT INTO notes (
        title, description, student_id, department_id, semester_id, subject_id,
        category_id, unit_number, file_name, original_name, file_type, file_size_bytes,
        storage_provider, storage_key, file_hash, status, download_count, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        note.title,
        note.description,
        note.studentId,
        note.departmentId,
        note.semesterId,
        note.subjectId,
        note.categoryId,
        note.unitNumber,
        note.fileName,
        note.fileName,
        note.fileType,
        pdfBuf.length,
        storageMeta.provider,
        storageKey,
        fileHash,
        note.status,
        note.downloadCount,
        note.tags,
      ]
    );
  }

  // Reviews
  await db.execute(
    'INSERT INTO reviews (note_id, student_id, rating, comment) VALUES (?, ?, ?, ?)',
    [1, 2, 5, 'Super crisp AVL rotation diagrams and clean Dijkstra proof. Saved me before internals!']
  );
  await db.execute(
    'INSERT INTO reviews (note_id, student_id, rating, comment) VALUES (?, ?, ?, ?)',
    [2, 2, 5, 'Best BCNF decomposition walkthrough on the platform.']
  );
  await db.execute(
    'INSERT INTO reviews (note_id, student_id, rating, comment) VALUES (?, ?, ?, ?)',
    [5, 1, 4, 'Great Laplace ROC summary table—concise and easy to revise.']
  );

  // Bookmarks
  await db.execute('INSERT INTO bookmarks (note_id, student_id) VALUES (?, ?)', [1, 1]);
  await db.execute('INSERT INTO bookmarks (note_id, student_id) VALUES (?, ?)', [5, 1]);
  await db.execute('INSERT INTO bookmarks (note_id, student_id) VALUES (?, ?)', [2, 2]);

  // Download history
  await db.execute('INSERT INTO downloads (note_id, student_id, ip_address) VALUES (?, ?, ?)', [2, 1, '127.0.0.1']);
  await db.execute('INSERT INTO downloads (note_id, student_id, ip_address) VALUES (?, ?, ?)', [5, 1, '127.0.0.1']);
  await db.execute('INSERT INTO downloads (note_id, student_id, ip_address) VALUES (?, ?, ?)', [1, 2, '127.0.0.1']);

  // Notifications
  await db.execute(
    'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
    [
      1,
      'Notes Approved',
      'Your upload "Trees, AVL Balancing & Graph Traversals — Complete Unit 3 Guide" was approved and published.',
      'approval',
    ]
  );
  await db.execute(
    'INSERT INTO notifications (student_id, title, message, type) VALUES (?, ?, ?, ?)',
    [
      1,
      'New 5★ Review Received',
      'Meera Nair rated your DBMS Normalization notes 5 stars.',
      'review',
    ]
  );

  // Sample report for admin moderation queue
  await db.execute(
    'INSERT INTO reports (note_id, student_id, reason, details, status) VALUES (?, ?, ?, ?, ?)',
    [6, 1, 'Formatting check', 'Page 2 formula spacing could be clearer; still readable.', 'open']
  );

  // Sample discussion Q&A
  await db.execute(
    'INSERT INTO note_discussions (note_id, student_id, body, upvotes) VALUES (?, ?, ?, ?)',
    [1, 2, 'Quick question: does LR rotation always resolve to two single rotations?', 4]
  );
  await db.execute(
    'INSERT INTO note_discussions (note_id, student_id, parent_id, body, upvotes) VALUES (?, ?, ?, ?, ?)',
    [1, 1, 1, 'Yes! Left rotation on the left child followed by a right rotation on the unbalanced node.', 3]
  );

  // Initial security audit log
  await db.execute(
    'INSERT INTO audit_logs (actor_email, actor_role, action, details) VALUES (?, ?, ?, ?)',
    ['system@campusnotes.edu', 'system', 'SYSTEM_INITIALIZED', 'Database schema, SHA-256 checksums, and RBAC policies initialized']
  );

  await ensureAiLearningResources();
  await ensureNoteRequests();
}

async function ensureAiLearningResources() {
  let department = await db.queryOne('SELECT id FROM departments WHERE code = ?', ['AIML']);
  if (!department) {
    const result = await db.execute(
      'INSERT INTO departments (code, name, description) VALUES (?, ?, ?)',
      ['AIML', 'Artificial Intelligence & Machine Learning', 'Machine learning, deep learning, and reinforcement learning']
    );
    department = { id: result.insertId };
  }

  const courses = [
    { code: 'CS166', name: 'Reinforcement Learning', semester: 3 },
    { code: 'AIML301', name: 'Machine Learning', semester: 5 },
    { code: 'AIML401', name: 'Deep Learning', semester: 6 },
  ];
  const subjectsByCode = {};

  for (const course of courses) {
    let semester = await db.queryOne('SELECT id FROM semesters WHERE number = ?', [course.semester]);
    if (!semester) {
      const result = await db.execute(
        'INSERT INTO semesters (number, label) VALUES (?, ?)',
        [course.semester, `Semester ${course.semester}`]
      );
      semester = { id: result.insertId };
    }

    let subject = await db.queryOne('SELECT id FROM subjects WHERE code = ?', [course.code]);
    if (!subject) {
      const result = await db.execute(
        'INSERT INTO subjects (department_id, semester_id, code, name, credits) VALUES (?, ?, ?, ?, ?)',
        [department.id, semester.id, course.code, course.name, 4]
      );
      subject = { id: result.insertId };
    }
    subjectsByCode[course.code] = subject;
  }

  const student = await db.queryOne('SELECT id FROM students ORDER BY id ASC LIMIT 1');
  if (!student) return;

  let category = await db.queryOne('SELECT id FROM categories WHERE slug = ?', ['lecture-notes']);
  if (!category) {
    const result = await db.execute(
      'INSERT INTO categories (slug, name, description) VALUES (?, ?, ?)',
      ['lecture-notes', 'Lecture Notes', 'Unit-wise classroom and handwritten lecture notes']
    );
    category = { id: result.insertId };
  }

  const sampleNotes = [
    {
      subjectCode: 'CS166',
      title: 'Reinforcement Learning: MDPs, Bellman Equations & Q-Learning',
      description: 'An introductory guide to Markov decision processes, value functions, Bellman equations, and tabular Q-learning.',
      semester: 3,
      fileName: 'cs166-reinforcement-learning-basics.pdf',
      tags: 'reinforcement-learning,mdp,bellman,q-learning',
      body: [
        'Markov decision processes: states, actions, transitions, rewards, and discount factor.',
        'Policies, state values, action values, and the Bellman expectation equation.',
        'Q-learning updates and epsilon-greedy exploration.',
        'Worked example: learning a shortest path in a small grid world.',
      ],
    },
    {
      subjectCode: 'AIML301',
      title: 'Machine Learning Foundations: Models, Metrics & Validation',
      description: 'Core supervised learning concepts with regression, classification, evaluation metrics, and practical model validation.',
      semester: 5,
      fileName: 'aiml301-machine-learning-foundations.pdf',
      tags: 'machine-learning,regression,classification,model-validation',
      body: [
        'Supervised learning workflow: features, labels, training, validation, and test sets.',
        'Linear and logistic regression with regularization.',
        'Decision trees and ensemble methods: strengths and limitations.',
        'Evaluation with precision, recall, F1 score, and mean squared error.',
        'Overfitting, underfitting, and cross-validation.',
      ],
    },
    {
      subjectCode: 'AIML401',
      title: 'Deep Learning Essentials: Neural Networks & Backpropagation',
      description: 'A practical introduction to neural networks, gradient-based learning, convolutional models, and sequence architectures.',
      semester: 6,
      fileName: 'aiml401-deep-learning-neural-networks.pdf',
      tags: 'deep-learning,neural-networks,backpropagation,cnn',
      body: [
        'Perceptrons, activation functions, and multilayer feed-forward networks.',
        'Forward propagation, loss functions, and backpropagation with gradient descent.',
        'Convolutional neural networks for image data.',
        'Sequence models and attention-based architectures at a conceptual level.',
        'Regularization, learning rates, and validation for reliable training.',
      ],
    },
  ];

  const storageMeta = getStorageMetadata();
  for (const note of sampleNotes) {
    const existing = await db.queryOne('SELECT id FROM notes WHERE title = ?', [note.title]);
    if (existing) continue;

    const subject = subjectsByCode[note.subjectCode];
    const storageKey = `samples/${note.fileName}`;
    const pdfBuf = buildSamplePdfBuffer(note.title, `CampusNotes | ${note.subjectCode}`, note.body);
    await storeFileBuffer(storageKey, pdfBuf, 'application/pdf');
    const fileHash = crypto.createHash('sha256').update(pdfBuf).digest('hex');

    await db.execute(
      `INSERT INTO notes (
        title, description, student_id, department_id, semester_id, subject_id,
        category_id, unit_number, file_name, original_name, file_type, file_size_bytes,
        storage_provider, storage_key, file_hash, status, download_count, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        note.title,
        note.description,
        student.id,
        department.id,
        (await db.queryOne('SELECT id FROM semesters WHERE number = ?', [note.semester])).id,
        subject.id,
        category.id,
        1,
        note.fileName,
        note.fileName,
        'PDF',
        pdfBuf.length,
        storageMeta.provider,
        storageKey,
        fileHash,
        'approved',
        0,
        note.tags,
      ]
    );
  }
}

async function ensureNoteRequests() {
  const existing = await db.queryOne('SELECT COUNT(*) AS count FROM note_requests');
  if (existing && Number(existing.count) > 0) return;

  const student1 = await db.queryOne('SELECT id FROM students ORDER BY id ASC LIMIT 1');
  const student2 = await db.queryOne('SELECT id FROM students ORDER BY id DESC LIMIT 1');
  if (!student1) return;

  const reqSeeds = [
    {
      title: 'CS501 Banker Algorithm & Deadlock Avoidance Worked Numericals',
      details: 'Looking for step-by-step safety sequence tables and resource-request examples for midterm revision.',
      studentId: (student2 || student1).id,
      deptCode: 'CSE',
      subCode: 'CS501',
      status: 'open',
      fulfilledNoteId: null,
      upvotes: 7,
    },
    {
      title: 'AIML401 CNN & Transformer Attention Architecture Cheat Sheet',
      details: 'Concise diagram summary of ResNet skip connections, self-attention equations, and layer shapes.',
      studentId: student1.id,
      deptCode: 'AIML',
      subCode: 'AIML401',
      status: 'open',
      fulfilledNoteId: null,
      upvotes: 5,
    },
    {
      title: 'CS301 AVL Rotations & Dijkstra Complexity Proofs',
      details: 'Need clean Unit 3 examples covering LL/RR/LR/RL rotations.',
      studentId: (student2 || student1).id,
      deptCode: 'CSE',
      subCode: 'CS301',
      status: 'fulfilled',
      fulfilledNoteId: 1,
      upvotes: 9,
    },
  ];

  for (const item of reqSeeds) {
    const dept = await db.queryOne('SELECT id FROM departments WHERE code = ?', [item.deptCode]);
    const sub = await db.queryOne('SELECT id FROM subjects WHERE code = ?', [item.subCode]);
    await db.execute(
      `INSERT INTO note_requests (title, details, student_id, department_id, subject_id, status, fulfilled_note_id, upvotes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.title,
        item.details,
        item.studentId,
        dept?.id || null,
        sub?.id || null,
        item.status,
        item.fulfilledNoteId,
        item.upvotes,
      ]
    );
  }
}

module.exports = { seedIfEmpty };
