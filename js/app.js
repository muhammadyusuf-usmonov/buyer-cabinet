'use strict';
// Этапы обработки заявки (глазами покупателя). Оплата — отдельная ось.
const STEPS = [
  {id:'received', name:'Принята', limit:0,
   now:'Менеджер получил вашу заявку и скоро начнёт подбор товаров.', next:'Подберём товары у поставщиков и пришлём предложение.'},
  {id:'sourcing', name:'Подбор товаров', limit:5,
   now:'Подбираем товары у поставщиков. Часть позиций уже готова.', next:'Когда подбор закончится, подготовим предложение и счёт.'},
  {id:'offer', name:'Предложение готово', limit:99, invoice:true, action:true,
   now:'Предложение и счёт по подобранным позициям готовы. Остальные позиции ещё подбираем.', next:'После вашего согласования заказ пойдёт в работу.',
   todo:'Проверьте подобранные товары и согласуйте предложение. Если что-то не подходит — напишите менеджеру.'},
  {id:'approved', name:'Согласовано', limit:99, invoice:true,
   now:'Предложение согласовано, оформляем заказ.', next:'Передадим заказ в отгрузку. Сроки считаются от оплаты.'},
  {id:'shipping', name:'Передана в отгрузку', limit:99, invoice:true,
   now:'Заказ по подобранным позициям передан в отгрузку.', next:'Позицию без предложения добавим отдельным дополнением, когда найдём товар.'}
];
const rub = k => (k/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}) + '\u00a0₽';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const q = new URLSearchParams(location.search);
let order, state = STEPS.find(s => s.id === q.get('state'))?.id || 'offer', pay = q.get('pay') || '';

fetch('data/order.json').then(r => r.json()).then(d => { order = d; pay = pay || d.paymentStatus; render(); })
  .catch(() => document.getElementById('app').innerHTML = '<p class="note">Не удалось загрузить данные. Откройте сайт через локальный сервер (см. README).</p>');

function set(s, p){ state = s || state; pay = p || pay; history.replaceState(null,'',`?state=${state}&pay=${pay}`); render(); }

