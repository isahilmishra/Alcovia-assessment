const { authorize } = require('../auth');
const { ToolError } = require('../errors');

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'get', 'how', 'i', 'in',
  'is', 'it', 'my', 'of', 'on', 'or', 'the', 'there', 'to', 'what', 'when',
  'where', 'who', 'with', 'you', 'your'
]);

function stemToken(token) {
  if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith('es')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s')) return token.slice(0, -1);
  return token;
}

function tokenize(text) {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tokens = [];
  for (const w of words) {
    if (STOP_WORDS.has(w)) continue;
    tokens.push(stemToken(w));
  }
  return [...new Set(tokens)];
}

function searchFaqs(state, caller, args) {
  const { role } = authorize(state, caller);

  const rawQuery = args.query.trim();
  if (!rawQuery) {
    throw new ToolError('invalid_request', 'query must not be empty');
  }

  const queryTokens = tokenize(rawQuery);
  if (queryTokens.length === 0) {
    return { results: [] };
  }

  const minMatches =
    queryTokens.length <= 2 ? queryTokens.length : Math.ceil(queryTokens.length * 0.6);
  const lowerQuery = rawQuery.toLowerCase();

  const visibleFaqs = state.faqs.filter((f) => role === 'coach' || f.audience === 'all');

  const scored = [];
  for (const faq of visibleFaqs) {
    const qLower = faq.question.toLowerCase();
    const qTokens = new Set(tokenize(faq.question));
    const aTokens = new Set(tokenize(faq.answer));

    let qHits = 0;
    let totalHits = 0;
    for (const qt of queryTokens) {
      const inQ = qTokens.has(qt);
      const inA = aTokens.has(qt);
      if (inQ) qHits += 1;
      if (inQ || inA) totalHits += 1;
    }

    if (totalHits < minMatches) continue;

    const exactPhraseBonus = qLower.includes(lowerQuery) ? 100 : 0;
    const score = exactPhraseBonus + qHits * 3 + totalHits;
    scored.push({ faq, score });
  }

  scored.sort((a, b) => b.score - a.score || b.faq.updated_at.localeCompare(a.faq.updated_at));

  return {
    results: scored.map(({ faq }) => ({
      faq_id: faq.faq_id,
      question: faq.question,
      answer: faq.answer,
      updated_at: faq.updated_at
    }))
  };
}

module.exports = { searchFaqs };

