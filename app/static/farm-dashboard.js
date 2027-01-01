(() => {
  const store = window.VerdantStore;
  const $ = selector => document.querySelector(selector);
  const stages = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Harvest'];
  const readable = value => value.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function save(data, message, target) {
    const ok = store.write(data);
    if (target) target.textContent = ok ? message : 'Browser storage is unavailable. Your changes could not be saved.';
    return ok;
  }
  function renderFarms() {
    const data = store.read();
    const list = $('#farm-list');
    list.replaceChildren();
    if (!data.farms.length) list.append(element('p', 'Add a farm record to begin.'));
    for (const farm of data.farms) {
      const card = element('article', undefined, 'disease-card');
      card.append(element('div', farm.crop, 'crop'), element('h3', farm.name), element('p', `Planted ${farm.date}`));
      const label = element('label', 'Growth stage');
      const select = element('select');
      for (const stage of stages) { const option = element('option', stage); option.value = stage; select.append(option); }
      select.value = farm.stage;
      label.append(select);
      select.addEventListener('change', () => {
        const current = store.read();
        const record = current.farms.find(item => item.id === farm.id);
        if (record) { record.stage = select.value; save(current, 'Growth stage updated.', $('#farm-status')); }
      });
      card.append(label);
      list.append(card);
    }
  }
  async function loadCrops() {
    try {
      const response = await fetch('/static/disease-labels.json');
      if (!response.ok) throw new Error();
      const labels = await response.json();
      const crops = [...new Set(labels.map(label => readable(label.split('___')[0])))].sort();
      for (const crop of crops) { const option = element('option', crop); option.value = crop; $('#farm-crop').append(option); }
    } catch { $('#farm-status').textContent = 'Crop list could not be loaded. Refresh to try again.'; }
  }
  $('#farm-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#farm-name').value.trim();
    if (!name) return;
    const data = store.read();
    data.farms.push({ id: store.id(), name, crop: $('#farm-crop').value, date: $('#plant-date').value, stage: $('#growth-stage').value });
    if (save(data, 'Farm record added.', $('#farm-status'))) { event.currentTarget.reset(); renderFarms(); }
  });
  function renderAnalytics() {
    const data = store.read();
    const scans = data.scans;
    const healthy = scans.filter(scan => /___healthy$/i.test(scan.label)).length;
    const summary = $('#analytics-summary');
    summary.replaceChildren();
    for (const [title, count] of [['Saved scans', scans.length], ['Healthy matches', healthy], ['Possible affected matches', scans.length - healthy]]) {
      const card = element('article', undefined, 'disease-card');
      card.append(element('div', title, 'crop'), element('h3', String(count)));
      summary.append(card);
    }
    const chart = $('#weekly-chart');
    chart.replaceChildren();
    if (!scans.length) chart.append(element('p', 'Save a scan from the plant scanner to see weekly activity.'));
    else {
      const now = new Date(); now.setHours(0, 0, 0, 0); now.setDate(now.getDate() - (now.getDay() + 6) % 7);
      const weeks = Array.from({ length: 8 }, (_, i) => {
        const start = new Date(now); start.setDate(start.getDate() - (7 - i) * 7);
        const end = new Date(start); end.setDate(end.getDate() + 7);
        return { start, count: scans.filter(scan => new Date(scan.date) >= start && new Date(scan.date) < end).length };
      });
      const max = Math.max(1, ...weeks.map(week => week.count));
      for (const week of weeks) {
        const row = element('div', undefined, 'chart-row');
        const bar = element('div', undefined, 'chart-bar'); bar.style.width = `${week.count / max * 100}%`;
        const track = element('div', undefined, 'chart-track'); track.append(bar);
        row.append(element('span', week.start.toLocaleDateString()), track, element('span', String(week.count)));
        chart.append(row);
      }
    }
    const reports = $('#crop-reports'); reports.replaceChildren();
    const counts = new Map();
    for (const scan of scans) {
      const crop = readable(scan.label.split('___')[0]);
      const count = counts.get(crop) || { total: 0, healthy: 0 };
      count.total++; if (/___healthy$/i.test(scan.label)) count.healthy++;
      counts.set(crop, count);
    }
    if (!counts.size) reports.append(element('p', 'No crop reports yet.'));
    for (const [crop, count] of counts) reports.append(element('p', `${crop} · ${count.total} scans · ${count.healthy} healthy matches · ${count.total - count.healthy} possible affected matches`));
    const history = $('#scan-history'); history.replaceChildren();
    if (!scans.length) history.append(element('p', 'No saved scans on this device.'));
    for (const scan of [...scans].reverse()) {
      const card = element('article', undefined, 'history-item');
      const farm = data.farms.find(item => item.id === scan.farmId);
      card.append(element('strong', readable(scan.label)), element('p', `${new Date(scan.date).toLocaleString()} · ${farm?.name || 'No farm selected'} · ${(scan.confidence * 100).toFixed(1)}% model score`));
      const label = element('label', 'Treatment follow up');
      const select = element('select');
      for (const value of ['Not recorded', 'Improving', 'Unchanged', 'Worsening']) { const option = element('option', value); option.value = value; select.append(option); }
      select.value = scan.outcome || 'Not recorded'; label.append(select); card.append(label);
      const treatmentLabel = element('label', 'Treatment or action taken');
      const treatment = element('input'); treatment.maxLength = 250; treatment.value = scan.treatment || ''; treatment.placeholder = 'e.g. changed watering schedule';
      treatmentLabel.append(treatment); card.append(treatmentLabel);
      const dateLabel = element('label', 'Follow up date');
      const date = element('input'); date.type = 'date'; date.value = scan.followUpDate || ''; dateLabel.append(date); card.append(dateLabel);
      const button = element('button', 'Save follow up'); button.type = 'button'; card.append(button);
      button.addEventListener('click', () => {
        const current = store.read(); const record = current.scans.find(item => item.id === scan.id);
        if (record) {
          record.outcome = select.value; record.treatment = treatment.value.trim(); record.followUpDate = date.value;
          save(current, 'Follow up saved.', $('#history-status'));
        }
      });
      history.append(card);
    }
  }
  let locations = [];
  const weatherStatus = $('#weather-result');
  $('#weather-form').addEventListener('submit', async event => {
    event.preventDefault();
    weatherStatus.textContent = 'Searching locations…';
    const select = $('#weather-location'); select.disabled = true; select.replaceChildren(element('option', 'Choose a location'));
    try {
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.search = new URLSearchParams({ name: $('#city').value.trim(), count: '8', language: 'en', format: 'json' });
      const response = await fetch(url); if (!response.ok) throw new Error();
      locations = (await response.json()).results || [];
      for (const [i, place] of locations.entries()) {
        const option = element('option', [place.name, place.admin1, place.country].filter(Boolean).join(', ')); option.value = String(i); select.append(option);
      }
      select.disabled = !locations.length;
      weatherStatus.textContent = locations.length ? 'Select your location to see the forecast.' : 'No locations found. Try a nearby town.';
    } catch { weatherStatus.textContent = 'Location search is unavailable. Try again later.'; }
  });
  $('#weather-location').addEventListener('change', async event => {
    if (event.target.value === '') return;
    const place = locations[Number(event.target.value)]; if (!place) return;
    weatherStatus.textContent = 'Loading weather…';
    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({ latitude: place.latitude, longitude: place.longitude, current: 'temperature_2m,relative_humidity_2m,precipitation', daily: 'precipitation_probability_max,precipitation_sum', timezone: 'auto', forecast_days: '3' });
      const response = await fetch(url); if (!response.ok) throw new Error();
      const data = await response.json(); const current = data.current;
      weatherStatus.replaceChildren();
      const card = element('div', undefined, 'tool-card');
      card.append(element('h3', place.name), element('p', `${current.temperature_2m} °C · ${current.relative_humidity_2m}% humidity · ${current.precipitation} mm current precipitation`));
      for (let i = 0; i < data.daily.time.length; i++) card.append(element('p', `${data.daily.time[i]} · Rain chance ${data.daily.precipitation_probability_max[i]}% · ${data.daily.precipitation_sum[i]} mm`));
      if (current.relative_humidity_2m >= 80 || data.daily.precipitation_probability_max[0] >= 60) card.append(element('p', 'Wet weather reminder: inspect foliage for new symptoms and monitor spread.', 'weather-alert'));
      weatherStatus.append(card);
    } catch { weatherStatus.textContent = 'Weather is unavailable. Please try again later.'; }
  });
  renderFarms(); renderAnalytics(); loadCrops();
})();
