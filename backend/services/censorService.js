const PUBLISHER_PATTERNS = [
  { term: 'Pearson', re: /\bpearson(?:\s+education)?\b/i },
  { term: 'McGraw-Hill', re: /\bmcgraw[\s-]*hill\b/i },
  { term: "O'Reilly", re: /\bo['’]reilly\b/i },
  { term: 'Wiley', re: /\bjohn\s+wiley|\bwiley\b/i },
  { term: 'Springer', re: /\bspringer(?:\s+nature)?\b/i },
  { term: 'Cengage', re: /\bcengage\b/i },
  { term: 'Elsevier', re: /\belsevier\b/i },
  { term: 'Oxford University Press', re: /\boxford\s+university\s+press\b/i },
  { term: 'Cambridge University Press', re: /\bcambridge\s+university\s+press\b/i },
  { term: 'Prentice Hall', re: /\bprentice\s+hall\b/i },
  { term: 'S. Chand', re: /\bs\.?\s*chand\b/i },
  { term: 'Arihant', re: /\barihant(?:\s+publications?)?\b/i },
  { term: 'Laxmi Publications', re: /\blaxmi\s+publications?\b/i },
  { term: 'TMH', re: /\btata\s+mcgraw|\btmh\b/i },
  { term: 'Dhanpat Rai', re: /\bdhanpat\s+rai\b/i },
  { term: 'Khanna Publishers', re: /\bkhanna\s+publishers?\b/i },
];

const PIRACY_BOOK_PATTERNS = [
  { term: 'Full Textbook', re: /\b(full|complete|entire)\s+(text\s*book|book|edition|pdf\s+book)\b/i },
  { term: 'Pirated Book', re: /\bpirated\b/i },
  { term: 'LibGen', re: /\blibgen|library\s+genesis\b/i },
  { term: 'Z-Library', re: /\bz[\s-]*library|zlibrary\b/i },
  { term: 'Scanned Book Copy', re: /\bscanned\s+(book|textbook|edition)\b/i },
  { term: 'Unauthorized Copy', re: /\bunauthorized\s+(copy|distribution|reproduction)\b/i },
  { term: 'Commercial eBook', re: /\be[\s-]?book\s+(free|download|pdf|full)\b/i },
  { term: 'All Rights Reserved', re: /\ball\s+rights\s+reserved\b/i },
];

const ISBN_RE = /\b(?:ISBN(?:-1[03])?:?\s*)?(?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dX]\b/i;

function hasStrongIsbn(text) {
  if (!/\bisbn\b/i.test(text)) return false;
  return ISBN_RE.test(text);
}

/**
 * Inspects note metadata and optional file text snippet for copyrighted publication books.
 * Returns { flagged, severity: 'none' | 'warning' | 'blocked', reasons, matchedTerms }.
 */
function checkPublicationBookCensor({ title = '', description = '', tags = '', originalName = '', snippet = '' } = {}) {
  const combined = [title, description, tags, originalName, snippet]
    .filter(Boolean)
    .join(' \n ');

  const matchedPublishers = [];
  for (const p of PUBLISHER_PATTERNS) {
    if (p.re.test(combined)) matchedPublishers.push(p.term);
  }

  const matchedPiracy = [];
  for (const p of PIRACY_BOOK_PATTERNS) {
    if (p.re.test(combined)) matchedPiracy.push(p.term);
  }

  const isbnFound = hasStrongIsbn(combined);
  const reasons = [];

  if (isbnFound) reasons.push('Contains a publication ISBN number.');
  if (matchedPublishers.length > 0) {
    reasons.push(`Mentions commercial publisher(s): ${matchedPublishers.join(', ')}.`);
  }
  if (matchedPiracy.length > 0) {
    reasons.push(`Matches restricted publication phrase(s): ${matchedPiracy.join(', ')}.`);
  }

  const matchedTerms = [...new Set([...matchedPublishers, ...matchedPiracy, ...(isbnFound ? ['ISBN'] : [])])];

  // Block outright if clearly a copyrighted/pirated publication book
  const isBlocked =
    matchedPiracy.length > 0 ||
    (isbnFound && matchedPublishers.length > 0) ||
    matchedPublishers.length >= 2;

  if (isBlocked) {
    return {
      flagged: true,
      severity: 'blocked',
      reasons,
      matchedTerms,
      message: `Blocked by Publication Book Censor: copyrighted or full commercial textbooks cannot be uploaded (${matchedTerms.join(', ')}). Share your own summary notes or references instead.`,
    };
  }

  if (matchedTerms.length > 0) {
    return {
      flagged: true,
      severity: 'warning',
      reasons,
      matchedTerms,
      message: `Flagged for copyright review (${matchedTerms.join(', ')}). Ensure this contains original student notes or allowed references, not scanned book pages.`,
    };
  }

  return {
    flagged: false,
    severity: 'none',
    reasons: [],
    matchedTerms: [],
    message: 'Passed Publication Book Censor.',
  };
}

module.exports = {
  checkPublicationBookCensor,
};
