(() => {
  const key = 'verdantai.farm.v1';
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '{}');
      return { farms: Array.isArray(data.farms) ? data.farms : [], scans: Array.isArray(data.scans) ? data.scans : [] };
    } catch { return { farms: [], scans: [] }; }
  }
  function write(data) {
    try { localStorage.setItem(key, JSON.stringify(data)); return true; }
    catch { return false; }
  }
  function id() { return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
  window.VerdantStore = { read, write, id };
})();
