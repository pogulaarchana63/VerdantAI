(() => {
  const languages = [
    ['English', 'English'], ['Hindi', 'हिन्दी'], ['Telugu', 'తెలుగు'],
    ['Tamil', 'தமிழ்'], ['Kannada', 'ಕನ್ನಡ'], ['Marathi', 'मराठी'],
    ['Bengali', 'বাংলা'], ['Gujarati', 'ગુજરાતી'], ['Malayalam', 'മലയാളം'],
    ['Punjabi', 'ਪੰਜਾਬੀ'], ['Odia', 'ଓଡ଼ିଆ'], ['Assamese', 'অসমীয়া'],
    ['Urdu', 'اردو'], ['Spanish', 'Español'], ['French', 'Français'],
    ['Arabic', 'العربية'], ['Portuguese', 'Português']
  ];
  const bar = document.createElement('aside');
  bar.className = 'language-bar';
  bar.dataset.i18nSkip = 'true';
  const label = document.createElement('label');
  label.htmlFor = 'site-language';
  label.textContent = '🌐 Website language / भाषा / భాష';
  const select = document.createElement('select');
  select.id = 'site-language';
  for (const [name, native] of languages) {
    const option = new Option(name === native ? name : name + ' · ' + native, name);
    select.add(option);
  }
  select.add(new Option('Other language…', '__other__'));
  const custom = document.createElement('input');
  custom.placeholder = 'Language name in English';
  custom.setAttribute('aria-label', 'Language name in English');
  custom.maxLength = 48;
  custom.hidden = true;
  const apply = document.createElement('button');
  apply.type = 'button'; apply.textContent = 'Apply'; apply.hidden = true;
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  bar.append(label, select, custom, apply, status);
  document.body.prepend(bar);
  let catalogue = {}, dictionary = {}, templates = [], active = 'English';
  const originals = new WeakMap();
  const storageKey = 'verdant-language';
  const skip = node => node.parentElement?.closest('[data-i18n-skip], script, style, textarea, input, [contenteditable]');
  function compileTemplates() {
    templates = Object.keys(dictionary).filter(key => /\{\w+\}/.test(key)).map(key => {
      const names = [];
      const pattern = key.split(/(\{\w+\})/).map(part => {
        if (part.startsWith('{') && part.endsWith('}')) { names.push(part.slice(1, -1)); return '(.+?)'; }
        return [...part].map(char => '.*+?^${}()|[]'.includes(char) || char.charCodeAt(0) === 92 ? String.fromCharCode(92) + char : char).join('');
      }).join('');
      return { regex: new RegExp('^' + pattern + '$'), names, translated: dictionary[key] };
    });
  }
  function lookup(key) {
    if (typeof dictionary[key] === 'string') return dictionary[key];
    for (const template of templates) {
      const match = key.match(template.regex);
      if (!match) continue;
      const values = Object.fromEntries(template.names.map((name, index) => [name, match[index + 1]]));
      return template.translated.replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
    }
    return undefined;
  }
  function translateNode(node) {
    if (skip(node)) return;
    let entry = originals.get(node);
    if (!entry || node.data !== entry.last) {
      entry = { original: node.data, last: node.data };
      originals.set(node, entry);
    }
    const key = entry.original.trim();
    const translated = lookup(key);
    const next = typeof translated === 'string' ? entry.original.replace(key, () => translated) : entry.original;
    if (node.parentElement?.tagName === 'OPTION' && !node.parentElement.hasAttribute('value')) {
      node.parentElement.value = entry.original;
    }
    entry.last = next;
    if (node.data !== next) node.data = next;
  }
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) { translateNode(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root !== document) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) translateNode(node);
  }
  function syncAssistant(name = active) {
    const assistant = document.querySelector('#language');
    if (!assistant) return;
    const codes = { English: 'en', Hindi: 'hi', Telugu: 'te' };
    const value = codes[name] || name;
    if (![...assistant.options].some(option => option.value === value)) assistant.add(new Option(name, value));
    assistant.value = value;
    try { localStorage.setItem('verdant-assistant-language', name); } catch {}
  }
  function readPreference() { try { return localStorage.getItem(storageKey); } catch { return null; } }
  async function changeLanguage(name, updateAssistant = true) {
    select.disabled = true;
    status.textContent = 'Loading language…';
    try {
      let phrases = {};
      if (name === 'Hindi' || name === 'Telugu') {
        const index = name === 'Hindi' ? 0 : 1;
        phrases = Object.fromEntries(Object.entries(catalogue).map(([key, values]) => [key, values[index]]));
      } else if (name !== 'English') {
        const cacheKey = 'verdant-translation-v1:' + name;
        try { phrases = JSON.parse(sessionStorage.getItem(cacheKey) || 'null'); } catch { phrases = null; }
        if (!phrases) {
          const response = await fetch('/api/ui-language', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: name }) });
          const data = await response.json();
          if (!response.ok || !data.phrases) throw new Error('Translation unavailable. Try English, Hindi or Telugu.');
          phrases = data.phrases;
          try { sessionStorage.setItem(cacheKey, JSON.stringify(phrases)); } catch {}
        }
      }
      dictionary = phrases;
      compileTemplates();
      active = name;
      document.documentElement.lang = ({ English: 'en', Hindi: 'hi', Telugu: 'te', Tamil: 'ta', Kannada: 'kn', Marathi: 'mr', Bengali: 'bn', Gujarati: 'gu', Malayalam: 'ml', Punjabi: 'pa', Odia: 'or', Assamese: 'as', Urdu: 'ur', Spanish: 'es', French: 'fr', Arabic: 'ar', Portuguese: 'pt' })[name] || '';
      document.documentElement.dir = ['Urdu', 'Arabic'].includes(name) ? 'rtl' : 'ltr';
      walk(document);
      if (updateAssistant) syncAssistant();
      try { localStorage.setItem(storageKey, name); } catch {}
      status.textContent = name === 'English' ? '' : 'Some results and user content may remain in English.';
      if ([...select.options].some(option => option.value === name)) select.value = name;
    } catch (error) {
      status.textContent = error.message || 'Translation unavailable.';
      select.value = [...select.options].some(option => option.value === active) ? active : '__other__';
    } finally { select.disabled = false; }
  }
  select.addEventListener('change', () => {
    const other = select.value === '__other__';
    custom.hidden = apply.hidden = !other;
    if (!other) changeLanguage(select.value);
    else custom.focus();
  });
  apply.addEventListener('click', () => {
    const name = custom.value.trim();
    if (!/^[\p{L} ()-]{1,48}$/u.test(name)) { status.textContent = 'Enter a valid language name.'; return; }
    changeLanguage(name);
  });
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') translateNode(record.target);
      else for (const node of record.addedNodes) walk(node);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  fetch('/static/languages.json').then(response => response.json()).then(data => {
    catalogue = data;
    const saved = readPreference();
    if (saved && saved !== 'English') {
      if (![...select.options].some(option => option.value === saved)) {
        select.add(new Option(saved, saved), select.options.length - 1);
      }
      changeLanguage(saved, false);
    }
  }).catch(() => { status.textContent = 'Language options could not be loaded. Refresh the page.'; });
  const assistant = document.querySelector('#language');
  if (assistant) {
    const codes = { English: 'en', Hindi: 'hi', Telugu: 'te' };
    assistant.replaceChildren();
    for (const [name, native] of languages) {
      assistant.add(new Option(name === native ? name : name + ' · ' + native, codes[name] || name));
    }
    let savedAssistant;
    try { savedAssistant = localStorage.getItem('verdant-assistant-language'); } catch {}
    syncAssistant(savedAssistant || readPreference() || 'English');
  }
  if (assistant) assistant.addEventListener('change', () => {
    const name = ({ en: 'English', hi: 'Hindi', te: 'Telugu' })[assistant.value] || assistant.value;
    try { localStorage.setItem('verdant-assistant-language', name); } catch {}
  });
})();
