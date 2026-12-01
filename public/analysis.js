const monthNames = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december"
];
const months = monthNames.map(month => month.slice(0, 3) + (month.length > 3 ? `(?:${month.slice(3)})?` : "")).join("|");
const year = "[12]\\d{3}";
const day = "\\d{1,2}";
const datePattern = new RegExp([
    `\\b(${year})-(${day})-(${day})\\b`,
    `\\b(${day})([./-])(${day})\\5(${year})\\b`,
    `\\b(${day})(?:st|nd|rd|th)?\\s+(${months})\\.?\\s*,?\\s*(${year})\\b`,
    `\\b(${months})\\.?\\s+(${day})(?:st|nd|rd|th)?\\s*,?\\s*(${year})\\b`
].join("|"), "gi");

export const cueRules = [
    ["Uncertainty", /\b(?:could not (?:confirm|identify|verify)|unable to (?:confirm|identify|verify)|unclear|estimated|approximately|may (?:have|show|indicate|suggest)|could not recall|unverified)\b/i],
    ["Missing material", /\b(?:not (?:yet )?(?:available|received|attached|recovered)|missing (?:page|attachment|recording|footage)|pending receipt|unavailable)\b/i],
    ["Follow-up", /\b(?:requested|follow[- ]up|pending review|to be (?:reviewed|collected|verified)|awaiting)\b/i]
];

function monthNumber(name) {
    return monthNames.findIndex(month => month.startsWith(name.toLowerCase().slice(0, 3))) + 1;
}

export function dateKeys(text) {
    const dates = new Set();
    for (const match of text.matchAll(datePattern)) {
        const [, isoYear, isoMonth, isoDay, numericDay, , numericMonth, numericYear,
            namedDay, namedMonth, namedYear, reverseMonth, reverseDay, reverseYear] = match;
        const y = Number(isoYear ?? numericYear ?? namedYear ?? reverseYear);
        const m = Number(isoMonth ?? numericMonth ?? monthNumber(namedMonth ?? reverseMonth ?? ""));
        const d = Number(isoDay ?? numericDay ?? namedDay ?? reverseDay);
        const timestamp = new Date(Date.UTC(y, m - 1, d));
        if (timestamp.getUTCFullYear() === y && timestamp.getUTCMonth() === m - 1 && timestamp.getUTCDate() === d) {
            dates.add(timestamp.toISOString().slice(0, 10));
        }
    }
    return [...dates];
}

function splitLarge(text, limit) {
    const parts = [];
    let remaining = text.trim();
    while (remaining.length > limit) {
        const window = remaining.slice(0, limit);
        const punctuation = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "));
        const whitespace = window.lastIndexOf(" ");
        const cutoff = punctuation > 150 ? punctuation + 1 : whitespace > 0 ? whitespace : limit;
        parts.push(remaining.slice(0, cutoff).trim());
        remaining = remaining.slice(cutoff).trimStart();
    }
    if (remaining) parts.push(remaining);
    return parts;
}

export function makeDocument(id, name, type, pages, sample = false) {
    const passages = [];
    pages.forEach(({page, text}) => {
        const blocks = text.replace(/\r\n?/g, "\n").split(/\n[\t ]*\n+/);
        blocks.flatMap(block => splitLarge(block.replace(/[\t ]+/g, " "), 640)).filter(Boolean)
            .forEach((body, index) => passages.push({
                id: `${id}-${passages.length + 1}`, documentId: id, name, page, index: index + 1, body
            }));
    });
    return {id, name, type, sample, passages};
}

export function timelineFor(passages) {
    return passages.flatMap(passage => dateKeys(passage.body).map(date => ({passage, date})))
        .sort((a, b) => a.date.localeCompare(b.date));
}

export function cuesFor(passages) {
    return passages.map(passage => ({
        passage, cues: cueRules.filter(([, pattern]) => pattern.test(passage.body)).map(([label]) => label)
    })).filter(entry => entry.cues.length);
}

const stopwords = new Set("a an and are as at be by can could did do does for from had has have how i in is it of on or should that the this to was were what when where which who will with would".split(" "));
const tokens = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(token => !stopwords.has(token)) ?? [];

export function keywordSearch(question, passages) {
    const terms = [...new Set(tokens(question))];
    if (!terms.length) return [];
    return passages.map(passage => {
        const body = new Set(tokens(passage.body));
        const score = terms.filter(term => body.has(term) || (term.length > 3 && body.has(term + "s")) ||
            (term.endsWith("s") && body.has(term.slice(0, -1)))).length;
        return {passage, score};
    }).filter(item => item.score > 0).sort((a,b) => b.score - a.score).slice(0, 6);
}

export function citation(passage) {
    return `${passage.name} · ${passage.page ? `p. ${passage.page}` : `passage ${passage.index}`}`;
}
