'use strict';
const $=s=>document.querySelector(s), root=$('#content'), statusBox=$('#status');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api='https://api.aromatno.shop/api', catalog=window.AromoCatalog;
let passwordMode=false;
let products=[],byId=new Map(),tab='',version=0,query='';
const stamp=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК';
function locked(){
  version++;tab='';root.replaceChildren();products=[];byId.clear();
  $('#login').hidden=false;$('nav').hidden=$('#out').hidden=true;
}
function error(e){statusBox.textContent=e.message;statusBox.scrollIntoView({block:'nearest'});}
async function request(path,method='GET',body){
  let r;
  try {r=await fetch(api+path,{method,body,credentials:'include',cache:'no-store',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000)});}
  catch {throw Error('Нет связи с api.aromatno.shop. Проверьте подключение и повторите попытку.')}
  if(r.status===401){
    locked();
    throw Error(path==='/site/login'?(passwordMode?'Неверный пароль.':'Код неверен или истёк.'):'');
  }
  if(r.status===429)throw Error('Слишком много попыток. Повторите вход через 15 минут.');
  if(!r.ok)throw Error(r.status===400?await r.text():'Ошибка сервера '+r.status);
  return r.json();
}
async function loginMode(){
  const status=await request('/site/status');
  passwordMode=status.login==='password';
  const input=$('#login').elements.password;
  input.autocomplete=passwordMode?'current-password':'one-time-code';
  $('#label').textContent=passwordMode?'Пароль администратора':'Одноразовый код';
  $('#hint').textContent=passwordMode?(status.configured?'':'Сначала задайте пароль в консоли Timeweb.'):
    'Сервер пока использует код из Telegram. Для входа по паролю обновите сервер. До обновления отправьте /admin боту.';
  $('#login button').disabled=passwordMode&&!status.configured;
}
$('#login').onsubmit=async e=>{
  e.preventDefault();
  const input=e.target.elements.password, button=$('#login button');
  button.disabled=true;
  try {
    const previous=passwordMode;
    await loginMode();
    if(previous!==passwordMode)throw Error('Способ входа изменился. Введите данные ещё раз.');
    button.disabled=true;
    await request('/site/login','POST',passwordMode?input.value:input.value.trim());
    await openTab('products');
  }catch(err){error(err)}
  finally{input.value='';button.disabled=false}
};
$('#out').onclick=async()=>{try{await request('/site/logout','POST','{}');locked();statusBox.textContent='Вы вышли.'}catch(e){error(e)}};
$('nav').onclick=e=>{if(e.target.dataset.tab)openTab(e.target.dataset.tab)};
async function openTab(name){
  const v=++version;tab=name;statusBox.textContent='Загрузка…';root.replaceChildren();
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===name));
  try {
    const data=await request(name==='users'?'/admin/users':name==='products'?'/admin/session':'/admin/visitors');
    if(v!==version)return;
    $('#login').hidden=true;$('nav').hidden=$('#out').hidden=false;
    if(name!=='users'){
      const result=await catalog.load(true);
      if(v!==version)return;
      if(result.offline)throw Error('Не удалось получить изменения каталога. Обновите раздел.');
      products=result.products;byId=new Map(products.map(p=>[p.id,p]));
    }
    statusBox.textContent='';
    if(name==='products')listProducts();
    if(name==='visitors')visitors(data);
    if(name==='users')users(data);
  }catch(e){if(v===version){if($('nav').hidden)locked();error(e)}else if(!tab)error(e)}
}
function list(rows,placeholder,render,initial=''){
  root.insertAdjacentHTML('beforeend','<input type="search" id="find"><p id="count"></p><div id="list"></div><button id="more">Показать ещё</button>');
  const input=$('#find');input.placeholder=placeholder;input.value=initial;
  let limit=40;
  function draw(){
    const matches=catalog.matcher(input.value);
    const found=rows.filter(r=>matches(r.key));
    $('#count').textContent='Найдено '+found.length+' из '+rows.length;
    $('#list').innerHTML=found.slice(0,limit).map(render).join('');
    $('#more').hidden=limit>=found.length;
  }
  input.oninput=()=>{if(tab==='products')query=input.value;limit=40;draw()};
  $('#more').onclick=()=>{limit+=40;draw()};draw();
}
function listProducts(){
  root.innerHTML='<h1>Товары</h1><button id="add" class="primary">Добавить товар</button>';
  $('#add').onclick=()=>edit();
  list(products.map(p=>({p,key:catalog.norm([p.b,p.n,p.id].join(' '))})),'Бренд, название или ID',({p})=>{
    const img=/^https:\/\//i.test(p.img)?p.img:'https://cdn.aroma-butik.ru/images/categories/goods_new/'+p.img;
    return '<article class="row product">'+(p.img?'<img loading="lazy" alt="" src="'+esc(img)+'">':'')+
      '<div><a href="/#product-'+p.id+'" target="_blank" rel="noopener">'+esc(p.b+' '+p.n)+'</a><small>#'+p.id+' · от '+p.min.toLocaleString('ru-RU')+' ₽</small></div>'+
      '<div class="actions"><button data-edit="'+p.id+'">Изменить</button><button class="danger" data-delete="'+p.id+'">Удалить</button></div></article>';
  },query);
  $('#list').onclick=async e=>{
    const {edit:id,delete:del}=e.target.dataset;
    if(id)return edit(byId.get(id));
    if(!del||!confirm('Удалить «'+byId.get(del).n+'» с сайта и из Telegram?'))return;
    try{await request('/admin/products/'+del,'DELETE');await openTab('products')}catch(err){error(err)}
  };
}
async function edit(p){
  const v=++version;
  try{
    if(p)await catalog.details(p);
    if(v!==version)return;
    const d=p?.detail||{v:[['','']],ph:[]};
    root.innerHTML='<form id="edit"><h1>'+(p?'Изменить товар':'Новый товар')+'</h1>'+
      '<label>Бренд<input name="brand" value="'+esc(p?.b)+'"></label><label>Название<input required name="titleField" value="'+esc(p?.n)+'"></label>'+
      '<label>Раздел<select name="section"><option value="0">Для неё</option><option value="1">Для него</option></select></label>'+
      '<label>Фотографии, по одной ссылке HTTPS или имени файла каталога на строку<textarea rows="3" name="photos">'+esc((d.ph?.length?d.ph:[p?.img]).join('\n'))+'</textarea></label>'+
      '<label>Описание<textarea rows="5" name="description">'+esc(d.d)+'</textarea></label>'+
      '<h2>Варианты и цены в ₽</h2><small>Укажите название, цену и при необходимости старую цену.</small><div id="variants"></div>'+
      '<button type="button" id="variant">+ Вариант</button><p>Изменения будут видны на сайте и в Telegram после обновления страницы.</p>'+
      '<div class="actions"><button class="primary">Сохранить</button><button type="button" id="cancel">Отмена</button></div></form>';
    const f=$('#edit').elements;f.section.value=p?.g==='m'?1:0;
    function add([title='',price='',old=''] = []){
      const row=document.createElement('div');row.className='row variant';
      row.innerHTML='<input required placeholder="Название, объём" value="'+esc(title)+'"><input required type="number" min="1" placeholder="Цена" value="'+esc(price)+'"><input type="number" min="1" placeholder="Старая" value="'+esc(old)+'"><button type="button" aria-label="Убрать вариант">×</button>';
      row.lastChild.onclick=()=>row.remove();$('#variants').append(row);
    }
    d.v.forEach(add);$('#variant').onclick=()=>add();$('#cancel').onclick=listProducts;
    window.scrollTo(0,0);
    $('#edit').onsubmit=async e=>{
      e.preventDefault();
      const variants=Array.from(document.querySelectorAll('.variant'),r=>[r.children[0].value.trim(),+r.children[1].value,+r.children[2].value||null]);
      if(!variants.length||new Set(variants.map(x=>x[0])).size!==variants.length)return error(Error('Нужен хотя бы один вариант. Названия вариантов должны различаться.'));
      const body={brand:f.brand.value.trim(),name:f.titleField.value.trim(),section:+f.section.value,d:f.description.value,
        ph:f.photos.value.split('\n').map(s=>s.trim()).filter(Boolean),v:variants,c:d.c||{}};
      const button=$('#edit .primary');button.disabled=true;
      try{await request('/admin/products'+(p?'/'+p.id:''),p?'PATCH':'POST',JSON.stringify(body));query='';await openTab('products')}
      catch(err){error(err)}finally{button.disabled=false}
    };
  }catch(e){error(e)}
}
function product(id){
  const p=byId.get(id);
  return p?'<a href="/#product-'+id+'" target="_blank" rel="noopener">'+esc(p.b+' '+p.n)+'</a>':'#'+esc(id);
}
function visitors(data){
  root.innerHTML='<h1>Посетители сайта</h1><div class="stats">'+['Онлайн','За 24 часа','За 7 дней','За 30 дней'].map((t,i)=>'<div><small>'+t+'</small><b>'+data.counts[i]+'</b></div>').join('')+
    '</div><p>Учитываются браузеры с согласием на аналитику. Онлайн означает активность за 2 минуты. Данные на '+stamp(data.now*1000)+'.</p><button id="refresh">Обновить</button><p></p>';
  $('#refresh').onclick=()=>openTab('visitors');
  list(data.users.map(u=>({...u,key:catalog.norm(u.id+' '+u.source)})),'ID гостя или источник',u=>
    '<article><b>Гость '+esc(u.id)+'</b> '+(data.now-u.seen<=120?'· Онлайн':'')+'<small>'+stamp(u.seen*1000)+' · '+esc(u.source)+'</small>'+
    '<p>Просмотры · '+(u.viewed.map(product).join(', ')||'—')+'</p>Корзина · '+(u.cart.map(([i,v,q])=>product(i)+' · '+esc(v)+' × '+q).join(', ')||'пуста')+'</article>');
}
function users(rows){
  root.innerHTML='<h1>Пользователи Telegram</h1>';
  list(rows.map(u=>{const title=[u.first_name,u.last_name,u.username?'@'+u.username:'',u.user_id].filter(Boolean).join(' ');return {title,key:catalog.norm(title),time:u.last_activity}}),
    'Имя, username или ID',u=>'<article>'+esc(u.title)+'<small>Последняя активность · '+(u.time?stamp(u.time+'Z'):'—')+'</small></article>');
}
loginMode().then(()=>openTab('products')).catch(error);
