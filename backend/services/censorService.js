const PUBLISHER_PATTERNS = [
  // International Academic & Tech Publishers
  { term: 'Pearson', re: /\bpearson(?:\s+education)?\b/i, weight: 28 },
  { term: 'Addison-Wesley', re: /\baddison[\s-]*wesley\b/i, weight: 28 },
  { term: 'Prentice Hall', re: /\bprentice\s+hall\b/i, weight: 28 },
  { term: 'McGraw-Hill', re: /\bmcgraw[\s-]*hill\b/i, weight: 28 },
  { term: 'TMH', re: /\btata\s+mcgraw|\btmh\b/i, weight: 26 },
  { term: "O'Reilly", re: /\bo['’]reilly\b/i, weight: 28 },
  { term: 'Packt', re: /\bpackt(?:\s+publishing)?\b/i, weight: 25 },
  { term: 'Manning', re: /\bmanning\s+publications?\b/i, weight: 26 },
  { term: 'No Starch Press', re: /\bno\s+starch\s+press\b/i, weight: 26 },
  { term: 'Apress', re: /\bapress\b/i, weight: 26 },
  { term: 'Wiley', re: /\bjohn\s+wiley|\bwiley\b/i, weight: 28 },
  { term: 'Sybex', re: /\bsybex\b/i, weight: 24 },
  { term: 'Springer', re: /\bspringer(?:\s+nature)?\b/i, weight: 28 },
  { term: 'Palgrave Macmillan', re: /\bpalgrave\s+macmillan\b/i, weight: 24 },
  { term: 'Cengage', re: /\bcengage(?:\s+learning)?\b/i, weight: 28 },
  { term: 'Thomson', re: /\bthomson\s+learning\b/i, weight: 24 },
  { term: 'Elsevier', re: /\belsevier\b/i, weight: 28 },
  { term: 'Morgan Kaufmann', re: /\bmorgan\s+kaufmann\b/i, weight: 26 },
  { term: 'Academic Press', re: /\bacademic\s+press\b/i, weight: 24 },
  { term: 'Oxford University Press', re: /\boxford\s+university\s+press\b/i, weight: 28 },
  { term: 'Cambridge University Press', re: /\bcambridge\s+university\s+press\b/i, weight: 28 },
  { term: 'MIT Press', re: /\bmit\s+press\b/i, weight: 28 },
  { term: 'Princeton University Press', re: /\bprinceton\s+university\s+press\b/i, weight: 26 },
  { term: 'Taylor & Francis', re: /\btaylor\s*(?:&|and)\s*francis\b/i, weight: 26 },
  { term: 'Routledge', re: /\broutledge\b/i, weight: 24 },
  { term: 'CRC Press', re: /\bcrc\s+press\b/i, weight: 24 },
  { term: 'SAGE', re: /\bsage\s+publications?\b/i, weight: 24 },
  { term: 'World Scientific', re: /\bworld\s+scientific\b/i, weight: 24 },
  { term: 'IEEE Press', re: /\bieee\s+press\b/i, weight: 24 },
  // Indian Engineering & Competitive Exam Publishers
  { term: 'S. Chand', re: /\bs\.?\s*chand\b/i, weight: 28 },
  { term: 'Arihant', re: /\barihant(?:\s+publications?)?\b/i, weight: 28 },
  { term: 'Laxmi Publications', re: /\blaxmi\s+publications?\b/i, weight: 28 },
  { term: 'Dhanpat Rai', re: /\bdhanpat\s+rai\b/i, weight: 28 },
  { term: 'Khanna Publishers', re: /\bkhanna\s+publishers?\b/i, weight: 28 },
  { term: 'Technical Publications', re: /\btechnical\s+publications?\b/i, weight: 28 },
  { term: 'Nirali Prakashan', re: /\bnirali\s+prakashan\b/i, weight: 28 },
  { term: 'TechMax', re: /\btech[\s-]*max\b/i, weight: 26 },
  { term: 'Tech-Neo', re: /\btech[\s-]*neo\b/i, weight: 26 },
  { term: 'Vikas Publishing', re: /\bvikas\s+publishing\b/i, weight: 26 },
  { term: 'PHI Learning', re: /\bphi\s+learning|prentice\s+hall\s+of\s+india\b/i, weight: 28 },
  { term: 'Himalaya Publishing', re: /\bhimalaya\s+publishing\b/i, weight: 26 },
  { term: 'Kataria & Sons', re: /\bkataria\s*(?:&|and)\s*sons\b/i, weight: 26 },
  { term: 'Made Easy', re: /\bmade\s+easy\b/i, weight: 26 },
  { term: 'GATE Academy', re: /\bgate\s+academy\b/i, weight: 24 },
  { term: 'Oswaal', re: /\boswaal(?:\s+books?)?\b/i, weight: 26 },
  { term: 'Educart', re: /\beducart\b/i, weight: 24 },
  { term: 'MTG', re: /\bmtg\s+learning\b/i, weight: 24 },
  { term: 'Disha Publications', re: /\bdisha\s+publications?\b/i, weight: 26 },
  { term: 'BS Publications', re: /\bbs\s+publications?\b/i, weight: 26 },
  { term: 'Kalyani Publishers', re: /\bkalyani\s+publishers?\b/i, weight: 26 },
  { term: 'New Age International', re: /\bnew\s+age\s+international\b/i, weight: 26 },
  { term: 'Dreamtech', re: /\bdreamtech\s+press\b/i, weight: 26 },
  { term: 'BPB Publications', re: /\bbpb\s+publications?\b/i, weight: 28 },
  { term: 'Universities Press', re: /\buniversities\s+press\b/i, weight: 26 },
  { term: 'Orient BlackSwan', re: /\borient\s+blackswan\b/i, weight: 26 },
];

const PIRACY_AND_BOOK_PATTERNS = [
  { term: 'Full Textbook', re: /\b(full|complete|entire)\s+(text\s*book|book|edition|pdf\s+book)\b/i, weight: 45, category: 'piracy' },
  { term: 'Pirated Copy', re: /\bpirated|cracked\s+pdf\b/i, weight: 55, category: 'piracy' },
  { term: 'LibGen', re: /\blibgen|library\s+genesis\b/i, weight: 60, category: 'piracy' },
  { term: 'Z-Library', re: /\bz[\s-]*library|zlibrary|\b1lib\b/i, weight: 60, category: 'piracy' },
  { term: "Anna's Archive", re: /\banna['’]?s\s+archive\b/i, weight: 60, category: 'piracy' },
  { term: 'Sci-Hub', re: /\bsci[\s-]*hub\b/i, weight: 55, category: 'piracy' },
  { term: 'PDFDrive', re: /\bpdf\s*drive\b/i, weight: 50, category: 'piracy' },
  { term: 'OceanOfPDF', re: /\bocean\s*of\s*pdf\b/i, weight: 55, category: 'piracy' },
  { term: 'Dokumen/Vdoc', re: /\b(dokumen|vdoc)\.pub\b/i, weight: 50, category: 'piracy' },
  { term: 'BookSC/BookZZ', re: /\b(booksc|bookzz)\b/i, weight: 55, category: 'piracy' },
  { term: 'Scanned Book Copy', re: /\bscanned\s+(book|textbook|edition)\b/i, weight: 42, category: 'edition_watermark' },
  { term: 'Unauthorized Copy', re: /\bunauthorized\s+(copy|distribution|reproduction)\b/i, weight: 45, category: 'piracy' },
  { term: 'Commercial eBook', re: /\be[\s-]?book\s+(free|download|pdf|full)\b/i, weight: 45, category: 'piracy' },
  { term: 'All Rights Reserved', re: /\ball\s+rights\s+reserved\b/i, weight: 32, category: 'edition_watermark' },
  { term: 'Retail / Intl Edition', re: /\b(retail|international\s+student)\s+edition\b/i, weight: 35, category: 'edition_watermark' },
  { term: 'Solutions Manual', re: /\b(instructor|teacher)['’]?s?\s+(solutions?\s+)?manual\b/i, weight: 50, category: 'solution_manual' },
  { term: 'Test Bank', re: /\btest\s+bank\b/i, weight: 48, category: 'solution_manual' },
];

const ISBN_RE = /\b(?:ISBN(?:-1[03])?:?\s*)?(?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dX]\b/i;

function hasStrongIsbn(text) {
  if (!/\bisbn\b/i.test(text)) return false;
  return ISBN_RE.test(text);
}

/**
 * Trained Publication Book & Copyright Censor (v2.0)
 * Evaluates metadata + extracted file snippet using weighted scoring (0–100).
 */
function checkPublicationBookCensor({ title = '', description = '', tags = '', originalName = '', snippet = '' } = {}) {
  const combined = [title, description, tags, originalName, snippet]
    .filter(Boolean)
    .join(' \n ');

  const matchedPublishers = [];
  const matchedPiracy = [];
  const categories = new Set();
  let riskScore = 0;

  for (const p of PUBLISHER_PATTERNS) {
    if (p.re.test(combined)) {
      matchedPublishers.push(p.term);
      riskScore += p.weight;
      categories.add('publisher');
    }
  }

  for (const p of PIRACY_AND_BOOK_PATTERNS) {
    if (p.re.test(combined)) {
      matchedPiracy.push(p.term);
      riskScore += p.weight;
      categories.add(p.category);
    }
  }

  const isbnFound = hasStrongIsbn(combined);
  if (isbnFound) {
    riskScore += 30;
    categories.add('isbn');
  }

  riskScore = Math.min(100, riskScore);

  const reasons = [];
  if (isbnFound) reasons.push('Contains a publication ISBN number.');
  if (matchedPublishers.length > 0) {
    reasons.push(`Mentions commercial publisher(s): ${matchedPublishers.join(', ')}.`);
  }
  if (matchedPiracy.length > 0) {
    reasons.push(`Matches restricted publication signature(s): ${matchedPiracy.join(', ')}.`);
  }

  const matchedTerms = [...new Set([...matchedPublishers, ...matchedPiracy, ...(isbnFound ? ['ISBN'] : [])])];

  if (riskScore >= 50) {
    return {
      flagged: true,
      severity: 'blocked',
      riskScore,
      confidence: riskScore >= 75 ? 'high' : 'medium',
      categories: [...categories],
      reasons,
      matchedTerms,
      message: `Blocked by Publication Book Censor (Risk ${riskScore}/100): copyrighted or commercial textbooks cannot be uploaded (${matchedTerms.join(', ')}). Share original student notes or summaries instead.`,
    };
  }

  if (riskScore >= 20) {
    return {
      flagged: true,
      severity: 'warning',
      riskScore,
      confidence: 'low',
      categories: [...categories],
      reasons,
      matchedTerms,
      message: `Flagged for copyright review (Risk ${riskScore}/100 — ${matchedTerms.join(', ')}). Ensure this contains original student notes, not scanned book pages.`,
    };
  }

  return {
    flagged: false,
    severity: 'none',
    riskScore,
    confidence: 'high',
    categories: [],
    reasons: [],
    matchedTerms: [],
    message: 'Passed Publication Book Censor.',
  };
}

module.exports = {
  checkPublicationBookCensor,
  PUBLISHER_COUNT: PUBLISHER_PATTERNS.length,
  SIGNATURE_COUNT: PIRACY_AND_BOOK_PATTERNS.length,
};
