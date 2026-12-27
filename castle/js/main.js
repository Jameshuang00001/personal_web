const projects = portfolio.projects;
const twoDigits = value => String(value).padStart(2, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function photo({src, alt}) {
  const image = new Image();
  image.src = src;
  image.alt = alt;
  image.draggable = false;
  return image;
}

function createLabel(tag, text, className = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderHeader() {
  const header = document.querySelector('.masthead');
  header.innerHTML = `
    <a class="logo" href="index.html"><span></span><svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 0C17 12 20 14 32 16C20 17 17 20 16 32C15 20 12 17 0 16C12 14 15 12 16 0Z"/>
    </svg></a>
    <nav aria-label="Main">
      <a href="projects.html" class="all-projects">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round">
          <path d="M12 6Q8 3 1.6 4.8V19q5.9-1.9 10.4.9 4.5-2.8 10.4-.9V4.8Q16 3 12 6Zm0 0v13.9" />
        </svg>
        <span>Projects<sup>${twoDigits(projects.length)}</sup></span>
      </a>
      <a href="about.html">About</a>
      <a href="contact.html">Contact<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14 14 2M3 2h11v11" fill="none" stroke="currentColor" stroke-width="1.9"/></svg></a>
    </nav>`;
  header.querySelector('.logo span').textContent = portfolio.name;
  const current = location.pathname.split('/').pop() || 'index.html';
  header.querySelector(`a[href="${current}"]`)?.setAttribute('aria-current', 'page');
}

function renderProfile() {
  const bio = document.querySelector('.biography');
  const email = document.querySelector('.email');
  if (bio) bio.append(...portfolio.bio.map(text => createLabel('p', text)));
  if (email && portfolio.email) {
    const link = createLabel('a', portfolio.email);
    link.href = 'mailto:' + portfolio.email;
    email.replaceChildren(link);
  }

  const prints = document.querySelector('.prints');
  const samples = bio ? [2, 0] : [4, 5];
  for (const index of samples) {
    const project = projects[index % projects.length];
    if (project) prints.append(photo(project.images[0]));
  }
}

function projectLink(index, type) {
  const project = projects[index];
  const link = document.createElement('a');
  link.href = '#' + project.id;
  link.className = type;
  link.setAttribute('aria-haspopup', 'dialog');
  link.setAttribute('aria-label', 'Open ' + project.title);
  const label = createLabel('span', '', 'caption');
  label.append(createLabel('span', twoDigits(index + 1), 'number'),
    createLabel('span', project.title, 'title'));
  if (type === 'work') label.append(createLabel('span', project.year, 'year'));
  link.append(photo(project.images[0]), label);
  return link;
}

function setupViewer() {
  const pageTitle = document.title;
  const inCastle = document.body.classList.contains('castle');
  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.setAttribute('aria-labelledby', 'project-title');
  viewer.innerHTML = `
    <div class="viewer-bar">
      <span class="position"></span>
      <button class="close" autofocus>${inCastle ? 'Back to castle' : 'Close'} <span aria-hidden="true">×</span></button>
    </div>
    <div class="viewer-scroll">
      <article>
        <div class="project-images"></div>
        <section>
          <svg class="needle" viewBox="0 0 160 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5">
            <path d="M3 28C32 14 46 38 58 28S46 12 48 25C50 38 86 30 94 10C99-4 73 4 89 21C105 38 137 17 157 28"/>
            <path d="M65 41L90 7Q96 0 98 4T94 12Z" fill="currentColor"/>
            <path d="M91 10L95 5" stroke="var(--paper)" stroke-width="2"/>
            <path d="M119 6Q120 14 126 15Q120 16 119 24Q118 16 112 15Q118 14 119 6" stroke="none" fill="currentColor"/>
          </svg>
          <h1 id="project-title" aria-live="polite"></h1>
          <div class="meta"></div>
          <p></p>
          <div class="paging">
            <button class="prev"><span aria-hidden="true">←</span> Previous${inCastle ? " room" : ""}</button>
            <button class="next">Next${inCastle ? " room" : ""} <span aria-hidden="true">→</span></button>
          </div>
        </section>
      </article>
    </div>`;
  document.body.append(viewer);
  const find = selector => viewer.querySelector(selector);
  let index;

  function syncViewer() {
    index = projects.findIndex(project => '#' + project.id === location.hash);
    if (index < 0) {
      viewer.close();
      document.title = pageTitle;
      return;
    }
    const project = projects[index];
    document.dispatchEvent(new CustomEvent('project:open', { detail: project.id }));
    document.title = project.title + ' — ' + portfolio.name;
    const sample = project.images[0].src.startsWith('images/demo/');
    find('.position').textContent = (inCastle ? 'Room ' : 'Project ') + twoDigits(index + 1) + ' / ' + twoDigits(projects.length)
      + (sample ? ' · Sample project' : '');
    find('#project-title').textContent = project.title;
    find('.meta').textContent = [project.discipline, project.year].filter(Boolean).join('  /  ');
    find('p').textContent = project.description;
    find('.project-images').replaceChildren(...project.images.map(photo));
    find('.paging').hidden = projects.length === 1;
    if (!viewer.open) viewer.showModal();
    find('.viewer-scroll').scrollTop = 0;
  }

  function move(offset) {
    const next = (index + offset + projects.length) % projects.length;
    history.replaceState(history.state, '', '#' + projects[next].id);
    syncViewer();
  }

  function close() {
    if (history.state?.inViewer) {
      history.back();
    } else {
      history.replaceState(history.state, '', location.pathname + location.search);
      syncViewer();
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[aria-haspopup="dialog"]');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({...history.state, inViewer: true}, '', link.hash);
    syncViewer();
  });
  viewer.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer) close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  find('.close').onclick = close;
  find('.prev').onclick = () => move(-1);
  find('.next').onclick = () => move(1);
  window.addEventListener('popstate', syncViewer);
  window.addEventListener('hashchange', syncViewer);
  syncViewer();
}

renderHeader();
const grid = document.querySelector('.grid');
if (grid) grid.append(...projects.map((_, index) => projectLink(index, 'work')));
if (document.querySelector('.profile')) renderProfile();
if (grid || document.querySelector('.stage')) setupViewer();
