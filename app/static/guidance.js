(() => {
  const tomatoSpots = 'https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-problems/tomato-leaf-spot-diseases';
  const early = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato';
  const late = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/late-blight';
  function get(label) {
    const value = String(label).toLowerCase();
    if (value.includes('healthy')) return { actions: ['Continue regular inspection of the whole plant.', 'Record changes if new symptoms appear.'] };
    if (value.includes('late_blight')) return { actions: ['Inspect nearby plants promptly and contact a local agricultural specialist. Late blight can spread quickly.', 'Avoid moving suspect plant material until you receive local advice.'], source: late };
    if (value.includes('early_blight')) return { actions: ['Inspect lower leaves and monitor spread.', 'Water at the base and use mulch to reduce soil splash where appropriate.', 'Discuss locally suitable management with an agricultural specialist.'], source: early };
    if (value.startsWith('tomato___') && (value.includes('spot') || value.includes('blight'))) return { actions: ['Inspect lower leaves and monitor spread.', 'Water at the base and avoid wetting leaves when possible.', 'Ask a local specialist to distinguish similar leaf spots before treatment.'], source: tomatoSpots };
    return { actions: ['Inspect the whole plant and nearby plants. Note when symptoms began.', 'Photograph changes and ask a local agricultural specialist to confirm the cause before treatment.', 'Discuss prevention and locally suitable organic or other options with the specialist.'] };
  }
  function panel(label) {
    const section = document.createElement('section');
    section.className = 'guidance-panel';
    const title = document.createElement('h3');
    title.textContent = 'Suggested next steps';
    section.append(title);
    const list = document.createElement('ul');
    const guidance = get(label);
    for (const action of guidance.actions) { const li = document.createElement('li'); li.textContent = action; list.append(li); }
    section.append(list);
    if (guidance.source) {
      const link = document.createElement('a');
      link.href = guidance.source;
      link.textContent = 'Read University of Minnesota Extension guidance';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      section.append(link);
    }
    const note = document.createElement('p');
    note.textContent = 'Possible match only. For product selection and application, follow local advice and the product label.';
    section.append(note);
    return section;
  }
  window.VerdantGuidance = { panel };
})();
