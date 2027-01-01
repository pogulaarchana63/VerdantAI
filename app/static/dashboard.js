const search = document.querySelector('#disease-search');
const cropFilter = document.querySelector('#crop-filter');
const grid = document.querySelector('#disease-grid');
const status = document.querySelector('#library-status');
let entries = [];

function readable(value) {
  return value.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
}

function render() {
  const query = search.value.trim().toLowerCase();
  const filtered = entries.filter(item =>
    (!cropFilter.value || item.crop === cropFilter.value) &&
    `${item.crop} ${item.condition}`.toLowerCase().includes(query));
  grid.replaceChildren();
  for (const item of filtered) {
    const card = document.createElement('article');
    card.className = 'disease-card';
    const crop = document.createElement('div');
    crop.className = 'crop';
    crop.textContent = item.crop;
    const title = document.createElement('h3');
    title.textContent = item.condition;
    const description = document.createElement('p');
    description.textContent = item.healthy ? 'Healthy plant category in the model.' : 'Disease or pest category supported by the scanner.';
    card.append(crop, title, description);
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'View suggested next steps';
    details.append(summary, window.VerdantGuidance.panel(`${item.rawCrop}___${item.rawCondition}`));
    card.append(details);
    grid.append(card);
  }
  status.textContent = `${filtered.length} of ${entries.length} categories shown`;
}

async function loadLibrary() {
  try {
    const response = await fetch('/static/disease-labels.json');
    if (!response.ok) throw new Error('Library unavailable');
    const labels = await response.json();
    entries = labels.map(label => {
      const [crop, condition] = label.split('___');
      return { crop: readable(crop), condition: readable(condition || label), healthy: condition === 'healthy', rawCrop: crop, rawCondition: condition || label };
    });
    for (const crop of [...new Set(entries.map(item => item.crop))].sort()) {
      const option = document.createElement('option');
      option.value = crop;
      option.textContent = crop;
      cropFilter.append(option);
    }
    render();
  } catch {
    status.textContent = 'Could not load the disease library. Please refresh the page.';
  }
}

search.addEventListener('input', render);
cropFilter.addEventListener('change', render);
loadLibrary();
