window.Veil = window.Veil || {};

Veil.RNG = (function () {
  function hashString(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    const numericSeed = typeof seed === 'string' ? hashString(seed) : (seed >>> 0);
    const next = mulberry32(numericSeed);

    function range(a, b) {
      return a + (b - a) * next();
    }

    function int(a, b) {
      return Math.floor(range(a, b + 1));
    }

    function pick(arr) {
      if (!arr || arr.length === 0) return undefined;
      return arr[Math.floor(next() * arr.length)];
    }

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    return {
      next,
      range,
      int,
      pick,
      shuffle
    };
  }

  return {
    mulberry32,
    makeRng,
    hashString
  };
})();
