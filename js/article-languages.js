(() => {
  'use strict';
  const script = document.currentScript;
  if (!script) return;
  const normalize = value => decodeURIComponent(new URL(value, location.origin).pathname)
    .replace(/\/index\.html$/, '/').replace(/\.html$/, '').replace(/\/$/, '')
    .replace(/(\/post\/)(.*)/, (_, prefix, slug) => prefix + slug.replace(/,/g, '/'));
  let statusTimer;
  function clearStatus() {
    clearTimeout(statusTimer);
    const status = document.getElementById('article-language-status');
    if (status) status.remove();
  }
  function showStatus(chinese, english) {
    clearStatus();
    const status = document.createElement('div');
    status.id = 'article-language-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.style.cssText = 'position:fixed;top:80px;right:16px;z-index:1000;max-width:calc(100vw - 32px);padding:12px 16px;border-radius:8px;background:var(--background-primary,#fff);color:var(--text-normal,#222);box-shadow:0 2px 12px #0003';
    status.textContent = document.documentElement.lang === 'en' ? english : chinese;
    document.body.append(status);
    statusTimer = setTimeout(clearStatus, 6000);
  }
  const manifest = fetch(script.dataset.manifest).then(response => {
    if (!response.ok) throw new Error('Language manifest unavailable');
    return response.json();
  }).then(data => new Map(Object.entries(data).map(([path, group]) => [normalize('/' + path), group])))
    .catch(() => null);

  // Called directly by Aurora's native language menu, including before the manifest finishes loading.
  window.kidwenSwitchLanguage = async language => {
    if (!['zh-CN', 'en'].includes(language)) return;
    clearStatus();
    const groups = await manifest;
    const current = normalize(location.href);
    const group = groups && groups.get(current);
    const relative = location.pathname.replace(/^\/en(?:\/|$)/, '/');
    const article = /^\/(?:en\/)?post\/(?!search(?:\/|$))/.test(current);
    const version = group && group.find(entry => entry.lang === language);
    if (article && !version) {
      const active = group && group.find(entry => normalize('/' + entry.path) === current || normalize('/' + entry.path) === '/en' + current);
      if ((active ? active.lang : document.documentElement.lang) === language) return;
      if (!groups || !group) {
        showStatus('暂时无法读取这篇文章的语言信息，请稍后重试。', 'Language information is unavailable. Please try again later.');
      } else {
        showStatus('这篇文章暂无' + (language === 'en' ? '英文' : '中文') + '版本，已保留当前文章。',
          'This article is not available in ' + (language === 'en' ? 'English' : 'Chinese') + ' yet. You are still reading the current version.');
      }
      return;
    }
    const destination = version ? '/' + version.path
      : (language === 'en' ? '/en' : '') + relative + location.search + location.hash;
    if (normalize(destination) !== current) location.assign(destination);
  };

  manifest.then(groups => {
    if (!groups) return;
    let previous;
    function update() {
      const current = normalize(location.href);
      if (current === previous) return;
      previous = current;
      clearStatus();
      const group = groups.get(current);
      const english = current.startsWith('/en/') || current === '/en';
      const relative = location.pathname.replace(/^\/en(?:\/|$)/, '/');
      const active = group && group.find(entry => normalize('/' + entry.path) === current || normalize('/' + entry.path) === '/en' + current);
      document.documentElement.lang = active ? active.lang : english ? 'en' : 'zh-CN';
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.content = active && active.description || (english ? 'Record and share front-end knowledge' : '记录与分享前端知识');
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
      canonical.href = active ? '/' + active.path : location.origin + location.pathname;
      document.querySelectorAll('link[hreflang]').forEach(link => link.remove());
      const alternatives = group || [
        { lang: 'zh-CN', path: relative.replace(/^\//, '') },
        { lang: 'en', path: 'en' + relative }
      ];
      alternatives.forEach(entry => {
        const link = document.createElement('link');
        link.rel = 'alternate'; link.hreflang = entry.lang;
        link.href = '/' + entry.path.replace(/^\//, ''); document.head.append(link);
      });
    }
    update();
    window.addEventListener('popstate', update);
    // Aurora changes routes without reloading the document; observe its app rendering.
    const app = document.getElementById('app');
    if (app) new MutationObserver(update).observe(app, { childList: true, subtree: true });
  });
})();

