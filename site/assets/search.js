const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stop = new Set(['with', 'a', 'the', 'i', 'my', 'for', 'from', 'to', 'of', 'how', 'do', 'can', 'an', 'and', 'in', 'already']);
const tokens = (value) => normalize(value).split(' ').filter((token) => token && !stop.has(token));

const tools = document.querySelector('#search-tools');
const query = document.querySelector('#project-query');
const list = document.querySelector('#project-list');
const empty = document.querySelector('#empty-results');
const count = document.querySelector('#result-count');
const buttons = Array.from(tools.querySelectorAll('[data-filter]'));

const entries = Array.from(list.children, (element, order) => {
  const { title, description, slug, type, topics, intents } = JSON.parse(element.dataset.search);
  const strong = new Set(tokens([title, slug, type].join(' ')));
  const intentTerms = new Set(tokens(intents.join(' ')));
  const all = new Set(tokens([title, slug, type, description, ...topics, ...intents].join(' ')));
  return { element, order, strong, intentTerms, all, name: normalize(title), intents: intents.map(normalize) };
});

let selectedCategory = 'all';

function score(entry, phrase, terms) {
  if (!phrase || !terms.length) return 0;
  if (entry.name === phrase) return 10_000;
  let value = entry.name.includes(phrase) ? 100 : 0;
  let matched = 0;
  for (const term of terms) {
    if (entry.all.has(term)) {
      matched += 1;
      value += entry.strong.has(term) ? 13 : entry.intentTerms.has(term) ? 8 : 3;
    } else if (term.length >= 4 && [...entry.all].some((value) => value.startsWith(term))) {
      matched += 1;
      value += 2;
    }
  }
  if (matched < Math.max(1, Math.ceil(terms.length * 0.45))) return -1;
  const exactIntent = entry.intents.some((intent) => intent.includes(phrase));
  return value + (exactIntent ? 55 : 0) + matched * 10 - (terms.length - matched) * 3;
}

function filter() {
  const phrase = normalize(query.value.slice(0, 160));
  const terms = [...new Set(tokens(phrase))];
  const ranked = entries.map((entry) => ({
    ...entry,
    score: selectedCategory === 'all' || selectedCategory === entry.element.dataset.category ? score(entry, phrase, terms) : -1,
  }));
  ranked.sort((a, b) => b.score - a.score || a.order - b.order);
  let matches = 0;
  const fragment = document.createDocumentFragment();
  for (const entry of ranked) {
    entry.element.hidden = entry.score < 0;
    if (!entry.element.hidden) matches += 1;
    fragment.append(entry.element);
  }
  list.append(fragment);
  count.textContent = matches === 1 ? '1 project' : `${matches} projects`;
  empty.hidden = matches !== 0;
}

if (entries.length) {
  tools.hidden = false;
  query.addEventListener('input', filter);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      selectedCategory = button.dataset.filter;
      for (const chip of buttons) chip.setAttribute('aria-pressed', String(chip === button));
      filter();
    });
  }
}
