-- CampusNotes Sample Seed Data (MySQL)
USE campusnotes;

INSERT IGNORE INTO departments (id, code, name, description) VALUES
(1, 'CSE', 'Computer Science & Engineering', 'Algorithms, systems, AI, and software engineering'),
(2, 'ECE', 'Electronics & Communication', 'VLSI, embedded systems, signal processing, and RF'),
(3, 'ME', 'Mechanical Engineering', 'Thermodynamics, fluid mechanics, CAD, and robotics'),
(4, 'BBA', 'Business Administration', 'Finance, organizational behavior, economics, and strategy'),
(5, 'AIML', 'Artificial Intelligence & Machine Learning', 'Machine learning, deep learning, and reinforcement learning');

INSERT IGNORE INTO semesters (id, number, label) VALUES
(1, 1, 'Semester 1'),
(2, 2, 'Semester 2'),
(3, 3, 'Semester 3'),
(4, 4, 'Semester 4'),
(5, 5, 'Semester 5'),
(6, 6, 'Semester 6'),
(7, 7, 'Semester 7'),
(8, 8, 'Semester 8');

INSERT IGNORE INTO categories (id, slug, name, description) VALUES
(1, 'lecture-notes', 'Lecture Notes', 'Unit-wise classroom and handwritten lecture notes'),
(2, 'question-papers', 'Question Papers', 'Previous semester examination and midterm papers'),
(3, 'lab-manuals', 'Lab Manuals', 'Practical records, code listings, and experiment guides'),
(4, 'assignments', 'Assignments', 'Solved tutorials, problem sets, and project briefs'),
(5, 'slides', 'Presentation Slides', 'Faculty decks and seminar slide decks');

INSERT IGNORE INTO subjects (id, department_id, semester_id, code, name, credits) VALUES
(1, 1, 3, 'CS301', 'Data Structures & Algorithms', 4),
(2, 1, 4, 'CS402', 'Database Management Systems', 4),
(3, 1, 5, 'CS501', 'Operating Systems', 4),
(4, 1, 6, 'CS603', 'Cloud Computing & Distributed Systems', 3),
(5, 2, 4, 'EC401', 'Signals & Systems', 4),
(6, 3, 3, 'ME302', 'Engineering Thermodynamics', 4),
(7, 4, 2, 'BA201', 'Corporate Finance & Accounting', 3),
(8, 5, 3, 'CS166', 'Reinforcement Learning', 4),
(9, 5, 5, 'AIML301', 'Machine Learning', 4),
(10, 5, 6, 'AIML401', 'Deep Learning', 4);
