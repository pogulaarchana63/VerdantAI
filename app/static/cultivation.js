(() => {
  const $ = selector => document.querySelector(selector);
  const filters = { state: $('#state-filter'), crop: $('#crop-filter'), season: $('#season-filter'), year: $('#year-filter') };
  const size = 24;
  let groups = [], page = 0;
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function mean(items, metric) {
    let sum = 0, count = 0;
    for (const item of items) {
      const n = item.metricCounts[metric] || 0;
      if (n && Number.isFinite(item.averages[metric])) { sum += item.averages[metric] * n; count += n; }
    }
    return count ? (sum / count).toFixed(1) : '—';
  }
  const advisor = { state: $('#advisor-state'), season: $('#advisor-season'), soil: $('#advisor-soil') };
  function showSuggestions(event) {
    event.preventDefault();
    const matches = groups.filter(item => Object.entries(advisor).every(([key, select]) => item[key] === select.value));
    const crops = new Map();
    for (const item of matches) {
      if (!crops.has(item.crop)) crops.set(item.crop, []);
      crops.get(item.crop).push(item);
    }
    const ranked = [...crops].map(([crop, items]) => ({ crop, items, count: items.reduce((n, item) => n + item.count, 0) }))
      .sort((a, b) => b.count - a.count || a.crop.localeCompare(b.crop));
    const results = $('#advisor-results'); results.replaceChildren();
    $('#advisor-status').textContent = ranked.length ? `Found ${ranked.length} matching crops. Showing up to five, ordered by record count.` : 'No matching records for this combination. Ask your local KVK for advice or try another selection.';
    for (const entry of ranked.slice(0, 5)) {
      const card = element('article', undefined, 'disease-card');
      card.append(element('div', `${advisor.state.value} · ${advisor.season.value} · ${advisor.soil.value} soil`, 'crop'),
        element('h3', entry.crop), element('p', `${entry.count} matching records (2021–2025 dataset)`),
        element('p', `Recorded mean temperature ${mean(entry.items, 'temperatureC')} °C · rainfall ${mean(entry.items, 'rainfallMM')} mm · soil pH ${mean(entry.items, 'soilPH')}`));
      results.append(card);
    }
  }
  $('#advisor-form').addEventListener('submit', showSuggestions);
  function render() {
    const matching = groups.filter(item => Object.entries(filters).every(([key, select]) => !select.value || String(item[key]) === select.value));
    const count = matching.reduce((total, item) => total + item.count, 0);
    $('#data-status').textContent = `${count.toLocaleString()} records across ${matching.length.toLocaleString()} regional summaries`;
    const summary = $('#summary'); summary.replaceChildren();
    for (const [title, value] of [['Records', count.toLocaleString()], ['Mean temperature', `${mean(matching, 'temperatureC')} °C`], ['Mean rainfall', `${mean(matching, 'rainfallMM')} mm`], ['Mean soil pH', mean(matching, 'soilPH')]]) {
      const card = element('article', undefined, 'disease-card');
      card.append(element('div', title, 'crop'), element('h3', value)); summary.append(card);
    }
    const pages = Math.max(1, Math.ceil(matching.length / size)); page = Math.min(page, pages - 1);
    const grid = $('#regional-grid'); grid.replaceChildren();
    if (!matching.length) grid.append(element('p', 'No records match these filters.'));
    for (const item of matching.slice(page * size, (page + 1) * size)) {
      const card = element('article', undefined, 'disease-card');
      card.append(element('div', `${item.state} · ${item.year}`, 'crop'), element('h3', item.crop), element('p', `${item.season} · ${item.count} records`, 'regional-meta'));
      const metrics = element('ul', undefined, 'regional-metrics');
      for (const [name, key, unit] of [['Soil pH', 'soilPH', ''], ['Rainfall', 'rainfallMM', ' mm'], ['Temperature', 'temperatureC', ' °C'], ['Humidity', 'humidityPct', '%'], ['Water requirement', 'waterRequirementMM', ' mm'], ['Recorded health score', 'healthScore', ''], ['Recorded risk score', 'riskScore', '']]) {
        const value = item.averages[key]; metrics.append(element('li', `${name}: ${value === undefined ? '—' : Number(value).toFixed(1) + unit}`));
      }
      card.append(metrics);
      const details = element('details'); details.append(element('summary', 'Recorded categories'));
      for (const [title, values] of [['Soils', item.soils], ['Disease status', item.disease], ['Risk level', item.risk]]) {
        const entries = Object.entries(values).sort((a, b) => b[1] - a[1]);
        details.append(element('p', `${title}: ${entries.map(([name, n]) => `${name} (${n})`).join(', ') || 'No data'}`));
      }
      card.append(details); grid.append(card);
    }
    $('#page-info').textContent = `Page ${page + 1} of ${pages}`;
    $('#previous').disabled = page === 0; $('#next').disabled = page >= pages - 1;
  }
  for (const select of Object.values(filters)) select.addEventListener('change', () => { page = 0; render(); });
  $('#reset-filters').addEventListener('click', () => { for (const select of Object.values(filters)) select.value = ''; page = 0; render(); });
  $('#previous').addEventListener('click', () => { if (page > 0) { page--; render(); } });
  $('#next').addEventListener('click', () => { page++; render(); });
  async function load() {
    try {
      const response = await fetch('/static/indian-cultivation.json'); if (!response.ok) throw new Error();
      const data = await response.json(); groups = data.groups;
      $('#source-name').textContent = data.source;
      for (const [key, select] of Object.entries(advisor)) {
        for (const value of [...new Set(groups.map(item => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b))) {
          const option = element('option', value); option.value = value; select.append(option);
        }
        select.addEventListener('change', () => {
          $('#advisor-results').replaceChildren();
          $('#advisor-status').textContent = 'Select your conditions and find matching crops.';
        });
      }
      for (const [key, select] of Object.entries(filters)) {
        const values = [...new Set(groups.map(item => item[key]))].sort((a, b) => String(a).localeCompare(String(b)));
        for (const value of values) { const option = element('option', String(value)); option.value = String(value); select.append(option); }
      }
      render();
    } catch { $('#data-status').textContent = 'Cultivation data could not be loaded. Please refresh.'; }
  }
  load();
})();
