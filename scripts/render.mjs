import { categories, namespace, origin, owner } from './catalog.mjs';

const hero = namespace + 'assets/creative-work-1280.webp';
const categoryLabel = new Map(categories);
const tasks = [
  ['1336325094', 'Save in ComfyUI', 'Keep prompts and workflows with your images.'],
  ['1337887930', 'Edit an existing image', 'Read, verify and fix its metadata.'],
  ['1470170504', 'Find a model', 'Search Civitai by text, image or link.'],
  ['1471098019', 'Send files', 'Hand off work and verify pickup.'],
];

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);
const h = escapeHtml;
const publicUrl = (value) => value.startsWith('/') ? origin + value : value;

function shell({ title, description, path, image = hero, home = false, body }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#f4f5ef">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' ${origin}; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
  <title>${h(title)}</title>
  <meta name="description" content="${h(description)}">
  <link rel="canonical" href="${h(origin + path)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${h(title)}">
  <meta property="og:description" content="${h(description)}">
  <meta property="og:image" content="${h(publicUrl(image))}">
  <link rel="icon" type="image/png" href="${namespace}assets/favicon.png">
  <link rel="stylesheet" href="${namespace}assets/site.css">
  ${home ? `<script type="module" src="${namespace}assets/search.js"></script>` : ''}
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead wrap">
    <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">cc.</span><span>Chris Collins</span></a>
    <nav aria-label="Main">
      <a href="/#projects">Projects</a>
      <a href="https://github.com/${owner}">GitHub</a>
    </nav>
  </header>
  <main class="wrap" id="main" tabindex="-1">
    ${body}
  </main>
  <footer class="site-footer wrap">
    <a class="footer-brand" href="/">Chris Collins</a>
    <nav aria-label="Portfolio links">
      <a href="https://github.com/${owner}">GitHub profile</a>
      <a href="${namespace}catalog.json">Project catalog (JSON)</a>
    </nav>
  </footer>
</body>
</html>
`;
}

function card(project) {
  const { id, category, title, type, description, art, route, archived, action, website, repo } = project;
  const isFeatured = project.featured === 1 || project.featured === 2;
  const image = art
    ? `<img src="${h(publicUrl(art))}" alt="" width="960" height="540" loading="lazy" decoding="async">`
    : `<span class="art-letter">${h(title.slice(0, 1).toUpperCase())}</span>`;
  const searchData = h(JSON.stringify({
    title,
    type,
    description,
    slug: project.slug,
    topics: project.topics,
    intents: project.intents,
  }));
  return `<article class="project-card${isFeatured ? ' project-card--featured' : ''}" data-id="${id}" data-category="${category}" data-search="${searchData}">
    <div class="project-art art-${id}${art ? '' : ' art-generic'}" aria-hidden="true">${image}</div>
    <div class="project-copy">
      <div class="project-meta"><span>${h(type)}</span>${archived ? '<span>Archived</span>' : ''}</div>
      <h3><a href="${route}">${h(title)}</a></h3>
      <p>${h(description)}</p>
      <a class="text-link" href="${h(publicUrl(website ?? repo))}">${h(action)}</a>
    </div>
  </article>`;
}

export function renderHome(catalog) {
  const projects = catalog.projects;
  const enabled = categories.filter(([key]) => projects.some((project) => project.category === key));
  const quickTasks = tasks.flatMap(([id, label, copy]) => {
    const project = projects.find((entry) => entry.id === id && !entry.archived);
    return project ? [
      `<li><a href="${project.route}"><strong>${h(label)}</strong><span>${h(copy)}</span></a></li>`,
    ] : [];
  });
  return shell({
    title: 'Chris Collins · Software for creative work',
    description: 'Explore Chris Collins’s tools for ComfyUI and Civitai, from saving image metadata to finding models and sharing files.',
    path: '/',
    home: true,
    body: `<section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">ComfyUI &amp; Civitai tools</p>
        <h1 id="hero-title">Software for <em>creative work.</em></h1>
        <p>Keep prompts with your images, find models by example, and share files with other creators.</p>
        <a class="button button-primary" href="#projects">Explore projects</a>
      </div>
      <div class="hero-art">
        <img src="${hero}" srcset="${namespace}assets/creative-work-640.webp 640w, ${hero} 1280w"
          sizes="(max-width: 740px) 100vw, (max-width: 1320px) 50vw, 660px"
          alt="" width="1280" height="853" fetchpriority="high">
      </div>
    </section>
    ${quickTasks.length ? `<nav class="task-nav" aria-label="Explore by task">
      <ul>${quickTasks.join('')}</ul>
    </nav>` : ''}
    <section class="projects" id="projects" aria-labelledby="projects-title">
      <div class="section-heading">
        <h2 id="projects-title">Projects</h2>
        <p class="result-count" role="status" id="result-count">${projects.length} ${projects.length === 1 ? 'project' : 'projects'}</p>
      </div>
      <div class="toolbar" id="search-tools" hidden>
        <label class="search-field">
          <span class="search-icon" aria-hidden="true"></span>
          <span class="sr-only">Search projects</span>
          <input type="search" id="project-query" placeholder="Search by tool or task" autocomplete="off">
        </label>
        <div class="filters" role="group" aria-label="Project category">
          <button type="button" data-filter="all" aria-pressed="true">All</button>
          ${enabled.map(([key, label]) => `<button type="button" data-filter="${key}" aria-pressed="false">${h(label)}</button>`).join('')}
        </div>
      </div>
      <p class="empty-state" id="empty-results"${projects.length ? ' hidden' : ''}>${projects.length ? 'No projects match. Try a different task or clear the category.' : 'The public project catalog is empty.'}</p>
      <div class="project-grid" id="project-list">
        ${projects.map(card).join('\n')}
      </div>
    </section>`,
  });
}

export function renderProject(project, catalog) {
  const related = catalog.projects.find((entry) => entry.id === project.related);
  const links = [
    [project.website, project.action],
    [project.docs, 'Read documentation'],
    [project.repo, project.website ? 'GitHub repository' : 'View on GitHub'],
  ].filter(([href]) => href);
  return shell({
    title: `${project.title} · Chris Collins`,
    description: project.description,
    path: project.route,
    image: project.art ?? hero,
    body: `<nav aria-label="Breadcrumb" class="breadcrumb"><a href="/#projects">All projects</a><span>${h(categoryLabel.get(project.category))}</span></nav>
    <article class="detail">
      <div class="detail-copy">
        <p class="eyebrow">${h(project.type)}${project.archived ? ' · Archived' : ''}</p>
        <h1>${h(project.title)}</h1>
        <p class="detail-lead">${h(project.description)}</p>
        ${project.detail ? `<p class="detail-body">${h(project.detail)}</p>` : ''}
        <div class="detail-links">
          ${links.map(([href, name], index) => `<a class="button ${index === 0 ? 'button-dark' : 'button-outline'}" href="${h(publicUrl(href))}">${h(name)}</a>`).join('')}
        </div>
      </div>
      ${project.art
    ? `<div class="detail-art art-${project.id}"><img src="${h(publicUrl(project.art))}" alt="" width="960" height="540" fetchpriority="high"></div>`
    : `<div class="detail-art art-generic" aria-hidden="true"><span class="art-letter">${h(project.title.slice(0, 1).toUpperCase())}</span></div>`}
    </article>
    ${related ? `<section class="related"><h2>Related project</h2><p><a href="${related.route}">${h(related.title)}</a> · ${h(related.type)}</p></section>` : ''}`,
  });
}
