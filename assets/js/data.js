// Общие с Telegram файлы. Для списка нужен только индекс, для карточки — один блок.
window.AromoCatalog = (() => {
  const base = 'https://blackblackkk.github.io/aromatbot/data/';
  const chunks = new Map();
  async function json(url, timeout = 20000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const r = await fetch(url, {cache:'no-cache', signal:controller.signal});
      if (!r.ok) throw Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  async function changes(strict) {
    try {
      const edits=await json('https://api.aromatno.shop/api/changes',5000);
      if (edits && typeof edits==='object' && !Array.isArray(edits)) return {edits};
    } catch {}
    if (strict) return {edits:{},offline:true};
    try {
      const shop = await json(base + 'shop.json', 5000);
      const edits = await json(new URL('/api/changes', shop.admin_api), 5000);
      if (!edits || typeof edits !== 'object' || Array.isArray(edits)) throw Error('Invalid changes');
      return {edits, shop};
    } catch {
      return {edits:{}, offline:true};
    }
  }

  const hiddenBrands = new Set([
    "marcantoinebarrois", "marcantoinebarois",
    "etatlibredorange", "etatlibredeorange", "eldo",
    "filipposorcinelli", "philipsorcinelli", "philippsorcinelli", "philippsarchineli",
    "philippsarchinelli", "filipposarchineli",
    "fueguia1833", "fueguia", "fueegia", "fueegia1833",
  ]);
  const brandKey = label => String(label || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  const brandHidden = label => hiddenBrands.has(brandKey(label));

  function allowedVolume(title) {
    const label = String(title || '').normalize('NFKC').trim();
    const volumes = [...label.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:ml|мл)(?![\p{L}\p{N}_])/giu)].map(m=>m[1]);
    return (/^\d+(?:[.,]\d+)?$/.test(label) ? [label] : volumes).every(v=>Number(v.replace(',','.')) >= 3);
  }

  function variants(d) {
    if (!d?.v?.length) throw Error('Missing variants');
    return d.v.map(([title,price,old],index) => {
      if (!title || !Number.isFinite(price) || price <= 0) throw Error('Invalid variant');
      return {title,price,old,index};
    }).filter(v=>allowedVolume(v.title));
  }

  async function load(strict=false) {
    const [cat, status, min3] = await Promise.all([
      json(base+'catalog.json'), changes(strict), json(base+'min3.json').catch(()=>({}))
    ]);
    const products = [];
    const excluded = new Set(cat.items.filter(r=>brandHidden(cat.brands[r[2]])).map(r=>String(r[0])));
    for (const [id,d] of Object.entries(status.edits).reverse()) {
      if (!d || !/^-?\d+$/.test(id) || excluded.has(id) || brandHidden(d.brand)) continue;
      const options = variants(d);
      if (!options.length) continue;
      products.push({id,b:d.brand,n:d.name,g:+d.section ? 'm':'f',img:d.ph?.[0],
        min:Math.min(...options.map(v=>v.price)),options,detail:d});
    }
    for (const [id,section,brand,name,min,img,chunk] of cat.items) {
      if (excluded.has(String(id)) || Object.hasOwn(status.edits,id) || min3[id] === null) continue;
      const availableMin = Number.isFinite(min3[id]) && min3[id] > 0 ? min3[id] : min;
      products.push({id:String(id),b:cat.brands[brand],n:name,g:section ? 'm':'f',min:availableMin,img,chunk});
    }
    return {products,offline:status.offline};
  }

  async function details(p) {
    if (p.options) return;
    const key = p.chunk;
    if (!chunks.has(key)) chunks.set(key, json(base+'p/'+key+'.json').catch(err => {
      chunks.delete(key);
      throw err;
    }));
    const d = (await chunks.get(key))[p.id];
    p.options = variants(d);
    if (p.options.length) p.min = Math.min(...p.options.map(v=>v.price));
    p.detail = d;
  }

  const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ы: "y", э: "e", ю: "yu", я: "ya", ь: "", ъ: "" };
  const norm = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const translit = (s) => s.replace(/[а-яё]/g, (c) => TR[c] ?? c);
  function matcher(query) {
    const terms = norm(query).split(' ').filter(Boolean).map(t => [t,translit(t)]);
    return text => terms.every(([a,b]) => text.includes(a) || (b && text.includes(b)));
  }
  return {load,details,norm,matcher};
})();
