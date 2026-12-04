// Только после согласия. Не отправляем поля заказа, поисковые запросы и полные URL.
window.siteVisits = (() => {
  const endpoint='https://api.aromatno.shop/api/site/visit';
  const key='aromo-stat', idKey='aromo-visitor';
  let cart=[],product=null,enabled=false,timer,source='Прямой переход';
  try {
    const tag=new URLSearchParams(location.search).get('utm_source');
    source=(tag && /^[\p{L}\d._-]{1,60}$/u.test(tag) ? tag : document.referrer ? new URL(document.referrer).hostname : source);
  } catch {}
  const panel=document.createElement('aside');
  panel.className='analytics-choice';panel.hidden=true;
  panel.innerHTML='<b>Аналитика магазина</b><p>С вашего согласия мы сохраним в браузере случайный ID и передадим магазину источник перехода, время посещения, просмотренные товары и состав корзины. Срок хранения статистики — до 30 дней. Выбор можно изменить внизу страницы.</p><button>Разрешить</button> <button>Отказаться</button>';
  document.body.append(panel);
  const settings=document.createElement('button');
  settings.hidden=true;
  settings.textContent='Настройки аналитики';
  settings.onclick=()=>{panel.hidden=false};
  document.querySelector('#footer-contacts').append(settings);
  function send(){
    if(!enabled || document.hidden)return;
    try {
      if(localStorage.getItem(key)!=='yes')return;
      let visitor=localStorage.getItem(idKey);
      if(!visitor){visitor=crypto.randomUUID().replaceAll('-','');localStorage.setItem(idKey,visitor)}
      fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
        body:JSON.stringify({visitor,source,product,cart})}).catch(()=>{});
    } catch {}
  }
  function schedule(){
    clearTimeout(timer);timer=setTimeout(send,350);
  }
  function choose(yes){
    enabled=yes;panel.hidden=true;
    try {localStorage.setItem(key,yes?'yes':'no');if(!yes)localStorage.removeItem(idKey)}catch{}
    schedule();
  }
  panel.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>choose(i===0));
  fetch('https://api.aromatno.shop/api/site/status',{referrerPolicy:'no-referrer'})
    .then(r=>r.ok?r.json():null).then(result=>{
      if(!result?.ready)return;
      settings.hidden=false;
      const choice=localStorage.getItem(key);
      enabled=choice==='yes';panel.hidden=!!choice;schedule();
    }).catch(()=>{});
  document.addEventListener('visibilitychange',schedule);
  setInterval(send,60000);
  return (id,lines)=>{product=id||null;cart=lines.slice(0,60).map(l=>[l.id,l.title,l.qty]);schedule()};
})();
