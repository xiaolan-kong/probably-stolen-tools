// Articles, translations and the search corpus ship together. No API calls at read time.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const returnKey = 'ps-steam-news-list';
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

  function initArchive() {
    const input = byId('news-search');
    const year = byId('news-year');
    const filters = [...document.querySelectorAll('[data-filter]')];
    const status = byId('news-status');
    const pages = byId('news-pages');
    const perPage = 8;
    const stories = [...byId('news-posts').children].map(row => {
      const excerpt = row.querySelector('.news-excerpt');
      const text = row.querySelector('template').content.textContent;
      return {row, excerpt, summary: excerpt.textContent, text: normalize(text)};
    });
    let topic = '';
    let page = 1;

    function link(label, number, params) {
      const anchor = document.createElement('a');
      const query = new URLSearchParams(params);
      if (number > 1) query.set('page', number);
      else query.delete('page');
      anchor.href = location.pathname + (query.size ? '?' + query : '');
      anchor.textContent = label;
      if (number === page) anchor.setAttribute('aria-current', 'page');
      anchor.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        page = number;
        render('pushState');
        status.focus({preventScroll: true});
        status.scrollIntoView({block: 'start'});
      });
      pages.append(anchor);
    }

    function render(historyAction) {
      const term = normalize(input.value);
      const results = stories.filter(({row, text}) =>
        (!topic || row.dataset.topic === topic) && (!year.value || row.dataset.year === year.value)
        && (!term || text.includes(term)));
      const total = Math.ceil(results.length / perPage);
      page = Math.max(1, Math.min(page, total));
      const start = (page - 1) * perPage;
      const visible = results.slice(start, start + perPage);
      for (const story of stories) {
        story.row.hidden = !visible.includes(story);
        if (story.row.hidden) continue;
        const idx = story.text.indexOf(term);
        story.excerpt.textContent = story.summary;
        if (term && idx >= 0 && !normalize(story.row.querySelector('.news-title').textContent).includes(term)) {
          const raw = story.row.querySelector('template').content.textContent.replace(/\s+/g, ' ');
          const pos = raw.toLowerCase().indexOf(input.value.trim().toLowerCase());
          if (pos >= 0) {
            const mark = document.createElement('mark');
            const end = pos + input.value.trim().length;
            mark.textContent = raw.slice(pos, end);
            story.excerpt.replaceChildren((pos > 18 ? '…' : '') + raw.slice(Math.max(pos - 18, 0), pos),
              mark, raw.slice(end, end + 64) + (end + 64 < raw.length ? '…' : ''));
          }
        }
      }
      for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === topic));
      status.textContent = results.length
        ? '共 ' + results.length + ' 篇 · 第 ' + page + ' / ' + total + ' 页'
        : '没有符合条件的公告。请更换关键词或清除筛选。';
      byId('news-clear').disabled = !(input.value || year.value || topic || page !== 1);
      const params = new URLSearchParams();
      if (input.value.trim()) params.set('q', input.value.trim());
      if (topic) params.set('type', topic);
      if (year.value) params.set('year', year.value);
      if (page > 1) params.set('page', page);
      const search = params.size ? '?' + params : '';
      if (historyAction && search !== location.search) history[historyAction](null, '', location.pathname + search);
      try { sessionStorage.setItem(returnKey, search); } catch { /* Navigation works without storage. */ }
      pages.replaceChildren();
      if (page > 1) link('上一页', page - 1, params);
      if (total > 1) {
        const first = Math.max(1, Math.min(total - 2, page - 1));
        for (let n = first; n <= Math.min(total, first + 2); n++) link(String(n), n, params);
      }
      if (page < total) link('下一页', page + 1, params);
    }

    function restore() {
      const params = new URLSearchParams(location.search);
      input.value = (params.get('q') || '').slice(0, input.maxLength);
      year.value = params.get('year') || '';
      if (!year.value) year.value = '';
      topic = filters.find(button => button.dataset.filter === params.get('type'))?.dataset.filter || '';
      page = Number.parseInt(params.get('page'), 10) || 1;
      render('replaceState');
    }
    function change() {
      page = 1;
      render('replaceState');
    }
    input.addEventListener('input', change);
    year.addEventListener('change', change);
    for (const button of filters) button.addEventListener('click', () => {
      topic = button.dataset.filter;
      change();
    });
    byId('news-clear').addEventListener('click', () => {
      input.value = year.value = topic = '';
      change();
      input.focus();
    });
    window.addEventListener('popstate', restore);
    window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
    byId('news-filters').hidden = false;
    restore();
  }

  function initDetail() {
    const editions = [...document.querySelectorAll('.news-edition')];
    const buttons = document.querySelectorAll('[data-show]');
    const mobile = matchMedia('(max-width:760px)');
    function displayLanguage(value) {
      for (const section of editions) {
        section.hidden = section.dataset.edition !== value;
        if (!section.hidden) document.title = section.querySelector('h1').textContent + ' · 深空当铺工具站';
      }
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.show === value));
    }
    function fromHash() {
      const en = /^#en(?:-|$)/.test(location.hash);
      displayLanguage(en && editions.length > 1 ? 'en' : editions[0].dataset.edition);
      const anchor = document.getElementById(location.hash.slice(1));
      if (anchor?.closest('.news-edition')) anchor.scrollIntoView();
    }
    if (buttons.length) {
      document.querySelector('.edition-switch').hidden = false;
      for (const button of buttons) button.addEventListener('click', () => {
        const value = button.dataset.show;
        history.replaceState(null, '', location.pathname + (value === 'en' ? '#en' : ''));
        displayLanguage(value);
      });
      window.addEventListener('hashchange', fromHash);
    }
    for (const directory of document.querySelectorAll('.article-sidebar details')) {
      directory.open = !mobile.matches;
      directory.addEventListener('click', event => {
        if (mobile.matches && event.target.closest('a') && !event.ctrlKey && !event.metaKey) directory.open = false;
      });
    }
    fromHash();
    try {
      const search = sessionStorage.getItem(returnKey);
      if (search?.startsWith('?')) {
        for (const a of document.querySelectorAll('a.back-news')) a.search = search;
      }
    } catch { /* Fall back to the archive root. */ }
    for (const spoiler of document.querySelectorAll('.news-spoiler')) {
      const reveal = document.createElement('button');
      reveal.type = 'button';
      reveal.className = 'news-reveal';
      reveal.textContent = '显示剧透';
      reveal.setAttribute('aria-expanded', 'false');
      spoiler.hidden = true;
      spoiler.before(reveal);
      reveal.addEventListener('click', () => {
        spoiler.hidden = !spoiler.hidden;
        reveal.textContent = spoiler.hidden ? '显示剧透' : '收起剧透';
        reveal.setAttribute('aria-expanded', String(!spoiler.hidden));
      });
    }
  }

  if (byId('news-posts')) initArchive();
  if (document.querySelector('.news-edition')) initDetail();
  for (const link of document.querySelectorAll('.mini-story')) {
    link.addEventListener('click', () => {
      try { sessionStorage.removeItem(returnKey); } catch { /* Optional. */ }
    });
  }
  for (const image of document.querySelectorAll('.news-prose img, .news-thumb img')) {
    const failed = () => {
      if (image.hidden) return;
      image.hidden = true;
      if (image.closest('.news-prose')) {
        const fallback = document.createElement('span');
        fallback.className = 'news-image-error';
        fallback.textContent = '图片暂时无法显示，可在 Steam 原文中查看。';
        image.after(fallback);
      }
    };
    image.addEventListener('error', failed);
    if (image.complete && !image.naturalWidth) failed();
  }
})();
