(() => {
  const crop = document.querySelector('#ref-crop');
  const query = document.querySelector('#ref-query');
  const grid = document.querySelector('#ref-grid');
  const status = document.querySelector('#ref-status');
  let records = [];
  const title = value => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  function render() {
    const search = query.value.trim().toLowerCase();
    const matching = records.filter(item => (!crop.value || item.crop === crop.value)
      && (item.crop + ' ' + item.category).toLowerCase().includes(search));
    grid.replaceChildren();
    status.textContent = matching.length + ' reference categories shown';
    for (const item of matching) {
      const card = document.createElement('article');
      card.className = 'disease-card';
      const image = document.createElement('img');
      image.className = 'reference-image';
      image.src = item.image;
      image.alt = title(item.crop) + ' · ' + title(item.category);
      image.loading = 'lazy';
      const heading = document.createElement('h3');
      heading.textContent = title(item.crop) + ' · ' + title(item.category);
      const count = document.createElement('p');
      count.textContent = item.imageCount + ' images in the supplied folder';
      const link = document.createElement('a');
      link.className = 'reference-link';
      link.textContent = 'Ask assistant about this condition';
      const params = new URLSearchParams({ referenceCrop: item.crop, referenceCondition: item.category });
      link.href = '/?' + params.toString() + '#assistant';
      const imageLink = document.createElement('a');
      imageLink.href = link.href;
      imageLink.setAttribute('aria-label', link.textContent + ': ' + heading.textContent);
      imageLink.append(image);
      card.append(imageLink, heading, count, link);
      if (item.category.toLowerCase() !== 'healthy') {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'View treatment options';
        details.append(summary, window.VerdantGuidance.treatment(item.crop, item.category));
        card.append(details);
      }
      grid.append(card);
    }
  }
  crop.addEventListener('change', render);
  query.addEventListener('input', render);
  fetch('/api/crop-reference').then(response => {
    if (!response.ok) throw new Error();
    return response.json();
  }).then(data => {
    records = data.records;
    for (const name of [...new Set(records.map(item => item.crop))].sort()) crop.add(new Option(title(name), name));
    render();
  }).catch(() => { status.textContent = 'Could not load crop references. Please refresh.'; });
})();