function render(){
  const idx = STEPS.findIndex(s => s.id === state), st = STEPS[idx], paid = pay === 'paid';
  const items = order.items.map(i => ({...i, ok: i.status === 'matched' && i.id <= st.limit}));
  const ok = items.filter(i => i.ok), total = ok.reduce((s,i) => s + i.lineTotalKopecks, 0);
  if (st.limit === 99 && total !== order.totalKopecks) console.warn('Сумма не сходится с order.json');
  const left = items.length - ok.length, pct = Math.round(ok.length / items.length * 100);
  const needAct = st.action || (state === 'approved' && !paid);
  const todo = st.action ? st.todo : (state === 'approved' && !paid ? 'Оплатите счёт, чтобы мы начали отгрузку.' : '');
  document.getElementById('who').textContent = order.payer.name;

  document.getElementById('app').innerHTML = `
  <div class="head"><div><h1>Заявка № ${esc(order.number)}</h1><p class="lead">${esc(st.now)}</p></div>
    <div class="chips"><span class="chip ${needAct?'warn':''}" title="Обработка заявки">Заявка: ${esc(st.name)}</span>
    <span class="chip ${paid?'ok':'gray'}" title="Оплата">Оплата: ${paid?'получена':'не оплачена'}</span></div></div>

  <section class="card" aria-label="Статус обработки">
    <ol class="steps">${STEPS.map((s,i) => `<li class="${i<idx?'done':i===idx?'now':''}" ${i===idx?'aria-current="step"':''}>${esc(s.name)}<small>${i<idx?'пройдено':i===idx?'сейчас':'впереди'}</small></li>`).join('')}</ol>
    <div class="next">
      <div class="box ${needAct?'act':''}"><b>${needAct?'Нужно ваше действие':'Действий не требуется'}</b>${esc(todo || 'Мы сообщим, когда статус изменится.')}
        ${state==='offer'?'<p><button class="btn" id="approve">Согласовать предложение</button></p>':''}</div>
      <div class="box"><b>Что дальше</b>${esc(st.next)}<br><span class="mute">Оплата отслеживается отдельно от обработки заявки.</span></div>
    </div>
  </section>

  <section class="card sum">
    <div><div class="mute">${left? 'Предварительный итог по оценённым позициям':'Итого'}</div>
      <div class="total">${ok.length ? rub(total) : '—'}</div>
      <div class="bar2" role="img" aria-label="Подобрано ${ok.length} из ${items.length}"><i style="width:${pct}%"></i></div>
      <div class="mute">Подобрано ${ok.length} из ${items.length} позиций</div></div>
    <div>${st.invoice
      ? `<a class="btn" href="assets/${esc(order.invoice.filename)}" download="Счёт ${esc(order.invoice.number)}.pdf">Скачать счёт (PDF)</a><div class="sku">${esc(order.invoice.number)} · учебный, 9 позиций</div>`
      : `<button class="btn off" disabled>Счёт пока недоступен</button><div class="sku">Появится вместе с предложением</div>`}</div>
    ${left && ok.length ? `<div class="note" style="flex-basis:100%">Итог может измениться: ${left} ${left===1?'позиция ещё не оценена':'позиций ещё не оценены'} и не входит в сумму. Цена появится после подбора, тогда мы пришлём дополнение к счёту.</div>`:''}
  </section>

  <section class="card"><h2>Позиции заявки</h2>
  <table><thead><tr><th>№</th><th>Ваша позиция → предложение поставщика</th><th class="num">Кол-во</th><th class="num">Цена</th><th class="num">Сумма</th><th>Отгрузка</th></tr></thead><tbody>
  ${items.map(i => i.ok ? `<tr><td data-l="№">${i.id}</td>
    <td class="full"><div class="cl">Вы заказали: ${esc(i.clientName)}</div><div class="sup">Предложено: ${esc(i.supplierName)}</div><div class="sku">Артикул ${esc(i.supplierSku)}</div></td>
    <td class="num" data-l="Кол-во">${i.quantity}\u00a0${esc(i.unit)}</td><td class="num" data-l="Цена">${rub(i.unitPriceKopecks)}</td>
    <td class="num" data-l="Сумма"><b>${rub(i.lineTotalKopecks)}</b></td><td data-l="Отгрузка">${esc(i.shippingEta)}</td></tr>`
  : `<tr class="pend"><td data-l="№">${i.id}</td>
    <td class="full"><div class="cl">Вы заказали: ${esc(i.clientName)}</div><div><span class="pill">Ожидает подбора</span> <span class="cl">Предложения пока нет</span></div></td>
    <td class="num" data-l="Кол-во">${i.quantity}\u00a0${esc(i.unit)}</td><td class="num" data-l="Цена">цена будет позже</td><td class="num" data-l="Сумма">не оценена</td><td data-l="Отгрузка">срок уточняется</td></tr>`).join('')}
  </tbody>${ok.length ? `<tfoot><tr><td colspan="4">${left?`Итого по ${ok.length} оценённым позициям`:'Итого'}</td><td class="num" colspan="2">${rub(total)}</td></tr></tfoot>`:''}</table></section>

  <section class="card"><h2>Реквизиты плательщика</h2><dl>
    <dt>Организация</dt><dd>${esc(order.payer.name)}</dd><dt>ИНН / КПП</dt><dd>${esc(order.payer.inn)} / ${esc(order.payer.kpp)}</dd>
    <dt>Адрес</dt><dd>${esc(order.payer.address)}</dd><dt>Email</dt><dd>${esc(order.payer.email)}</dd></dl>
    <p class="sku">${esc(order.payer.note)}</p></section>`;

  document.getElementById('approve')?.addEventListener('click', () => set('approved'));
  document.getElementById('demoStatus').innerHTML = STEPS.map(s => `<button aria-pressed="${s.id===state}" data-s="${s.id}">${esc(s.name)}</button>`).join('');
  document.getElementById('demoPay').innerHTML = [['unpaid','Не оплачен'],['paid','Оплачен']].map(([v,n]) => `<button aria-pressed="${pay===v}" data-p="${v}">${n}</button>`).join('');
  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => set(b.dataset.s));
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => set(null, b.dataset.p));
}
