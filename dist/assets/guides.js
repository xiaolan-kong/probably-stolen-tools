// Shared reading controls for technical guides and the visible edition of an announcement.
(() => {
  'use strict';
  const main = document.querySelector('.guide-main');
  if (!main?.querySelector('.article-layout, .news-edition, .article-heading')) return;
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const compact = window.matchMedia('(max-width:900px), (max-height:480px)');
  const title = document.createElement('a');
  title.className = 'reading-title';
  title.href = '#main';
  title.hidden = true;
  header.querySelector('.theme-control').before(title);
  root.classList.add('reading');
  const directories = [];
  let pending = false;
  let inset = 0;
  let currentHeading;
  let linkedHeading;

  // A large Steam GIF may arrive after the browser has followed a deep link.
  // Preserve that jump during reflow, until the reader starts navigating.
  function rememberLink() {
    const target = document.getElementById(location.hash.slice(1));
    linkedHeading = target?.closest('.news-prose, .guide-section') ? target : null;
    requestUpdate();
  }
  function releaseLink() { linkedHeading = null; }

  // Scroll only the list inside the card. Moving a highlight must never scroll the article.
  function showCurrent(entry) {
    if (!entry.details.open || !entry.active || !entry.nav.clientHeight) return;
    const box = entry.nav.getBoundingClientRect();
    const row = entry.active.getBoundingClientRect();
    if (row.top < box.top || row.bottom > box.bottom) {
      entry.nav.scrollTop += row.top - box.top - Math.max(0, (box.height - row.height) / 2);
    }
  }

  for (const details of main.querySelectorAll('.article-sidebar details')) {
    const nav = details.querySelector('nav');
    const summary = details.querySelector('summary');
    const chapters = [...nav.querySelectorAll('a[href^="#"]')].map(link => ({
      link, target: document.getElementById(link.hash.slice(1))
    })).filter(chapter => chapter.target);
    if (!chapters.length) continue;
    const levels = [];
    for (const {target, link} of chapters) {
      // Steam can skip heading levels, and some announcements start at h4.
      const rank = Number(target.tagName.match(/^H([1-6])$/)?.[1]) || 2;
      while (levels.length && levels[levels.length - 1] >= rank) levels.pop();
      link.dataset.depth = String(Math.min(2, levels.length));
      levels.push(rank);
    }
    const group = document.createElement('span');
    group.className = 'toc-name';
    group.textContent = summary.textContent;
    const chapter = document.createElement('span');
    chapter.className = 'toc-chapter';
    const count = document.createElement('span');
    count.className = 'toc-count';
    summary.replaceChildren(group, chapter, count);
    const article = details.closest('.article-layout').querySelector('.guide-article');
    const entry = {details, nav, summary, article, chapters, chapter, count, active:null};
    directories.push(entry);
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      if (compact.matches && details.getBoundingClientRect().top > innerHeight * 0.28) {
        details.scrollIntoView({block:'start'});
      }
      showCurrent(entry);
    });
    nav.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash && link.hash === location.hash) rememberLink();
      if (compact.matches) details.open = false;
    });
    details.addEventListener('keydown', event => {
      if (event.key === 'Escape' && details.open) {
        details.open = false;
        summary.focus({preventScroll:true});
      }
    });
  }

  function update() {
    pending = false;
    const heading = main.querySelector('.news-edition:not([hidden]) h1, .article-heading h1');
    if (!heading) return;
    if (currentHeading !== heading) {
      currentHeading = heading;
      title.textContent = heading.textContent;
      title.title = '回到文章开头 · ' + heading.textContent;
      title.setAttribute('aria-label', title.title);
      title.href = heading.closest('[data-edition="en"]') ? '#en' : '#main';
    }
    const hideTitle = compact.matches || heading.getBoundingClientRect().bottom > header.offsetHeight;
    if (title.hidden !== hideTitle) title.hidden = hideTitle;
    for (const entry of directories) {
      if (!entry.details.getClientRects().length) {
        entry.active?.removeAttribute('aria-current');
        entry.active = null;
        continue;
      }
      const {chapters} = entry;
      // Near the footer, shorten the list instead of pushing its title offscreen.
      if (!compact.matches && entry.details.open) {
        const bottom = Math.min(entry.article.getBoundingClientRect().bottom, innerHeight - 22);
        const available = Math.max(100, Math.floor(bottom - inset - entry.summary.offsetHeight - 18));
        if (available !== entry.available) {
          entry.available = available;
          entry.nav.style.setProperty('--toc-room', available + 'px');
          showCurrent(entry);
        }
      }
      let index = 0;
      const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
      for (let i = 1; i < chapters.length; i++) {
        if (chapters[i].target.getBoundingClientRect().top > inset + 14) break;
        index = i;
      }
      if (atEnd) {
        // Two short final chapters can share the same scroll position.
        const chosen = chapters.findIndex(({target}) => target === linkedHeading && target.getBoundingClientRect().top >= inset - 1);
        index = chosen < 0 ? chapters.length - 1 : chosen;
      }
      const link = chapters[index].link;
      if (entry.active === link) continue;
      entry.active?.removeAttribute('aria-current');
      entry.active = link;
      link.setAttribute('aria-current', 'location');
      entry.chapter.textContent = link.textContent;
      entry.count.textContent = (index + 1) + ' / ' + chapters.length;
      showCurrent(entry);
    }
  }
  function requestUpdate() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }
  function measure() {
    const next = compact.matches ? (directories.length ? 70 : 18) : header.offsetHeight + 20;
    if (next !== inset) {
      inset = next;
      root.style.setProperty('--reading-inset', inset + 'px');
    }
    if (linkedHeading?.getClientRects().length && Math.abs(linkedHeading.getBoundingClientRect().top - inset) > 1) {
      linkedHeading.scrollIntoView({block:'start'});
    }
    requestUpdate();
  }
  function fit() {
    root.classList.toggle('reading-compact', compact.matches);
    for (const entry of directories) entry.details.open = !compact.matches;
    measure();
  }
  title.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(null, '', location.pathname + location.search + (title.hash === '#en' ? '#en' : ''));
    window.scrollTo(0, 0);
  });
  document.addEventListener('click', event => {
    if (!compact.matches) return;
    for (const {details} of directories) {
      if (details.open && !details.contains(event.target)) details.open = false;
    }
  });
  compact.addEventListener('change', fit);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', requestUpdate, {passive:true});
  window.addEventListener('hashchange', rememberLink);
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(type, releaseLink, {passive:true, capture:true});
  }
  window.addEventListener('pageshow', event => {
    // On reload Chrome restores the old pixel offset just after pageshow. Recheck
    // the chapter once that has finished. Back/forward keeps the reader's place.
    if (event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') releaseLink();
    requestAnimationFrame(measure);
  });
  main.addEventListener('editionchange', rememberLink);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    for (const article of main.querySelectorAll('.guide-article')) observer.observe(article);
  }
  fit();
  if (!main.querySelector('.news-edition')) rememberLink();
  update();
})();
