const db = require('../config/db');
const env = require('../config/env');

async function summarizeNote(req, res) {
  try {
    const { noteId, text } = req.body || {};
    let note = null;
    if (noteId) {
      note = await db.queryOne(
        `SELECT n.*, sub.code AS subject_code, sub.name AS subject_name, d.name AS department_name
         FROM notes n
         JOIN subjects sub ON sub.id = n.subject_id
         JOIN departments d ON d.id = n.department_id
         WHERE n.id = ?`,
        [Number(noteId)]
      );
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const response = await fetch(`${env.pythonAiUrl}/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: note?.title || 'Study Material',
          content: text || note?.description || '',
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (response.ok) {
        const data = await response.json();
        return res.json({ source: 'python-ai', ...data });
      }
    } catch {
      // Fallback to built-in study synthesizer
    }

    const sourceTitle = note?.title || 'Academic Study Note';
    const sourceDesc = text || note?.description || 'Core unit concepts and exam revision takeaways.';
    const tags = note?.tags ? String(note.tags).split(',').map((t) => t.trim()).filter(Boolean) : [];

    const bullets = [
      `Core Focus: ${sourceTitle}`,
      note
        ? `Course Mapping: ${note.subject_code} (${note.subject_name}) — Unit ${note.unit_number}`
        : 'Structured for rapid exam revision',
      `Key Synthesis: ${sourceDesc}`,
      tags.length
        ? `High-Yield Concepts: ${tags.join(' • ')}`
        : 'Recommended Practice: Review solved examples and edge cases.',
    ];

    const flashcards = [
      {
        front: note ? `${note.subject_code} • Unit ${note.unit_number} Focus` : 'Primary Topic',
        back: sourceTitle,
      },
      {
        front: 'Key Exam Synthesis',
        back: sourceDesc,
      },
      {
        front: tags.length ? `Define & apply: ${tags[0].toUpperCase()}` : 'Revision Strategy',
        back: tags.length
          ? `Core concept in ${note?.subject_name || 'this unit'} alongside ${tags.slice(1, 4).join(', ') || 'worked examples'}.`
          : 'Work through step-by-step derivations and past question patterns.',
      },
    ];

    const mcqs = [
      {
        question: `Which topic is central to "${sourceTitle}"?`,
        options: [
          tags[0] ? `${tags[0].toUpperCase()} fundamentals & complexity` : 'Core theoretical principles',
          'Unrelated hardware assembly',
          'Deprecated legacy syntax',
          'None of the above',
        ],
        answerIndex: 0,
      },
      {
        question: note
          ? `Which subject code corresponds to "${note.subject_name}"?`
          : 'What is the most effective way to revise unit notes before exams?',
        options: note
          ? [note.subject_code, 'ZZ999', 'CS000', 'MA100']
          : ['Active recall with unit summaries & past papers', 'Skipping worked examples', 'Memorizing page numbers', 'Ignoring edge cases'],
        answerIndex: 0,
      },
    ];

    return res.json({
      source: 'built-in-assistant',
      summary: bullets,
      flashcards,
      mcqs,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'AI assistant failed' });
  }
}

module.exports = { summarizeNote };
