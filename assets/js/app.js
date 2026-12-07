/* Ароматно и точка — логика магазина (без сборки и зависимостей) */
(async function () {
  'use strict';
  var CFG = window.AROMO_CONFIG || {};
  const catalog = window.AromoCatalog;
  const {products: PRODUCTS, offline} = await catalog.load();
  const DECANTS = [3,5,10,15,20,30,50];
  if (!PRODUCTS.length) throw Error('Empty catalog');
  if (offline) document.getElementById('catalog-status').hidden = false;
  var DELIVERY = CFG.delivery && CFG.delivery.length ? CFG.delivery
    : ['СДЭК — до пункта выдачи', 'СДЭК — курьером до двери', 'Почта России'];
  var GENDER = { f: 'Для неё', m: 'Для него' };
  var SPRAYS_PER_ML = 12; // ориентир для подсказки про распив
  var PAGE = 12;
  var byId = Object.create(null);
  PRODUCTS.forEach(function (p,i) {
    byId[p.id] = p;
    p.rank = i;
    p.hit = i < 8;
    p.search = catalog.norm(p.b + ' ' + p.n);
  });

  /* ---------- Хранилище ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* без сохранения */ } }
  };
  var cart = store.get('aromo-cart', []).filter(l => byId[l.id] && Number.isInteger(l.qty) && l.qty > 0);
  await Promise.all(cart.map(l => catalog.details(byId[l.id])));
  cart = cart.filter(l => findVariant(byId[l.id],l.title));
  store.set('aromo-cart', cart);
  var favs = store.get('aromo-favs', []).filter(function (id) { return byId[id]; });

  /* ---------- Состояние ---------- */
  var F = freshFilters();
  var shown = PAGE;
  var sel = null;      // выбранный объём на странице аромата
  var qty = 1;
  var current = null;  // открытый аромат
  var lastFocus = null;

  function freshFilters() { return { q: '', gender: [], brand: [], max: null, sort: 'pop' }; }

  /* ---------- Утилиты ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function rub(n) { return n.toLocaleString('ru-RU') + ' ₽'; }

  function plural(n, f) { var a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? f[2] : b === 1 ? f[0] : b > 1 && b < 5 ? f[1] : f[2]; }

  function toggle(arr, v) { var i = arr.indexOf(v); if (i < 0) arr.push(v); else arr.splice(i, 1); }

  function findVariant(p,title) { return p.options.find(v => v.title === title); }
  var ICON = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
    x: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'
  };

  function photoURL(file,full) {
    if (!file) return 'assets/img/logo-mark.webp';
    if (/^https:\/\//i.test(file)) return file;
    return 'https://cdn.aroma-butik.ru/images/categories/goods_' + (full?'full':'new') + '/' + file;
  }

  function photo(p,file,full) {
    return '<img class="perfume" loading="lazy" decoding="async" alt="' + esc(p.b+' '+p.n) +
      '" src="' + esc(photoURL(file,full)) + '" data-thumb="' + esc(photoURL(file,false)) + '">';
  }
  document.addEventListener('error',function(e) {
    const img=e.target;
    if (!img.matches?.('img.perfume')) return;
    const fallback=img.dataset.thumb;
    if (fallback && img.getAttribute('src')!==fallback) img.src=fallback;
    else if (img.getAttribute('src')!=='assets/img/logo-mark.webp') img.src='assets/img/logo-mark.webp';
    delete img.dataset.thumb;
  },true);

  function flacon(p) { return photo(p,p.img,false); }

  function gallery(p) {
    const files=p.detail.ph?.length ? p.detail.ph : [p.img];
    return '<div class="gallery" tabindex="0" aria-label="Фотографии товара">' +
      files.map(f=>photo(p,f,true)).join('') + '</div>' +
      (files.length>1 ? '<div class="photo-nav"><button data-action="photo" data-d="-1" aria-label="Предыдущее фото">←</button> Фото <button data-action="photo" data-d="1" aria-label="Следующее фото">→</button></div>' : '');
  }

  function info(p) {
    const c=p.detail.c || {};
    return [c.type,c.for,c.year,c.country,c.family,c.notes,c.perfumer,p.detail.d]
      .filter(Boolean).map(s=>'<p>'+esc(s)+'</p>').join('');
  }


  /* ---------- Карточка ---------- */

  function favBtn(p) {
    var on = favs.indexOf(p.id) >= 0;
    return '<button class="fav" data-action="fav" data-id="' + p.id + '" aria-pressed="' + on + '" aria-label="' +
      (on ? 'Убрать из избранного' : 'Добавить в избранное') + ': ' + esc(p.n) + '">' + ICON.heart + '</button>';
  }

  function card(p) {
    return '<article class="card">' +
      '<a class="card__art niche" href="#product-' + p.id + '" aria-label="' + esc(p.b + ' ' + p.n) + '">' + flacon(p) + '</a>' +
      favBtn(p) +
      '<div class="card__body">' +
      '<a class="card__brand" href="#catalog" data-go-brand="' + esc(p.b) + '">' + esc(p.b) + '</a>' +
      '<h3 class="card__name"><a href="#product-' + p.id + '">' + esc(p.n) + '</a></h3>' +
      '<p class="card__meta">' + GENDER[p.g] + '</p>' +
      '<p class="card__price"><b>от ' + rub(p.min) + '</b></p>' +
      '</div></article>';
  }

  /* ---------- Главная ---------- */

  function ladderHtml() {
    return DECANTS.map(function (ml) {
      var d = Math.round(12 + Math.sqrt(ml) * 9.5);
      return '<button type="button" data-action="ladder" data-ml="' + ml + '" aria-pressed="' + (ml === 5) + '">' +
        '<i style="--d:' + d + 'px"></i><span>' + ml + '<small> мл</small></span></button>';
    }).join('');
  }

  function ladderOut(ml) {
    var sprays = ml * SPRAYS_PER_ML, days = Math.round(sprays / 4);
    return '<b>' + ml + ' мл</b><span>Примерно ' + sprays + ' ' + plural(sprays, ['нанесение', 'нанесения', 'нанесений']) +
      '. Этого хватает где-то на ' + days + ' ' + plural(days, ['день', 'дня', 'дней']) + ' ежедневной носки.</span>';
  }

  function brandsList() {
    var m = Object.create(null);
    PRODUCTS.forEach(function (p) { m[p.b] = (m[p.b] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'ru'); }).map(function (b) { return { name: b, n: m[b] }; });
  }

  function faqHtml() {
    var qa = [
      ['Что такое распив?', 'Это аромат из оригинального флакона, перелитый в стеклянный атомайзер объёмом от 3 до 50 мл. Так можно познакомиться с парфюмом до покупки целого флакона или взять любимый аромат в поездку.'],
      ['Какой объём взять для знакомства?', 'На первое знакомство обычно берут 3 мл: этого хватает, чтобы поносить аромат несколько дней и понять, как он раскрывается на коже. Если аромат уже знаком и нужен запас — 10 мл и больше.'],
      ['Куда вы доставляете?', 'По всей России. Срок и стоимость зависят от города и способа доставки — менеджер назовёт их, когда будет подтверждать заказ.'],
      ['Как оформить заказ?', 'Выберите аромат и объём, добавьте в корзину и оставьте контакты. Менеджер свяжется с вами, подтвердит наличие и согласует доставку и оплату.']
    ];
    return '<div class="faq">' + qa.map(function (x) {
      return '<details><summary>' + x[0] + '</summary><p>' + x[1] + '</p></details>';
    }).join('') + '</div>';
  }
  // Штамп «Осторожно, стекло» для блока про доставку
  var SEAL = '<svg class="seal" viewBox="0 0 316 220" aria-hidden="true" focusable="false">' +
    '<defs><path id="seal-top" d="M27 110a83 83 0 0 1 166 0"/><path id="seal-bottom" d="M15 110a95 95 0 0 0 190 0"/></defs>' +
    '<g fill="none" stroke="currentColor"><circle cx="110" cy="110" r="104" stroke-width="1.6"/><circle cx="110" cy="110" r="65" stroke-width="1"/>' +
    '<path stroke-width="1.5" d="M222 88q7-9 14 0t14 0 14 0 14 0 14 0 14 0M226 110q7-9 14 0t14 0 14 0 14 0 14 0 14 0M222 132q7-9 14 0t14 0 14 0 14 0 14 0 14 0"/></g>' +
    '<text class="seal__ring" text-anchor="middle"><textPath href="#seal-top" startOffset="50%">АРОМАТНО И ТОЧКА</textPath></text>' +
    '<text class="seal__ring" text-anchor="middle"><textPath href="#seal-bottom" startOffset="50%">ОСТОРОЖНО, СТЕКЛО</textPath></text>' +
    '<circle cx="23" cy="110" r="2.6" fill="currentColor"/><circle cx="197" cy="110" r="2.6" fill="currentColor"/>' +
    '<text class="seal__a" x="104" y="138" text-anchor="middle">А</text><circle cx="143" cy="132" r="5" fill="currentColor"/></svg>';

  function pickCap(p) { return p.b + ' · ' + GENDER[p.g]; }

  function viewHome() {
    var hits = PRODUCTS.filter(function (p) { return p.hit; }).slice(0, 8);
    var first = hits[0] || PRODUCTS[0];
    var asked = hits.slice(0, 4).map(function (p) {
      return '<a class="tag" href="#product-' + p.id + '">' + esc(p.n) + '</a>';
    }).join('');
    var picks = hits.map(function (p) {
      var notes = GENDER[p.g];
      return '<li><a class="pick" href="#product-' + p.id + '" data-pick="' + p.id + '">' +
        '<span class="pick__art niche" aria-hidden="true">' + flacon(p) + '</span>' +
        '<span class="pick__name">' + esc(p.n) + '<small>' + esc(p.b) + '</small></span>' +
        '<span class="pick__notes">' + esc(notes) + '</span>' +
        '<span class="pick__price">от ' + rub(p.min) + '</span></a></li>';
    }).join('');
    var top = [];
    hits.forEach(function (p) { if (top.indexOf(p.b) < 0) top.push(p.b); });
    brandsList().forEach(function (b) { if (top.length < 12 && top.indexOf(b.name) < 0) top.push(b.name); });
    var brands = top.sort(function (a, b) { return a.localeCompare(b); }).map(function (b) {
      return '<a href="#catalog" data-go-brand="' + esc(b) + '">' + esc(b) + '</a>';
    }).join('');
    return '<section class="hero"><div class="hero__in">' +
      '<div class="hero__text"><h1>Найди свой Аромат<i class="dot"></i></h1>' +
      '<form class="finder js-search" id="finder" role="search" autocomplete="off">' +
      '<label class="visually-hidden" for="finder-input">Поиск по каталогу</label>' +
      '<div class="finder__field">' + ICON.search + '<input class="js-q" id="finder-input" type="search" placeholder="Аромат или бренд">' +
      '<button class="btn" type="submit">Найти</button></div>' +
      '<div class="search__results" hidden></div>' +
      '<p class="finder__hint">В каталоге ' + PRODUCTS.length.toLocaleString('ru-RU') + ' товаров. Например:</p>' +
      '<div class="tags">' + asked + '</div></form></div>' +
      '<div class="hero__art"><img src="assets/img/logo-mark.webp" srcset="assets/img/logo-mark-480.webp 480w, assets/img/logo-mark.webp 800w" sizes="(max-width: 900px) 320px, 60vw" width="800" height="560" fetchpriority="high" decoding="async" alt="Знак «Ароматно и точка»: буква А в виде парфюмерного флакона с золотой крышкой"></div>' +
      '</div></section>' +
      '<nav class="quick wrap" aria-label="Разделы каталога">' +
      '<a href="#catalog" data-go-gender="f">Женские' + ICON.chev + '</a>' +
      '<a href="#catalog" data-go-gender="m">Мужские' + ICON.chev + '</a>' +
      '<a href="#catalog" data-action="reset-go">Весь каталог' + ICON.chev + '</a>' +
      '<a href="#brands">Все бренды' + ICON.chev + '</a></nav>' +
      '<section class="section wrap duo picks">' +
      '<div class="duo__side"><h2 class="h2">Из каталога</h2>' +
      '<div class="picks__art niche" id="pick-art" data-id="' + first.id + '">' + flacon(first) + '</div>' +
      '<p class="picks__cap" id="pick-cap">' + esc(pickCap(first)) + '</p></div>' +
      '<div><ul class="picks__list">' + picks + '</ul>' +
      '<a class="btn btn--ghost picks__more" href="#catalog" data-action="reset-go">Смотреть весь каталог</a></div>' +
      '</section>' +
      '<section class="decant" id="decant"><div class="decant__in">' +
      '<div><h2>Сначала познакомьтесь. Флакон подождёт</h2>' +
      '<p>Переливаем аромат из оригинального флакона в стеклянный атомайзер — от 3 до 50 мл. Поносите пару дней и решите, ваш ли это запах.</p>' +
      '<a class="btn btn--light" href="#catalog" data-action="reset-go">Выбрать аромат</a></div>' +
      '<div><p class="ladder__hint" id="ladder-hint">Нажмите на объём — покажем, на сколько его хватит</p>' +
      '<div class="ladder" role="group" aria-labelledby="ladder-hint">' + ladderHtml() + '</div>' +
      '<div class="ladder__out" id="ladder-out" aria-live="polite">' + ladderOut(5) + '</div></div>' +
      '</div></section>' +
      '<section class="section wrap duo">' +
      '<div class="duo__side"><h2 class="h2">Бренды</h2></div>' +
      '<div><div class="brandgrid">' + brands + '</div>' +
      '<a class="btn btn--ghost picks__more" href="#brands">Все бренды по алфавиту</a></div></section>' +
      '<section class="section wrap duo ship">' +
      '<div class="duo__side">' + SEAL + '</div>' +
      '<div><h2 class="h2">Оперативная доставка по всей России</h2>' +
      '<p>Флаконы и атомайзеры упаковываем так, чтобы они доехали целыми. Срок и стоимость зависят от города — их назовёт менеджер, когда будет подтверждать заказ.</p>' +
      '<a class="btn btn--ghost picks__more" href="#delivery">Доставка и оплата</a></div></section>';
  }

  function showPick(a) {
    var p = byId[a.getAttribute('data-pick')], art = $('#pick-art');
    if (!p || !art || art.getAttribute('data-id') === p.id) return;
    art.setAttribute('data-id', p.id);
    art.innerHTML = flacon(p);
    $('#pick-cap').textContent = pickCap(p);
  }

  function hoverHome(e) {
    var a = e.target.closest && e.target.closest('.pick'); if (a) showPick(a);
  }
  document.addEventListener('mouseover', hoverHome);
  document.addEventListener('focusin', hoverHome);

  /* ---------- Каталог ---------- */

  function filtered() {
    const matches = catalog.matcher(F.q);
    var list = PRODUCTS.filter(function (p) {
      if (F.gender.length && F.gender.indexOf(p.g) < 0) return false;
      if (F.brand.length && F.brand.indexOf(p.b) < 0) return false;
      if (F.max != null && p.min > F.max) return false;
      if (!matches(p.search)) return false;
      return true;
    });
    var sorters = {
      pop: function (a, b) { return (b.hit - a.hit) || (a.rank - b.rank); },
      asc: function (a, b) { return a.min - b.min; },
      desc: function (a, b) { return b.min - a.min; },
      name: function (a, b) { return a.n.localeCompare(b.n); },
      brand: function (a, b) { return a.b.localeCompare(b.b) || a.n.localeCompare(b.n); }
    };
    return list.sort(sorters[F.sort] || sorters.pop);
  }

  function priceBounds() {
    var mins = PRODUCTS.map(function (p) { return p.min; });
    return { lo: Math.floor(Math.min.apply(null, mins) / 100) * 100, hi: Math.ceil(Math.max.apply(null, mins) / 100) * 100 };
  }

  function check(name, value, label, n, on) {
    return '<label class="check"><input type="checkbox" name="' + name + '" value="' + esc(value) + '"' + (on ? ' checked' : '') + '><i></i>' +
      esc(label) + '<em>' + n + '</em></label>';
  }

  function viewCatalog() {
    var pb = priceBounds(), max = F.max == null ? pb.hi : F.max;
    var segs = [['', 'Все'], ['f', GENDER.f], ['m', GENDER.m]].map(function (s) {
      var on = s[0] ? (F.gender.length === 1 && F.gender[0] === s[0]) : !F.gender.length;
      return '<button type="button" class="seg" data-action="seg" data-g="' + s[0] + '" aria-pressed="' + on + '">' + s[1] + '</button>';
    }).join('');
    var brands = brandsList().map(function (b) { return check('brand', b.name, b.name, b.n, F.brand.indexOf(b.name) >= 0); }).join('');
    var sortOpt = [['pop', 'Как в приложении'], ['asc', 'Сначала дешевле'], ['desc', 'Сначала дороже'], ['name', 'По названию'], ['brand', 'По бренду']]
      .map(function (o) { return '<option value="' + o[0] + '"' + (F.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    return '<section class="page"><header class="page__head"><h1>Каталог<i class="dot"></i></h1><p id="cat-count" aria-live="polite"></p></header>' +
      '<div class="segs" role="group" aria-label="Для кого">' + segs + '</div>' +
      '<div class="catalog__layout">' +
      '<aside class="filters" id="filters" aria-label="Фильтры">' +
      '<div class="filters__head"><h2>Фильтры</h2><button class="icon-btn" data-action="filters-close" aria-label="Закрыть фильтры">' + ICON.close + '</button></div>' +
      '<div class="filters__body">' +
      '<fieldset><legend>Бренд</legend><input type="search" id="brand-find" placeholder="Найти бренд" aria-label="Найти бренд в списке">' +
      '<div class="filters__scroll" id="brand-list">' + brands + '</div></fieldset>' +
      '<fieldset class="range"><legend>Цена</legend><label for="price-max">До <output id="price-out">' + rub(max) + '</output></label>' +
      '<input type="range" id="price-max" min="' + pb.lo + '" max="' + pb.hi + '" step="100" value="' + max + '">' +
      '<small>По минимальной цене среди вариантов.</small></fieldset>' +
      '</div>' +
      '<div class="filters__foot"><button class="link filters__reset" data-action="reset">Сбросить<span> фильтры</span></button>' +
      '<button class="btn filters__apply" id="filters-apply" data-action="filters-close">Показать</button></div>' +
      '</aside>' +
      '<div><div class="toolbar"><button class="btn btn--ghost toolbar__filters" data-action="filters-open">Фильтры<i class="count" id="filters-n" hidden></i></button>' +
      '<label class="sort"><span>Сортировка</span><select id="sort" aria-label="Сортировка">' + sortOpt + '</select></label>' +
      '<div class="chips" id="chips"></div></div>' +
      '<div class="grid" id="grid"></div><div class="more" id="more"></div><section id="supplier-results" hidden aria-live="polite"></section></div>' +
      '</div></section>';
  }

  function chip(kind, value, label) {
    return '<button class="chip" data-action="chip" data-kind="' + kind + '" data-value="' + esc(value) + '" aria-label="Убрать фильтр: ' + esc(label) + '">' + esc(label) + ICON.x + '</button>';
  }

  const supplierAsset = "https://blackblackkk.github.io/aromatbot/supplier-search/search.js?v=1";
  let supplierModule;
  function getSupplier() {
    return supplierModule ||= import(supplierAsset).catch(error=>{supplierModule=undefined;throw error;});
  }

  let supplierTicket=0, supplierLimit=24, supplierQuery="", supplierPreview=null;
  async function renderSupplier() {
    const ticket=++supplierTicket, query=F.q, target=$("#supplier-results");
    if (!target) return;
    target.hidden=true; target.replaceChildren();
    if (catalog.norm(query).replace(/ /g,"").length<2 || F.max!=null || F.brand.length) return;
    if (supplierQuery!==query) { supplierQuery=query; supplierLimit=24; }
    try {
      const supplier=await getSupplier();
      if (ticket!==supplierTicket || query!==F.q || !target.isConnected) return;
      const {rows,more}=await supplier.search(query,supplierLimit);
      if (ticket!==supplierTicket || query!==F.q || !target.isConnected || !rows.length) return;
      target.innerHTML='<h2>Из каталога поставщика</h2><div class="grid">'+rows.map((row,i)=>
        `<article class="card"><button type="button" class="card__art niche" data-supplier="${i}" aria-label="${esc(row.brand+' '+row.name)}">
        <img class="perfume" alt="" loading="lazy" src="${supplier.placeholder}"></button>
        <div class="card__body"><p class="card__brand">${esc(row.brand)}</p>
        <h3 class="card__name"><button type="button" class="link" data-supplier="${i}">${esc(row.name)}</button></h3>
        <p class="card__meta">${esc(row.concentration)}</p><p class="card__price">Цена и наличие уточняются</p></div></article>`
      ).join('')+'</div>'+(more?'<div class="more"><button type="button" class="btn btn--ghost" data-supplier-more>Показать ещё</button></div>':'');
      target.onclick=e=>{
        const item=e.target.closest("[data-supplier]");
        if (item) { supplierPreview={row:rows[Number(item.dataset.supplier)],supplier}; go("supplier-preview"); }
        if (e.target.closest("[data-supplier-more]")) { supplierLimit+=24; renderSupplier(); }
      };
      target.hidden=false;
      const empty=$("#grid.empty");
      if (empty) { empty.hidden=true; $("#cat-count").textContent="Найдены ароматы в каталоге поставщика"; }
    } catch { /* Optional discovery never blocks ordinary catalog search. */ }
  }

  function viewSupplier({row,supplier}) {
    return `<section class="page product"><header class="page__head"><a href="#catalog">← К результатам поиска</a>
      <h1>${esc(row.name)}</h1><p>${esc(row.brand)} · ${esc(row.concentration)}</p></header>
      <div class="product__layout"><div class="gallery"><img class="perfume" alt="" src="${supplier.placeholder}"></div>
      <div><h2>Варианты</h2><ul>${row.variants.map(v=>"<li>"+esc(supplier.volumeLabel(v))+"</li>").join("")}</ul>
      <p>Цена и наличие уточняются</p></div></div></section>`;
  }

  function updateGrid() {
    var grid = $('#grid'); if (!grid) return;
    var list = filtered(), n = list.length;
    $('#cat-count').textContent = n ? 'Найдено ' + n + ' ' + plural(n, ['аромат', 'аромата', 'ароматов']) : 'Ничего не нашлось';
    var chips = [];
    if (F.q.trim()) chips.push(chip('q', '', 'Поиск: ' + F.q.trim()));
    F.brand.forEach(function (b) { chips.push(chip('brand', b, b)); });
    if (F.max != null) chips.push(chip('max', '', 'До ' + rub(F.max)));
    $('#chips').innerHTML = chips.join('');
    var act = F.brand.length + (F.max != null ? 1 : 0), fn = $('#filters-n'), ap = $('#filters-apply');
    if (fn) { fn.hidden = !act; fn.textContent = act; }
    if (ap) ap.textContent = n ? 'Показать ' + n + ' ' + plural(n, ['аромат', 'аромата', 'ароматов']) : 'Ничего не нашлось';
    if (!n) {
      grid.outerHTML = '<div class="empty" id="grid"><h2>По этим условиям ароматов нет</h2>' +
        '<p>Уберите часть фильтров или проверьте запрос — возможно, аромат записан латиницей.</p>' +
        '<button class="btn" data-action="reset">Сбросить фильтры</button></div>';
      $('#more').innerHTML = '';
      renderSupplier();
      return;
    }
    if (!grid.classList.contains('grid')) { grid.outerHTML = '<div class="grid" id="grid"></div>'; grid = $('#grid'); }
    grid.innerHTML = list.slice(0, shown).map(card).join('');
    $('#more').innerHTML = n > shown
      ? '<button class="btn btn--ghost" data-action="more">Показать ещё ' + Math.min(PAGE, n - shown) + '</button>' : '';
    renderSupplier();
  }

  /* ---------- Страница аромата ---------- */

  function volsHtml(p) {
    return '<h2>Варианты</h2><div class="vols__grid">' + p.options.map((v, displayedIndex) =>
      '<button type="button" class="vol" data-action="vol" data-index="'+displayedIndex+
      '" aria-pressed="'+(sel===displayedIndex)+'"><b>'+esc(v.title)+'</b><span>'+
      (v.old ? '<s>'+rub(v.old)+'</s> ' : '')+rub(v.price)+'</span></button>'
    ).join('')+'</div>';
  }

  function buybarHtml(p) {
    var v = p.options[sel];
    return '<div><b>' + rub(v.price * qty) + '</b><span>' + esc(v.title) + (qty > 1 ? ' × ' + qty : '') + '</span></div>' +
      '<button class="btn" data-action="add">В корзину</button>';
  }

  function priceHtml(p) {
    var v = p.options[sel];
    return '<b>' + rub(v.price * qty) + '</b><span>' + esc(v.title) +
      (qty > 1 ? ', ' + qty + ' шт. по ' + rub(v.price) : '') + '</span>';
  }

  function viewProduct(p) {
    current = p; qty = 1;
    sel = 0;
    var related = PRODUCTS.filter(function (x) { return x.b === p.b && x.id !== p.id; }).slice(0, 4);
    return '<section class="page product">' +
      '<nav class="crumbs" aria-label="Вы здесь"><a href="#catalog" data-action="reset-go">Каталог</a><span>/</span>' +
      '<a href="#catalog" data-go-brand="' + esc(p.b) + '">' + esc(p.b) + '</a><span>/</span><span>' + esc(p.n) + '</span></nav>' +
      '<div class="product__layout">' +
      '<div class="product__art niche" id="p-art">' + gallery(p) + '</div>' +
      '<div><a class="product__brand" href="#catalog" data-go-brand="' + esc(p.b) + '">' + esc(p.b) + '</a>' +
      '<h1>' + esc(p.n) + '</h1>' +
      '<p class="product__meta">' + GENDER[p.g] + '</p>' +
      '<div class="vols" id="p-vols">' + volsHtml(p) + '</div>' +
      '<p class="product__price" id="p-price" aria-live="polite">' + priceHtml(p) + '</p>' +
      '<div class="buy"><div class="qty"><button type="button" data-action="qty" data-d="-1" aria-label="Уменьшить количество">−</button>' +
      '<output id="p-qty">1</output><button type="button" data-action="qty" data-d="1" aria-label="Увеличить количество">+</button></div>' +
      '<button class="btn buy__add" data-action="add">Добавить в корзину</button>' + favBtn(p) + '</div>' +
      info(p) +
      '<ul class="assure"><li>Только оригинальная парфюмерия</li>' +
      '<li>Распив — из оригинального флакона в стеклянный атомайзер</li>' +
      '<li>Доставка по всей России</li></ul>' +
      '</div></div>' +
      (related.length ? '<section class="section"><h2 class="h2 h2--wide">Ещё у этого бренда</h2>' +
        '<div class="grid">' + related.map(card).join('') + '</div></section>' : '') +
      '<div class="buybar" id="buybar">' + buybarHtml(p) + '</div>' +
      '</section>';
  }

  function refreshProduct() {
    $('#p-vols').innerHTML = volsHtml(current);
    $('#p-price').innerHTML = priceHtml(current);
    $('#p-qty').textContent = qty;
    $('#buybar').innerHTML = buybarHtml(current);
  }

  /* ---------- Бренды ---------- */

  function viewBrands() {
    var groups = {};
    brandsList().forEach(function (b) { var l = b.name.charAt(0).toUpperCase(); (groups[l] = groups[l] || []).push(b); });
    var letters = Object.keys(groups).sort();
    return '<section class="page"><header class="page__head"><h1>Бренды<i class="dot"></i></h1>' +
      '<p>Выберите бренд, чтобы открыть его ароматы в каталоге.</p></header>' +
      '<div class="letters">' + letters.map(function (l) { return '<a href="#brands" data-action="letter" data-letter="' + esc(l) + '">' + esc(l) + '</a>'; }).join('') + '</div>' +
      '<div class="brands">' + letters.map(function (l) {
        return '<section id="letter-' + esc(l) + '"><h2>' + esc(l) + '</h2>' + groups[l].map(function (b) {
          return '<a href="#catalog" data-go-brand="' + esc(b.name) + '">' + esc(b.name) + '<em>' + b.n + '</em></a>';
        }).join('') + '</section>';
      }).join('') + '</div></section>';
  }

  /* ---------- Доставка, о магазине, избранное ---------- */

  function viewDelivery() {
    return '<section class="page"><header class="page__head"><h1>Доставка и оплата<i class="dot"></i></h1>' +
      '<p>Отправляем заказы по всей России.</p></header>' +
      '<div class="prose"><div>' +
      '<h2>Как проходит заказ</h2><ol class="steps">' +
      '<li><span><b>Соберите корзину</b><span>Выберите ароматы и объём: распив от 3 до 50 мл или целый флакон.</span></span></li>' +
      '<li><span><b>Оставьте контакты</b><span>Имя, телефон, город и удобный способ доставки.</span></span></li>' +
      '<li><span><b>Подтвердите заказ с менеджером</b><span>Он проверит наличие, назовёт срок и стоимость доставки и согласует оплату.</span></span></li>' +
      '<li><span><b>Получите посылку</b><span>Флаконы и атомайзеры упаковываем так, чтобы они доехали целыми.</span></span></li></ol>' +
      '</div><div>' +
      '<h2>Способы доставки</h2><p>' + DELIVERY.map(esc).join('. ') + '.</p>' +
      '<p>Срок и стоимость зависят от города и выбранного способа — точные цифры назовёт менеджер при подтверждении.</p>' +
      '<h2>Оплата</h2><p>Способ оплаты согласуем при подтверждении заказа.</p>' +
      '<h2>Остались вопросы?</h2>' + faqHtml() +
      '</div></div></section>';
  }

  function viewAbout() {
    var rows = [
      ['Оригинальная парфюмерия', 'От классики больших домов до нишевых марок. Если аромат существует, скорее всего, он у нас есть.', 'catalog', 'Открыть каталог'],
      ['Распив и пробники от 3 до 50 мл', 'Не обязательно покупать флакон, чтобы понять, ваш ли это запах. Возьмите несколько миллилитров, поносите и решайте спокойно.', 'decant', 'Как устроен распив'],
      ['Оперативная доставка по всей России', 'Быстро собираем заказы и отправляем в любой город. Флаконы и атомайзеры упаковываем так, чтобы они доехали целыми.', 'delivery', 'Доставка и оплата']
    ];
    return '<section class="about"><h1 class="visually-hidden">О магазине «Ароматно и точка»</h1>' +
      '<div class="about__logo"><img src="assets/img/logo-full.webp" srcset="assets/img/logo-full-768.webp 768w, assets/img/logo-full.webp 1536w" sizes="(max-width: 1040px) 100vw, 1040px" width="1536" height="1024" decoding="async" alt="Логотип «Ароматно и точка»: буква А в виде парфюмерного флакона и название магазина"></div>' +
      '<div class="wrap about__rows">' + rows.map(function (r) {
        return '<div class="about__row"><h2 class="h2">' + r[0] + '</h2>' +
          '<div><p>' + r[1] + '</p><a class="link" href="#' + r[2] + '"' + (r[2] === 'catalog' ? ' data-action="reset-go"' : '') + '>' + r[3] + '</a></div></div>';
      }).join('') + '</div></section>';
  }

  function viewFavorites() {
    var list = favs.map(function (id) { return byId[id]; }).filter(Boolean);
    return '<section class="page"><header class="page__head"><h1>Избранное<i class="dot"></i></h1></header>' +
      (list.length ? '<div class="grid">' + list.map(card).join('') + '</div>'
        : '<div class="empty"><h2>Здесь будут ароматы, которые вы отметили</h2>' +
          '<p>Нажмите на сердце в карточке аромата, чтобы сохранить его и вернуться позже.</p>' +
          '<a class="btn" href="#catalog">Открыть каталог</a></div>') +
      '</section>';
  }

  /* ---------- Корзина ---------- */

  function cartTotal() {
    return cart.reduce(function (s, l) { var v = findVariant(byId[l.id], l.title); return s + (v ? v.price * l.qty : 0); }, 0);
  }

  function cartCount() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }

  function saveCart() { store.set('aromo-cart', cart); renderCart(); window.siteVisits?.(current?.id,cart); }

  function renderCart() {
    var n = cartCount();
    $$('.js-cart-count').forEach(function (c) { c.hidden = !n; c.textContent = n; });
    $$('.js-fav-count').forEach(function (c) { c.hidden = !favs.length; c.textContent = favs.length; });
    var body = $('#cart-body');
    if (!cart.length) {
      body.innerHTML = '<div class="cart-empty"><h3>В корзине пока пусто</h3>' +
        '<p>Начните с каталога — любой аромат можно взять распивом от 3 мл.</p>' +
        '<a class="btn" href="#catalog" data-action="cart-close">Открыть каталог</a></div>';
      return;
    }
    body.innerHTML = '<div class="cart-list">' + cart.map(function (l, i) {
      var p = byId[l.id], v = findVariant(p, l.title);
      return '<div class="line"><a class="line__art niche" href="#product-' + p.id + '" aria-label="' + esc(p.n) + '">' + flacon(p) + '</a>' +
        '<div><p class="line__brand">' + esc(p.b) + '</p><p class="line__name"><a href="#product-' + p.id + '">' + esc(p.n) + '</a></p>' +
        '<p class="line__var">' + esc(v.title) + '</p>' +
        '<div class="qty qty--sm"><button type="button" data-action="line-qty" data-i="' + i + '" data-d="-1" aria-label="Уменьшить количество">−</button>' +
        '<output>' + l.qty + '</output><button type="button" data-action="line-qty" data-i="' + i + '" data-d="1" aria-label="Увеличить количество">+</button></div></div>' +
        '<div class="line__side"><b>' + rub(v.price * l.qty) + '</b><button class="line__del" data-action="line-del" data-i="' + i + '">Удалить</button></div></div>';
    }).join('') + '</div>' +
      '<div class="cart-foot"><div class="total"><span>Итого</span><b>' + rub(cartTotal()) + '</b></div>' +
      '<small>Без учёта доставки — её стоимость назовёт менеджер.</small>' +
      '<a class="btn btn--wide" href="#checkout">Оформить заказ</a></div>';
  }

  function addToCart(id, title, n) {
    var l = cart.find(x => x.id === id && x.title === title);
    if (l) l.qty += n; else cart.push({id,title,qty:n});
    saveCart();
    toast('Добавлено в корзину');
  }

  /* ---------- Оформление ---------- */

  function viewCheckout() {
    if (!cart.length) {
      return '<section class="page"><header class="page__head"><h1>Оформление заказа<i class="dot"></i></h1></header>' +
        '<div class="empty"><h2>Сначала добавьте ароматы в корзину</h2><p>Оформлять пока нечего.</p>' +
        '<a class="btn" href="#catalog">Открыть каталог</a></div></section>';
    }
    var items = cart.map(function (l) {
      var p = byId[l.id], v = findVariant(p, l.title);
      return '<li><span>' + esc(p.b + ' ' + p.n) + '<small>' + esc(v.title) + ' × ' + l.qty + '</small></span><b>' + rub(v.price * l.qty) + '</b></li>';
    }).join('');
    var radios = DELIVERY.map(function (d, i) {
      return '<label class="radio"><input type="radio" name="delivery" value="' + esc(d) + '"' + (i === 0 ? ' checked' : '') + '>' + esc(d) + '</label>';
    }).join('');
    return '<section class="page"><header class="page__head"><h1>Оформление заказа<i class="dot"></i></h1>' +
      '<p>Оставьте контакты — менеджер подтвердит наличие и согласует доставку и оплату.</p></header>' +
      '<div class="checkout"><form class="form" id="order" novalidate>' +
      '<div class="form__row"><label><span>Имя и фамилия</span><input class="field" name="name" autocomplete="name" required></label>' +
      '<label><span>Телефон</span><input class="field" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7" required></label></div>' +
      '<label><span>Город</span><input class="field" name="city" autocomplete="address-level2" required></label>' +
      '<fieldset><legend>Способ доставки</legend>' + radios + '</fieldset>' +
      '<label><span>Адрес или пункт выдачи (можно уточнить позже)</span><input class="field" name="address" autocomplete="street-address"></label>' +
      '<label><span>Как с вами связаться</span><select class="field" name="contact"><option>Telegram</option><option>WhatsApp</option><option>Звонок</option></select></label>' +
      '<label><span>Комментарий к заказу</span><textarea class="field" name="comment"></textarea></label>' +
      '<div data-promo><label class=""><span>Промокод</span><input class="field" name="promo" placeholder="Введите промокод" autocomplete="off" maxlength="32"></label><div data-promo-status role="status" style="font-size:14px;margin:6px 0"></div><div data-gift hidden><label class=""><span>Пробник в подарок</span><input class="field" name="sample" placeholder="Бренд или название аромата" maxlength="180" autocomplete="off"></label><div data-suggestions></div><small>Можно выбрать любой аромат. Если оставите поле пустым, менеджер уточнит ваш выбор.</small></div></div>' +
      '<label class="agree"><input type="checkbox" name="agree" required><span>Согласен на обработку персональных данных для оформления заказа</span></label>' +
      '<p class="form__error" id="order-error" role="alert" hidden></p>' +
      '<button class="btn" type="submit">Отправить заказ</button></form>' +
      '<aside class="summary" aria-label="Ваш заказ"><h2>Ваш заказ</h2><ul>' + items + '</ul>' +
      '<div class="total"><span>Итого</span><b>' + rub(cartTotal()) + '</b></div><small id="delivery-summary">Без учёта доставки.</small></aside>' +
      '</div></section>';
  }

  function fieldError(el, msg) {
    var old = el.parentNode.querySelector('.err'); if (old) old.remove();
    if (msg) {
      el.setAttribute('aria-invalid', 'true');
      var s = document.createElement('span'); s.className = 'err'; s.textContent = msg;
      el.parentNode.appendChild(s);
    } else el.removeAttribute('aria-invalid');
    return !msg;
  }

  function submitOrder(form) {
    var f = form.elements, ok = true, first = null;
    function need(el, cond, msg) { if (!fieldError(el, cond ? '' : msg)) { ok = false; first = first || el; } }
    need(f.name, f.name.value.trim().length > 1, 'Укажите имя, чтобы менеджер знал, как к вам обращаться');
    need(f.phone, f.phone.value.replace(/\D/g, '').length >= 10, 'Укажите телефон полностью, с кодом — например, +7 900 000-00-00');
    need(f.city, f.city.value.trim().length > 1, 'Укажите город доставки');
    var err = $('#order-error');
    if (!form.gift.valid()) { err.hidden=false; err.textContent=form.gift.error(); f.promo.focus(); return; }
    if (!f.agree.checked) { ok = false; err.hidden = false; err.textContent = 'Отметьте согласие на обработку данных — без него заказ не оформить.'; first = first || f.agree; }
    else err.hidden = true;
    if (!ok) { first.focus(); return; }
    var lines = cart.map(function (l) {
      var p = byId[l.id], v = findVariant(p, l.title);
      return { id: String(l.id), brand: p.b, name: p.n, variant: v.title, qty: l.qty, price: v.price, sum: v.price * l.qty };
    });
    var order = {
      name: f.name.value.trim(), phone: f.phone.value.trim(), city: f.city.value.trim(),
      delivery: f.delivery.value, address: f.address.value.trim(), contact: f.contact.value,
      comment: f.comment.value.trim(), items: lines, total: cartTotal()
    };
    if (form.gift.active()) { order.promo='2027'; order.sample=form.gift.sample(); }
    var text = 'Заказ «Ароматно и точка»\n\n' + lines.map(function (l, i) {
      return (i + 1) + '. ' + l.brand + ' ' + l.name + ' — ' + l.variant + ' × ' + l.qty + ' = ' + rub(l.sum);
    }).join('\n') + '\n\nИтого: ' + rub(order.total) + (order.promo ? '\nПромокод 2027 · Доставка 0 ₽\nПробник в подарок — '+order.sample : ' (без доставки)') + '\n\n' +
      order.name + ', ' + order.phone + '\n' + order.city + ', ' + order.delivery +
      (order.address ? '\nАдрес: ' + order.address : '') + '\nСвязь: ' + order.contact +
      (order.comment ? '\nКомментарий: ' + order.comment : '');

    if (!CFG.orderEndpoint) { showOrderText(text); return; }
    var btn = form.querySelector('[type="submit"]');
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Отправляем…';
    var keyForReceipt;
    var snapshot = JSON.stringify(cart);
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 60000);
    // Keep only a digest and a random receipt key in this tab, never contact details.
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(order)))
      .then(function (bytes) {
        var fingerprint = Array.from(new Uint8Array(bytes)).join('-');
        var key = keyForReceipt = 'aromo-order-' + fingerprint;
        var id = crypto.randomUUID().replace(/-/g, '');
        try { id = sessionStorage.getItem(key) || id; sessionStorage.setItem(key, id); } catch (_) {}
        order.requestId = id;
        return fetch(CFG.orderEndpoint, {method:'POST', headers:{'Content-Type':'application/json'},
          credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal, body:JSON.stringify(order)});
      })
      .then(async function (r) {
        if (r.status === 404 || r.status === 405) { showOrderText(text); return null; }
        if (!r.ok) throw new Error(String(r.status));
        var result = await r.json();
        if (result.ok !== true || result.order !== order.requestId.slice(0,12).toUpperCase()) throw new Error('delivery');
        return result;
      })
      .then(function (result) {
        if (!result) return;
        if (JSON.stringify(cart) !== snapshot) {
          window.alert('Заказ №' + result.order + ' отправлен. Изменённая корзина сохранена.');
          return;
        }
        try { sessionStorage.removeItem(keyForReceipt); } catch (_) {}
        cart = []; saveCart();
        $('#view').innerHTML = '<section class="page done"><header class="page__head"><h1>Заказ №' + result.order + ' отправлен<i class="dot"></i></h1>' +
          (order.promo ? '<p>Промокод 2027 · Бесплатная доставка и пробник в подарок<br>'+esc(order.sample)+'</p>' : '') +
          '<p class="lead">Менеджер свяжется с вами, подтвердит наличие и согласует доставку и оплату.</p></header>' +
          '<a class="btn" href="#catalog">Вернуться в каталог</a></section>';
        window.scrollTo(0, 0);
      })
      .catch(function (error) {
        btn.disabled = false; btn.textContent = 'Отправить заказ';
        err.hidden = false;
        var errors = {
          400: 'Проверьте телефон и поля заказа.',
          409: 'Цена или наличие изменились. Обновите страницу и проверьте корзину.',
          413: 'Сократите комментарий или разделите заказ на части.',
          422: 'Промокод 2027 действует при покупке полноразмерного флакона. Добавьте флакон или очистите поле промокода.',
          429: 'Слишком много заявок. Попробуйте через минуту.'
        };
        err.textContent = (errors[error.message] || 'Не удалось подтвердить отправку. Попробуйте ещё раз.') + ' Корзина сохранена.';
      }).finally(function () { clearTimeout(timer); });
  }

  function showOrderText(text) {
    var links = '';
    if (CFG.telegram) links += '<a class="btn btn--ghost" href="' + esc(CFG.telegram) + '" target="_blank" rel="noopener">Открыть Telegram</a>';
    if (CFG.whatsapp) links += '<a class="btn btn--ghost" href="' + esc(CFG.whatsapp) + '" target="_blank" rel="noopener">Открыть WhatsApp</a>';
    $('#view').innerHTML = '<section class="page done"><header class="page__head"><h1>Заказ не отправлен<i class="dot"></i></h1>' +
      '<p class="lead">Скопируйте текст заказа и отправьте его менеджеру — он подтвердит наличие и согласует доставку и оплату.</p></header>' +
      '<pre class="order-text" id="order-text">' + esc(text) + '</pre>' +
      '<div class="done__actions"><button class="btn" data-action="copy-order">Скопировать текст заказа</button>' + links +
      '<a class="btn btn--ghost" href="#catalog">Вернуться в каталог</a></div></section>';
    window.scrollTo(0, 0);
    $('#view').focus({ preventScroll: true });
  }

  /* ---------- Слои: корзина, меню, фильтры ---------- */
  var overlay = $('#overlay');

  function openLayer(el) {
    closeLayers(true);
    lastFocus = document.activeElement;
    $('#toast').classList.remove('is-on');
    el.classList.add('is-open'); if (el.id !== 'filters') el.setAttribute('aria-hidden', 'false');
    overlay.hidden = false; document.body.classList.add('is-locked');
    var b = el.querySelector('button, a'); if (b) b.focus();
  }

  function closeLayers(silent) {
    var any = false;
    [$('#cart'), $('#menu'), $('#filters')].forEach(function (el) {
      if (!el) return;
      if (el.classList.contains('is-open')) { el.classList.remove('is-open'); any = true; }
      if (el.id !== 'filters') el.setAttribute('aria-hidden', 'true');
    });
    overlay.hidden = true; document.body.classList.remove('is-locked');
    if (any && !silent && lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  var toastT;

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('is-on'); }, 2400);
  }

  /* ---------- Поиск: в шапке и на первом экране ---------- */

  function hideSuggest() {
    $$('.search__results').forEach(function (b) { b.hidden = true; });
    var pop = $('#sheet-popular'); if (pop) pop.hidden = false;
  }

  function suggest(input) {
    var box = input.form && input.form.querySelector('.search__results'); if (!box) return;
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) { box.hidden = true; syncPopular(input, box); return; }
    const matches = catalog.matcher(q);
    var list = PRODUCTS.filter(p => matches(p.search));
    box.innerHTML = list.length
      ? list.slice(0, 5).map(function (p) {
        return '<a class="search__item" href="#product-' + p.id + '">' + flacon(p) + '<span><b>' + esc(p.n) + '</b><span>' + esc(p.b) + ' — от ' + rub(p.min) + '</span></span></a>';
      }).join('') + '<button type="submit" class="search__all">Показать все результаты: ' + list.length + '</button>'
      : '<button type="submit" class="search__all">Искать также в каталоге поставщика</button>';
    box.hidden = false;
    syncPopular(input, box);
  }

  function syncPopular(input, box) {
    var pop = input.form.parentNode.querySelector('.sheet__popular'); if (pop) pop.hidden = !box.hidden;
  }
  // Поиск на телефоне: отдельный экран поверх страницы
  var sheet = $('#search-sheet'), isPhone = window.matchMedia('(max-width: 900px)');

  function openSearch() {
    closeLayers(true);
    sheet.hidden = false; document.body.classList.add('is-locked');
    var i = $('#sheet-input'); i.value = ''; hideSuggest(); $('#sheet-popular').hidden = false; i.focus();
  }

  function closeSearch() {
    if (sheet.hidden) return;
    sheet.hidden = true; document.body.classList.remove('is-locked');
  }
  $('#sheet-popular').innerHTML = '<h2>Из каталога</h2>' + PRODUCTS.filter(function (p) { return p.hit; }).slice(0, 6).map(function (p) {
    return '<a class="search__item" href="#product-' + p.id + '">' + flacon(p) + '<span><b>' + esc(p.n) + '</b><span>' + esc(p.b) + ' — от ' + rub(p.min) + '</span></span></a>';
  }).join('');
  document.addEventListener('input', function (e) { if (e.target.matches('.js-q')) suggest(e.target); });
  document.addEventListener('focusin', function (e) {
    if (!e.target.matches || !e.target.matches('.js-q')) return;
    if (e.target.id === 'finder-input' && isPhone.matches) { e.target.blur(); openSearch(); return; }
    suggest(e.target);
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.js-search')) hideSuggest(); });
  // На главной поиск стоит на первом экране; в шапке он появляется, когда первый экран прокручен
  var heroWatch = null;

  function watchHero(isHome) {
    if (heroWatch) { heroWatch.disconnect(); heroWatch = null; }
    document.body.classList.toggle('is-home', isHome);
    document.body.classList.remove('is-past-hero');
    var f = $('#finder');
    if (!isHome || !f) return;
    if (!('IntersectionObserver' in window)) { document.body.classList.add('is-past-hero'); return; }
    heroWatch = new IntersectionObserver(function (en) {
      document.body.classList.toggle('is-past-hero', !en[0].isIntersecting);
    });
    heroWatch.observe(f);
  }
  // На телефоне цена и кнопка покупки закрепляются внизу, пока основная кнопка не на экране
  var buyWatch = null;

  function watchBuy() {
    if (buyWatch) { buyWatch.disconnect(); buyWatch = null; }
    var b = $('.buy__add'), bar = $('#buybar');
    if (!b || !bar || !('IntersectionObserver' in window)) return;
    buyWatch = new IntersectionObserver(function (en) { bar.classList.toggle('is-on', !en[0].isIntersecting); });
    buyWatch.observe(b);
  }

  /* ---------- Маршруты ---------- */
  var TITLES = { catalog: 'Каталог', brands: 'Бренды', delivery: 'Доставка и оплата', about: 'О магазине', favorites: 'Избранное', checkout: 'Оформление заказа' };

  function go(name) {
    if (location.hash === '#' + name) route(); else location.hash = name;
  }
  let navigation=0;
  async function route() {
    const ticket=++navigation;
    var h = location.hash.replace(/^#/, ''), view = $('#view'), html, title = '';
    closeSearch(); closeLayers(true); hideSuggest(); current = null;
    if (h.indexOf('product-') === 0 && byId[h.slice(8)]) {
      const p=byId[h.slice(8)];
      view.innerHTML='<section class="page" role="status">Загружаем варианты…</section>';
      try { await catalog.details(p); }
      catch {
        if (ticket===navigation) view.innerHTML='<section class="page">Не удалось загрузить товар. <button class="btn" data-action="retry">Повторить</button></section>';
        return;
      }
      if (ticket!==navigation) return;
      if (!p.options.length) {
        view.innerHTML = '<section class="page"><h1>Нет доступных объёмов</h1><p>Этот аромат сейчас недоступен. <a href="#catalog">Вернуться в каталог</a></p></section>';
        return;
      }
      html=viewProduct(p); title=p.b+' '+p.n;
    }
    else if (h === 'supplier-preview' && supplierPreview && F.q.trim()) { html=viewSupplier(supplierPreview); title=supplierPreview.row.name; }
    else if (h === 'catalog') html = viewCatalog();
    else if (h === 'brands') html = viewBrands();
    else if (h === 'delivery') html = viewDelivery();
    else if (h === 'about') html = viewAbout();
    else if (h === 'favorites') html = viewFavorites();
    else if (h === 'checkout') html = viewCheckout();
    else { html = viewHome(); if (h !== 'decant') h = ''; }
    title = title || TITLES[h];
    document.title = (title ? title + ' — ' : '') + 'Ароматно и точка' + (title ? '' : ' — оригинальная парфюмерия, распив от 3 мл');
    view.innerHTML = html;
    const checkout = view.querySelector('#order');
    if (checkout) checkout.gift = window.attachGift(checkout,
      PRODUCTS.map(p => ({label:(p.b+' '+p.n).trim(),search:p.search})), catalog.norm,
      active => { $('#delivery-summary').textContent = active ? 'Доставка 0 ₽ · Пробник 0 ₽' : 'Без учёта доставки.'; }, () => cart.map(l => l.title));
    window.siteVisits?.(current?.id,cart);
    if (h === 'catalog') updateGrid();
    watchHero(h === '' || h === 'decant');
    watchBuy();
    document.body.classList.toggle('is-product', !!current);
    $$('[data-nav]').forEach(function (a) {
      var k = a.getAttribute('data-nav');
      var on = k === 'home' ? (h === '' || h === 'decant') : k === 'catalog' ? (h === 'catalog' || !!current) : k === h;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (h === 'decant') { var d = $('#decant'); if (d) d.scrollIntoView(); }
    else window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ---------- События ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go-brand],[data-go-gender]');
    if (t) {
      F = freshFilters(); shown = PAGE;
      if (t.hasAttribute('data-go-brand')) F.brand = [t.getAttribute('data-go-brand')];
      if (t.hasAttribute('data-go-gender')) F.gender = [t.getAttribute('data-go-gender')];
      e.preventDefault(); go('catalog'); return;
    }
    if (e.target === overlay) { closeLayers(); return; }
    var a = e.target.closest('[data-action]');
    if (!a) return;
    var act = a.getAttribute('data-action'), i;
    switch (act) {
      case 'cart-open': openLayer($('#cart')); break;
      case 'cart-close': closeLayers(); break;
      case 'menu-open': openLayer($('#menu')); break;
      case 'menu-close': closeLayers(); break;
      case 'filters-open': openLayer($('#filters')); break;
      case 'filters-close': closeLayers(); break;
      case 'search-open': openSearch(); break;
      case 'search-close': closeSearch(); break;
      case 'seg':
        F.gender = a.getAttribute('data-g') ? [a.getAttribute('data-g')] : []; shown = PAGE;
        $$('.seg').forEach(function (b) { b.setAttribute('aria-pressed', b === a); });
        updateGrid();
        break;
      case 'fav':
        toggle(favs, a.getAttribute('data-id')); store.set('aromo-favs', favs);
        var on = favs.indexOf(a.getAttribute('data-id')) >= 0;
        $$('.fav[data-id="' + a.getAttribute('data-id') + '"]').forEach(function (b) {
          b.setAttribute('aria-pressed', on);
          b.setAttribute('aria-label', (on ? 'Убрать из избранного' : 'Добавить в избранное') + ': ' + byId[b.getAttribute('data-id')].n);
        });
        renderCart();
        toast(on ? 'Добавлено в избранное' : 'Убрано из избранного');
        if (location.hash === '#favorites' && !on) route();
        break;
      case 'ladder':
        $$('.ladder button').forEach(function (b) { b.setAttribute('aria-pressed', b === a); });
        $('#ladder-out').innerHTML = ladderOut(+a.getAttribute('data-ml'));
        break;
      case 'vol':
        sel = +a.dataset.index;
        refreshProduct();
        $('.vols [data-index="'+sel+'"]').focus({preventScroll:true});
        break;
      case 'qty':
        qty = Math.max(1, Math.min(20, qty + +a.getAttribute('data-d')));
        $('#p-qty').textContent = qty; $('#p-price').innerHTML = priceHtml(current); $('#buybar').innerHTML = buybarHtml(current);
        break;
      case 'photo': {
        const gallery = $('#p-art .gallery');
        gallery.scrollBy({left: gallery.clientWidth * Number(a.dataset.d), behavior:'smooth'});
        break;
      }
      case 'retry': route(); break;
      case 'add': addToCart(current.id, current.options[sel].title, qty); break;
      case 'line-qty':
        i = +a.getAttribute('data-i');
        cart[i].qty += +a.getAttribute('data-d');
        if (cart[i].qty < 1) cart.splice(i, 1);
        saveCart(); if (location.hash === '#checkout') route();
        break;
      case 'line-del':
        cart.splice(+a.getAttribute('data-i'), 1); saveCart();
        if (location.hash === '#checkout') route();
        break;
      case 'more': shown += PAGE; updateGrid(); break;
      case 'reset': F = freshFilters(); shown = PAGE; route(); break;
      case 'reset-go':
        F = freshFilters(); shown = PAGE;
        if (location.hash === '#catalog' && a.getAttribute('href') === '#catalog') route();
        break;
      case 'chip':
        var k = a.getAttribute('data-kind'), v = a.getAttribute('data-value');
        if (k === 'q') F.q = ''; else if (k === 'max') F.max = null; else toggle(F[k], v);
        shown = PAGE; route();
        break;
      case 'letter':
        e.preventDefault();
        var sec = document.getElementById('letter-' + a.getAttribute('data-letter')); if (sec) sec.scrollIntoView();
        break;
      case 'copy-order':
        var txt = $('#order-text').textContent;
        (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject())
          .then(function () { toast('Текст заказа скопирован'); })
          .catch(function () {
            var r = document.createRange(); r.selectNodeContents($('#order-text'));
            var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
            toast('Текст выделен — скопируйте его вручную');
          });
        break;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('.filters input[type="checkbox"]')) { toggle(F[t.name], t.value); shown = PAGE; updateGrid(); }
    else if (t.id === 'sort') { F.sort = t.value; updateGrid(); }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'price-max') {
      var pb = priceBounds(); F.max = +t.value >= pb.hi ? null : +t.value;
      $('#price-out').textContent = rub(+t.value); shown = PAGE; updateGrid();
    } else if (t.id === 'brand-find') {
      const matches = catalog.matcher(t.value);
      $$('#brand-list .check').forEach(function (l) { l.hidden = !matches(catalog.norm(l.textContent)); });
    }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'order') { e.preventDefault(); submitOrder(e.target); }
    else if (e.target.matches('.js-search')) {
      e.preventDefault();
      var qi = e.target.querySelector('.js-q');
      F = freshFilters(); F.q = qi.value.trim(); shown = PAGE;
      hideSuggest(); qi.blur();
      go('catalog');
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!sheet.hidden) closeSearch();
      else if ($$('.search__results').some(function (b) { return !b.hidden; })) hideSuggest(); else closeLayers();
    }
  });

  /* ---------- Подвал: контакты ---------- */
  (function () {
    var c = $('#footer-contacts'), html = '';
    if (CFG.phone) html += '<a href="tel:' + esc(CFG.phone.replace(/[^\d+]/g, '')) + '">' + esc(CFG.phone) + '</a>';
    if (CFG.telegram) html += '<a href="' + esc(CFG.telegram) + '" target="_blank" rel="noopener">Telegram</a>';
    if (CFG.whatsapp) html += '<a href="' + esc(CFG.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a>';
    if (CFG.email) html += '<a href="mailto:' + esc(CFG.email) + '">' + esc(CFG.email) + '</a>';
    c.insertAdjacentHTML('beforeend', html || '<p>Контакты скоро появятся здесь.</p>');
    $('#footer-legal').textContent = '© ' + new Date().getFullYear() + ' Ароматно и точка' + (CFG.legal ? '. ' + CFG.legal : '');
  })();
  renderCart();
  await route();
})().catch(error => {
  console.error(error);
  document.getElementById('view').innerHTML='<section class="page">Не удалось загрузить каталог. <button class="btn" id="reload">Попробовать снова</button></section>';
  document.getElementById('reload').onclick=()=>location.reload();
});
