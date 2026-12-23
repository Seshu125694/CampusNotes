export const FORMULA_SHEETS = [
  {
    id: 'dsa',
    subjectCode: 'CS301',
    title: 'Data Structures & Algorithms',
    color: 'from-indigo-600 to-blue-600',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    pdfFile: 'cs301-unit3-trees-graphs.pdf',
    items: [
      {
        heading: 'Time Complexity Quick Matrix',
        rows: [
          ['Binary Search', 'O(log n)', 'O(1)'],
          ['Merge Sort', 'O(n log n)', 'O(n)'],
          ['Quick Sort (avg / worst)', 'O(n log n) / O(n²)', 'O(log n)'],
          ['Heap Sort', 'O(n log n)', 'O(1)'],
          ['BFS / DFS Traversal', 'O(V + E)', 'O(V)'],
          ['Dijkstra (Min-Heap)', 'O((V + E) log V)', 'O(V)'],
        ],
      },
      {
        heading: 'AVL Tree Rotations',
        points: [
          'Balance Factor = height(left) − height(right) ∈ {−1, 0, +1}.',
          'LL imbalance → Single Right Rotation.',
          'RR imbalance → Single Left Rotation.',
          'LR imbalance → Left rotate left child, then Right rotate root.',
          'RL imbalance → Right rotate right child, then Left rotate root.',
        ],
      },
    ],
  },
  {
    id: 'dbms',
    subjectCode: 'CS402',
    title: 'Database Management & SQL',
    color: 'from-emerald-600 to-teal-600',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pdfFile: 'cs402-unit2-normalization-acid.pdf',
    items: [
      {
        heading: 'Normal Forms Checklist',
        points: [
          '1NF: Atomic column values; no repeating groups.',
          '2NF: In 1NF + no partial dependency on a composite primary key.',
          '3NF: In 2NF + no transitive dependency (non-key → non-key).',
          'BCNF: For every functional dependency X → Y, X must be a superkey.',
        ],
      },
      {
        heading: 'ACID Transaction Properties',
        points: [
          'Atomicity: All operations commit together or roll back completely.',
          'Consistency: Database moves from one valid constraint state to another.',
          'Isolation: Concurrent transactions do not expose dirty intermediate reads.',
          'Durability: Committed changes survive crashes via write-ahead logs (WAL).',
        ],
      },
    ],
  },
  {
    id: 'os',
    subjectCode: 'CS501',
    title: 'Operating Systems',
    color: 'from-violet-600 to-purple-600',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    pdfFile: 'cs501-question-papers-solved.pdf',
    items: [
      {
        heading: 'Coffman Deadlock Conditions (all 4 required)',
        points: [
          'Mutual Exclusion: At least one resource held in non-shareable mode.',
          'Hold & Wait: Process holds a resource while requesting another.',
          'No Preemption: Resources cannot be forcibly taken away.',
          'Circular Wait: Closed cycle of processes waiting on each other.',
        ],
      },
      {
        heading: 'CPU Scheduling Formulas',
        points: [
          'Turnaround Time (TAT) = Completion Time − Arrival Time.',
          'Waiting Time (WT) = Turnaround Time − Burst Time.',
          'Response Time (RT) = First CPU Allocation Time − Arrival Time.',
          'Effective Access Time (TLB) = h(t + m) + (1 − h)(t + 2m).',
        ],
      },
    ],
  },
  {
    id: 'aiml',
    subjectCode: 'AIML301 / 401',
    title: 'AI, Machine Learning & Deep Learning',
    color: 'from-fuchsia-600 to-pink-600',
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
    pdfFile: 'aiml301-machine-learning-foundations.pdf',
    items: [
      {
        heading: 'Core ML & DL Equations',
        points: [
          'Linear Regression MSE: L = (1/n) Σ (yᵢ − ŷᵢ)².',
          'Sigmoid: σ(z) = 1 / (1 + e⁻ᶻ), range (0, 1).',
          'ReLU: f(z) = max(0, z); mitigates vanishing gradients.',
          'Softmax: pᵢ = e^(zᵢ) / Σ e^(zⱼ); multi-class probabilities.',
          'Cross-Entropy Loss: L = − Σ yᵢ log(pᵢ).',
          'Bellman Optimality (RL): Q*(s, a) = r + γ max Q*(s′, a′).',
        ],
      },
    ],
  },
  {
    id: 'cloud',
    subjectCode: 'CS603',
    title: 'Cloud Computing & AWS',
    color: 'from-sky-600 to-cyan-600',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    pdfFile: 'cs603-aws-cloud-lab-manual.pdf',
    items: [
      {
        heading: 'AWS Core Services Matrix',
        rows: [
          ['AWS S3', 'Object Storage', 'PDFs, DOCX, backups'],
          ['AWS EC2', 'Compute VMs', 'Node.js API servers'],
          ['AWS RDS', 'Managed SQL', 'MySQL / PostgreSQL'],
          ['AWS IAM', 'Access Control', 'Least-privilege roles'],
          ['CloudWatch', 'Observability', 'Logs, metrics, alarms'],
        ],
      },
    ],
  },
  {
    id: 'ece-me',
    subjectCode: 'EC401 / ME302',
    title: 'Signals & Thermodynamics',
    color: 'from-amber-500 to-orange-600',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    pdfFile: 'ec401-fourier-laplace-notes.pdf',
    items: [
      {
        heading: 'High-Yield Formulas',
        points: [
          'Continuous Fourier Transform: X(ω) = ∫ x(t)e⁻ʲωᵗ dt.',
          'Parseval Energy: ∫ |x(t)|² dt = (1/2π) ∫ |X(ω)|² dω.',
          'First Law of Thermodynamics (Closed): ΔU = Q − W.',
          'Carnot Efficiency: η = 1 − (T_C / T_H) (temperatures in Kelvin).',
          'Clausius Inequality: ∮ (δQ / T) ≤ 0.',
        ],
      },
    ],
  },
];

export const OFFLINE_STARTER_PDFS = [
  { code: 'CS166', title: 'Reinforcement Learning Basics', file: 'cs166-reinforcement-learning-basics.pdf' },
  { code: 'AIML301', title: 'Machine Learning Foundations', file: 'aiml301-machine-learning-foundations.pdf' },
  { code: 'AIML401', title: 'Deep Learning & Neural Networks', file: 'aiml401-deep-learning-neural-networks.pdf' },
  { code: 'CS301', title: 'Trees, AVL & Graph Traversals', file: 'cs301-unit3-trees-graphs.pdf' },
  { code: 'CS402', title: 'Normalization & ACID Properties', file: 'cs402-unit2-normalization-acid.pdf' },
  { code: 'CS501', title: 'Operating Systems Solved Papers', file: 'cs501-question-papers-solved.pdf' },
  { code: 'CS603', title: 'AWS Cloud Lab Manual', file: 'cs603-aws-cloud-lab-manual.pdf' },
  { code: 'EC401', title: 'Fourier & Laplace Cheat Sheet', file: 'ec401-fourier-laplace-notes.pdf' },
  { code: 'ME302', title: 'Thermodynamics Assignment', file: 'me302-thermodynamics-assignment.pdf' },
  { code: 'BA201', title: 'NPV & IRR Finance Workbook', file: 'ba201-npv-irr-workbook.pdf' },
];
