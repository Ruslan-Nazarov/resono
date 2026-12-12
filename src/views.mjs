import {LESSONS,byId,SOURCES,LINKS,ROUTES,related,dateRange,kindLabels,certaintyLabels,searchLessons} from '../content/catalog.mjs';
import {LABS,labsById} from './presets.mjs';
import {asDb,midiEvents} from './audio-core.mjs';
import {heroWave} from './charts.mjs';
import {icon} from './icons.mjs';

export const nav = [
  ['home','Обзор','home'],['timeline','Хронология','timeline'],['map','Карта связей','map'],
  ['tools','Инструменты','tools'],['lab','Лаборатория','lab'],['route','Мой маршрут','bookmark'],['help','Справка','help']
];
export const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const attrs = (action,value) => `data-action="${action}"${value==null?'':` data-value="${esc(value)}"`}`;
export const btn = (title,action,value,cls='button',glyph='') => `<button type="button" class="${cls}" ${attrs(action,value)}>${glyph?icon(glyph,18):''}${esc(title)}</button>`;
export const iconBtn = (title,action,value,glyph,pressed) => `<button type="button" class="iconbtn" ${attrs(action,value)} title="${esc(title)}" aria-label="${esc(title)}"${pressed==null?'':` aria-pressed="${pressed}"`}>${icon(glyph,19)}</button>`;
const caption = value => `<div class="caption">${esc(value)}</div>`;
const title = (label,main,sub='') => `<header class="heading">${label?caption(label):''}<h1>${esc(main)}</h1>${sub?`<p>${esc(sub)}</p>`:''}</header>`;
const cert = value => `<span class="certainty ${value}">${esc(certaintyLabels[value])}</span>`;
const tag = value => `<span class="chip">${esc(value)}</span>`;
const showDate = l => `<span class="year">${dateRange(l)}</span> <span class="muted">· ${l.dateKind}</span>`;

export function sidebar(page, progress) {
  const count=Object.keys(progress.visited).length;
  return `<button class="brand" ${attrs('nav','home')}><span class="brand-icon">${icon('wave',25)}</span>
  <span>Эволюция<br>звука</span></button>
  <nav>${nav.map(([id,label,glyph])=>`<button ${attrs('nav',id)} ${id===page || page==='lesson'&&id==='timeline'?'aria-current="page"':''} title="${label}">${icon(glyph)}<span>${label}</span></button>`).join('')}</nav>
  <div class="side-bottom"><div class="side-progress"><span>Изучено</span><strong>${count} / ${LESSONS.length}</strong></div>
  <progress max="${LESSONS.length}" value="${count}" aria-label="Изучено эпизодов"></progress>
  <div class="offline"><i></i> Автономный атлас</div></div>`;
}

function feature(l) {
  return `<article class="feature card"><div class="feature-top">${caption(dateRange(l))}<span class="feature-icon">${icon(l.lab==='A11'?'lab':l.lab==='A05'?'wave':'sound',22)}</span></div>
  <h3>${btn(l.title,'lesson',l.id,'text-title')}</h3><p>${esc(l.summary)}</p>
  <div class="feature-foot">${tag(l.area)}${iconBtn('Открыть эпизод «'+l.title+'»','lesson',l.id,'diagonal')}</div></article>`;
}
export function home(progress,pair) {
  return `<div class="page home">
  <section class="hero">
    <div class="hero-copy">${caption('Звуковой атлас · 1900 — 2026')}
    <h1>Что изменилось<br>в музыке, когда<br>появился <em>микрофон?</em></h1>
    <p>Один синтетический голосоподобный сигнал проходит через две модели звукозаписи. Услышьте, какие детали возвращаются, когда полоса частот становится шире.</p>
    <div class="actions">${btn('Послушать разницу','hero-play','E04','button primary','play')}
    ${progress.last?btn('Продолжить','lesson',progress.last,'button quiet','arrow'):btn('Открыть хронологию','nav','timeline','button quiet','arrow')}</div></div>
    <div class="hero-visual"><div class="visual-cap"><span>Сигнал / 01</span><span>1925</span></div>
    ${heroWave(pair)}<div class="visual-foot"><span>Одна фраза · 5 с</span><span>Синтетический голос</span></div></div>
  </section>
  <section class="home-stories"><div class="section-head"><div><h2>Три истории для начала</h2></div>${btn('Все эпизоды','nav','timeline','button quiet','arrow')}</div>
  <div class="features">${['E01','E11','E18'].map(id=>feature(byId[id])).join('')}</div></section>
  <section class="home-routes"><h2>Другие способы исследования</h2><div class="quicklinks">
  ${[['Инструменты','tools','tools'],['Карта связей','map','map'],['Звуковая лаборатория','lab','lab']].map(([t,id,i])=>btn(t,'nav',id,'button',i)).join('')}</div></section></div>`;
}

function filterSelect(id,text,items,value) {
  return `<label class="field"><span>${text}</span><select data-filter="${id}"><option value="">Все</option>
  ${items.map(([k,v])=>`<option value="${esc(k)}"${k===value?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
}

export function timeline(query,filters) {
  const decades = [1900,1910,1920,1930,1940,1950,1960,1970,1980,1990,2000,2010,2020];
  const unique = key => [...new Set(LESSONS.map(l=>l[key]))].sort((a,b)=>a.localeCompare(b,'ru')).map(v=>[v,v]);
  const results=searchLessons(query,filters);
  return `<div class="page">
  ${title('1900 — 2026','Хронология','Проследите, как менялись исполнение, запись и путь звука к слушателю.')}
  <div class="time-rail" aria-label="Десятилетия">${decades.map(year=>`<button ${attrs('decade',year)} aria-pressed="${filters.from===year&&filters.to===Math.min(year+9,2026)}">${year}</button>`).join('')}</div>
  <div class="filters">
   <label class="field"><span>От года</span><input type="number" min="1900" max="2026" data-filter="from" value="${filters.from??1900}"></label>
   <label class="field"><span>До года</span><input type="number" min="1900" max="2026" data-filter="to" value="${filters.to??2026}"></label>
   ${filterSelect('area','Практика',unique('area'),filters.area)}
   ${filterSelect('genre','Жанр',unique('genre'),filters.genre)}
   ${filterSelect('tool','Инструмент',unique('tool'),filters.tool)}
   ${filterSelect('lab','Звуковой опыт',LABS.map(l=>[l.id,l.title]),filters.lab)}
   ${btn('Сбросить','clear',null,'button quiet')}
  </div>
  <p class="muted results-count">${results.length} из ${LESSONS.length} эпизодов${query?` · «${esc(query)}»`:''}</p>
  <div class="timeline">${results.map(l=>`<article class="timeline-row">
    <div class="time-label">${showDate(l)}</div><div class="timeline-info">
    <div class="tags">${tag(l.area)}${cert(l.certainty)}</div><h2>${btn(l.title,'lesson',l.id,'text-title')}</h2>
    <p>${esc(l.summary)}</p></div>${iconBtn('Послушать «'+l.title+'»','hero-play',l.id,'play')}</article>`).join('')||
    '<p class="empty">Эпизоды не найдены. Измените фильтры или запрос.</p>'}</div></div>`;
}
const sourceLine = id => {
  const s=SOURCES[id];
  return `<li><div>${btn(s.title,'source',id,'text-title link','diagonal')}<p>${esc(s.publisher)} · ${esc(s.note)}</p>
    <small>Просмотрено ${s.accessedAt}. Материал доступен по внешней ссылке.</small>
    <details class="url"><summary>Адрес источника</summary><p>${esc(s.url)}</p></details></div></li>`;
};

export function lessonView(l, session, local) {
  const lab=labsById[l.lab];
  return `<div class="page lesson">
  <div class="lesson-head"><div>${caption(dateRange(l)+' · '+l.dateKind)}<h1>${esc(l.title)}</h1>
  <div class="tags">${tag(l.area)}${tag(l.genre)}${cert(l.certainty)}</div></div>
  ${iconBtn(local.bookmarks.includes(l.id)?'Убрать закладку':'В закладки','bookmark',l.id,'bookmark',local.bookmarks.includes(l.id))}</div>
  <p class="lede">${esc(l.summary)}</p>
  <div class="lesson-grid">
    <section class="card compare-section"><div class="section-head"><h2>Послушать A/B</h2>${tag(lab.recorded?'С записью':'Синтез')}</div>
    <p>${esc(l.question)}</p>${compare(lab,session)}
    <div id="display-chart" class="display-chart"></div>
    <div class="actions">${btn('Повторить в лаборатории','lab',l.id,'button','lab')}${btn('Изучить связи','map',l.id,'button quiet','map')}</div></section>
    <aside class="lesson-side card"><h2>Что наблюдать</h2><ol><li>${esc(l.question)}</li>
      <li>Что было одинаковым в A и B и какой след различия вы видите на графике?</li></ol>
      <details><summary>Сверить наблюдение</summary><p>${esc(lab.expected)}</p><p>${esc(lab.limits)}</p></details></aside>
  </div>
  <section class="articles"><h2>Исторический контекст</h2>
    <details open><summary>Что изменилось технически</summary><p>${esc(l.history)}</p></details>
    <details><summary>Какие музыкальные возможности появились</summary><p>${esc(l.practice)}</p></details>
    <details><summary>Что ещё влияло и как это проверить</summary><p>${esc(l.limits)}</p>
    ${l.claims.filter(c=>c.certainty==='hypothesis').map(c=>`<p>${cert(c.certainty)} ${esc(c.text)}</p>`).join('')}</details>
    <details class="sources"><summary>Источники и права · ${l.sourceIds.length}</summary><ul>${l.sourceIds.map(sourceLine).join('')}</ul>
    <p>${esc(lab.provenance)}</p></details>
    <details><summary>Заметка к эпизоду${local.notes[l.id]?' · сохранена':''}</summary>
      <textarea id="note" rows="4" maxlength="4000" aria-label="Заметка к эпизоду">${esc(local.notes[l.id])}</textarea>
      ${btn('Сохранить заметку','note',l.id)}</details>
    <details><summary>Связанные сюжеты · ${related(l.id).length}</summary><ul class="connection-list">
    ${related(l.id).map(e=>`<li>${btn(byId[e.from===l.id?e.to:e.from].title,'lesson',e.from===l.id?e.to:e.from,'text-title link')}<p>${esc(e.text)}</p></li>`).join('')}</ul></details>
  </section></div>`;
}

export function toolsView() {
  return `<div class="page">${title('','Инструменты и способы работы','От рупора и струны до дорожек, цифровых событий и плагинов.')}
  <div class="instrument-grid">${LESSONS.map(l=>`<article class="card instrument"><span class="feature-icon">${icon(l.area==='Исполнение'?'tools':l.area==='Производство'?'lab':'wave')}</span>
    <div>${showDate(l)}<h2>${btn(l.tool,'lesson',l.id,'text-title')}</h2></div><p>${esc(l.summary)}</p>
    <div class="tags">${tag(l.genre)}${cert(l.certainty)}</div><div class="actions">
      ${btn('Эпизод','lesson',l.id,'button quiet','arrow')}${iconBtn('Послушать: '+l.tool,'hero-play',l.id,'play')}</div></article>`).join('')}</div></div>`;
}

export function compare(lab,session) {
  return `<div class="compare"><div class="ab" role="group" aria-label="Условия сравнения">
    ${['A','B'].map(k=>`<button class="ab-button" ${attrs('side',k.toLowerCase())} aria-pressed="${session.slot===k.toLowerCase()}"><b>${k}</b>
    <span>${esc(session.blind&&!session.reveal?'Скрытое условие':lab[session.blind&&session.swap?(k==='A'?'b':'a'):k.toLowerCase()])}</span></button>`).join('')}</div>
    <div class="actions compact">${btn('Воспроизвести','play',null,'button primary','play')}
    ${iconBtn('Остановить','stop',null,'stop')}${iconBtn('Повторять','loop',null,'loop',session.loop)}
    </div></div>`;
}

function patternView(pattern) {
  return `<div class="pattern"><h3>Рисунок B · 16 шагов</h3><div class="steps" role="group" aria-label="Шаги рисунка B">
    <span></span>${pattern[0].map((_,i)=>`<span class="step-n">${i+1}</span>`).join('')}
    ${pattern.map((row,r)=>`<span class="track-title">${['Бочка','Клэп','Хэт'][r]}</span>`+row.map((on,i)=>`<button class="step" ${attrs('step',r+':'+i)} aria-pressed="${!!on}" aria-label="${['Бочка','Клэп','Хэт'][r]}, шаг ${i+1}">${i+1}</button>`).join('')).join('')}</div></div>`;
}

export function labView(l,session) {
  const lab=labsById[l.lab];
  return `<div class="page lab">
  ${title('Звуковая лаборатория',lab.title,'Источник · '+lab.provenance)}
  <div class="lab-switch"><label class="field"><span>Опыт</span><select id="preset">
    ${LABS.map(p=>`<option value="${p.id}"${p.id===lab.id?' selected':''}>${p.id} · ${esc(p.title)}</option>`).join('')}</select></label>
    ${btn(l.title,'lesson',l.id,'button quiet','diagonal')}</div>
  <div class="lab-grid">
   <section class="card compare-section">
    ${compare(lab,session)}
    <div class="section-head chart-head"><div class="tabs" role="group" aria-label="Вид графика">${[['wave','Волна'],['fft','Спектр'],['spec','Спектрограмма']].map(([k,v])=>`<button ${attrs('chart',k)} aria-pressed="${session.chart===k}">${v}</button>`).join('')}</div>
    ${iconBtn('Экспорт изображения SVG','image',null,'export')}</div>
    <div id="display-chart" class="display-chart"></div><div id="metrics" class="metrics"></div>
    <div class="lab-options">
      <label><input type="checkbox" id="blind"${session.blind?' checked':''}> Слепое A/B</label>
      ${session.blind ? btn(session.reveal?'Скрыть условия':'Раскрыть условия','reveal',null,'button quiet'):''}
    </div><p id="blind-hint" class="muted">${session.blind?'Варианты назначены случайно. Сначала опишите различие, затем раскройте условия.':''}</p>
    ${lab.id==='A11'?patternView(session.pattern):''}
    ${lab.id==='A12'?'<details><summary>События Note On / Note Off</summary><div id="midi-events"></div></details>':''}
   </section>
   <aside class="card params"><div class="section-head"><h2>Параметры</h2>${iconBtn('Сбросить опыт','reset',null,'reset')}</div>
    ${lab.controls.map(k=>`<div class="parameter"><label for="param-${k.id}">${esc(k.label)}</label>
      <div><input id="param-${k.id}" type="range" data-param="${k.id}" min="${k.min}" max="${k.max}" step="${k.step}" value="${session.params[k.id]}">
      <input type="number" aria-label="${esc(k.label)} · значение" data-number="${k.id}" min="${k.min}" max="${k.max}" step="${k.step}" value="${session.params[k.id]}">
      <span class="unit">${esc(k.unit)}</span></div></div>`).join('')}
    <label class="match"><input type="checkbox" id="match"${session.matching?' checked':''}${lab.match?'':' disabled'}> Выравнять RMS</label>
    <p class="muted">${lab.match?'Средняя энергия двух сигналов. Воспринимаемая громкость может различаться.':'Различие уровней — часть этого опыта.'}</p>
    <div class="actions">${btn('Сохранить опыт','save-exp',null,'button','bookmark')}${btn('Экспорт A/B WAV','wav',null,'button','export')}</div>
   </aside>
  </div>
  <section class="articles"><details><summary>Что я слышу?</summary><p>${esc(lab.expected)}</p><p>${esc(lab.limits)}</p></details>
    <details><summary>Проверить гипотезу</summary><p>${esc(l.question)}</p><p><b>Изменяемая переменная.</b> ${esc(lab.variable)}.</p>
    <p><b>Контроль.</b> Общий мотив или рисунок и одна частота дискретизации. Меняйте по одному параметру. При сравнении громкости оставляйте мастер на одном уровне.</p></details>
    <details><summary>Источники эпизода · ${l.sourceIds.length}</summary><ul>${l.sourceIds.map(sourceLine).join('')}</ul></details>
  </section></div>`;
}

export function measureView(stats) {
  return `<span><b>${asDb(stats.rms)}</b> дБFS RMS</span><span><b>${asDb(stats.peak)}</b> дБFS пик</span>
    <span><b>${stats.crest?.toFixed(1)??'—'}</b> дБ пик / RMS</span>`;
}
export function midiView(p) {
  return `<table><thead><tr><th>Номер ноты</th><th>On, с</th><th>Off, с</th><th>Velocity B</th></tr></thead><tbody>${
    midiEvents(p.velocity).map(e=>`<tr><td>${e.note}</td><td>${e.on.toFixed(3)}</td><td>${e.off.toFixed(3)}</td><td>${e.velocity}</td></tr>`).join('')
  }</tbody></table>`;
}

function mapNode(l,x,y,active) {
  return `<g role="button" tabindex="0" class="map-node${active?' center':''}" ${attrs('map',l.id)} aria-label="${esc(l.title)}" transform="translate(${x} ${y})">
    <rect x="-93" y="-26" width="186" height="52" rx="11"/><text y="-6" class="node-year">${dateRange(l)}</text>
    <text y="13">${esc(l.tool.length>26?l.tool.slice(0,24)+'…':l.tool)}</text></g>`;
}

export function mapView(id,routeIndex,zoom,edgeId) {
  const center=byId[id];
  const incident=related(id);
  const selectedRoute = routeIndex===null ? null : ROUTES[routeIndex];
  const ids = selectedRoute?.[2] ?? [id,...incident.map(e=>e.from===id?e.to:e.from)];
  const others = [...new Set(ids)].filter(v=>v!==id).slice(0,10);
  const mapIds = [id,...others];
  const mapLinks = LINKS.filter(e=>mapIds.includes(e.from)&&mapIds.includes(e.to));
  const selectedEdge = mapLinks.find(edge=>edge.id===edgeId);
  const pos = Object.fromEntries([[id,[470,218]],...others.map((key,i)=>{
    const angle=(-Math.PI*.50+Math.PI*2*i/others.length);
    return [key,[470+325*Math.cos(angle),218+144*Math.sin(angle)]];
  })]);
  const graph = `<svg id="graph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 436" role="group" aria-label="Граф связей вокруг выбранного эпизода">
    <defs><marker id="map-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z" fill="#bb9374"/></marker></defs>
    ${mapLinks.map(e=>{
      const [x1,y1]=pos[e.from], [x2,y2]=pos[e.to], dx=x2-x1,dy=y2-y1;
      const clip=Math.min(1/Math.max(1,Math.abs(dx)/100),1/Math.max(1,Math.abs(dy)/31));
      const d=`M${x1} ${y1} Q${(x1+x2)/2-dy*.15} ${(y1+y2)/2+dx*.15} ${x2-dx*clip} ${y2-dy*clip}`;
      return `<g class="map-edge" role="button" tabindex="0" ${attrs('edge',e.id)} aria-pressed="${e.id===edgeId}"
      aria-label="${esc(byId[e.from].tool+' → '+byId[e.to].tool+' · '+kindLabels[e.kind])}">
      <title>${esc(kindLabels[e.kind]+': '+e.text)}</title><path class="edge-hit" d="${d}"/>
      <path class="edge ${e.kind}" d="${d}" marker-end="url(#map-arrow)"/></g>`;
    }).join('')}
    ${mapIds.map(key=>mapNode(byId[key],...pos[key],key===id)).join('')}</svg>`;
  return `<div class="page">${title('','Карта связей','Выберите эпизод и проследите, как технические возможности встречались с задачами музыкантов.')}
    <div class="map-controls">${filterSelect('map-route','Тематический маршрут',ROUTES.map(([t],i)=>[String(i),t]),routeIndex===null?'':String(routeIndex))}
    <label class="field"><span>Узел в фокусе</span><select id="map-node">${LESSONS.map(l=>`<option value="${l.id}"${l.id===id?' selected':''}>${dateRange(l)} · ${esc(l.title)}</option>`).join('')}</select></label>
    <div class="actions">${iconBtn('Уменьшить','zoom',-1,'zoomout')}${iconBtn('Увеличить','zoom',1,'zoomin')}</div></div>
    ${selectedRoute?`<div class="route-branch"><p class="muted">${esc(selectedRoute[1])}</p><div class="quicklinks">${selectedRoute[2].map(k=>btn(byId[k].tool,'map',k,'button quiet')).join(' ')}</div></div>`:''}
    ${selectedEdge?`<aside class="card edge-detail" aria-live="polite"><div class="section-head"><h3>${esc(byId[selectedEdge.from].tool+' → '+byId[selectedEdge.to].tool)}</h3>
    ${cert(selectedEdge.certainty)}</div><p><b>${kindLabels[selectedEdge.kind]}.</b> ${esc(selectedEdge.text)}</p>
    ${btn('Открыть источник','source',selectedEdge.sourceId,'button quiet','diagonal')}</aside>`:''}
    <section class="card map-canvas zoom-${zoom}" tabindex="0" aria-label="Прокручиваемая область карты">${graph}</section>
    <div class="map-legend"><span>Сплошная · техническая связь</span><span>Штрих · взаимодействие или влияние</span><span>Точки · гипотеза</span></div>
    <div class="section-head"><div><h2>${esc(center.title)}</h2><p class="muted">${showDate(center)}</p></div>${btn('Открыть эпизод','lesson',id,'button primary','arrow')}</div>
    <p>${esc(center.summary)}</p>
    <div class="relations">${[true,false].map(incoming=>`<section class="card relation"><h3>${incoming?'Откуда пришли':'Куда ведёт'}</h3>
      ${incident.filter(e=>incoming?e.to===id:e.from===id).map(e=>{
        const next=byId[incoming?e.from:e.to];
        return `<details><summary>${esc(next.title)} <small>· ${kindLabels[e.kind]}</small></summary><p>${esc(e.text)}</p>
          <div class="tags">${cert(e.certainty)}${tag(e.effect)}</div><div class="actions">${btn('К узлу','map',next.id,'button quiet','arrow')}
          ${btn('Источник','source',e.sourceId,'button quiet','diagonal')}</div></details>`;
      }).join('')||'<p class="muted">В каталоге нет связей в этом направлении.</p>'}</section>`).join('')}</div></div>`;
}

export function routeView(local) {
  const visited=Object.entries(local.visited).sort((a,b)=>Date.parse(b[1])-Date.parse(a[1]));
  const mini = entries => entries.map(([id,t])=>`<li>${btn(byId[id].title,'lesson',id,'text-title link')}${t?`<small>${new Date(t).toLocaleDateString('ru-RU')}</small>`:''}</li>`).join('');
  return `<div class="page">${title('Личное пространство','Мой маршрут')}
  <div class="route-summary card"><div><b>${visited.length} / ${LESSONS.length}</b><p class="muted">Изучено эпизодов</p></div>
    <div class="actions">${local.last?btn('Продолжить','lesson',local.last,'button primary','arrow'):''}
    ${btn('Резервная копия JSON','backup',null,'button','export')}${btn('Импорт JSON','import',null,'button')}</div></div>
  <div class="route-grid"><section class="card"><h2>Закладки</h2><ul>${mini(local.bookmarks.map(id=>[id]))||'<li class="muted">Пока нет закладок.</li>'}</ul></section>
  <section class="card"><h2>История</h2><ul>${mini(visited)||'<li class="muted">Пока нет посещений.</li>'}</ul></section>
  <section class="card"><h2>Заметки</h2><ul>${Object.entries(local.notes).map(([id,n])=>`<li>${btn(byId[id].title,'lesson',id,'text-title link')}<p class="saved-note">${esc(n)}</p></li>`).join('')||'<li class="muted">Пока нет заметок.</li>'}</ul></section>
  <section class="card"><h2>Сохранённые опыты</h2><ul>${[...local.experiments].reverse().map(e=>`<li>
    ${btn(labsById[e.lab].title,'restore',e.id,'text-title link')}<small>${new Date(e.savedAt).toLocaleString('ru-RU')} · seed ${e.seed}</small></li>`).join('')||'<li class="muted">Пока нет опытов.</li>'}</ul></section></div></div>`;
}

const glossary = [
 ['Темп · BPM','Число музыкальных долей в минуту. Увеличение темпа сокращает промежутки между долями.','A10'],
 ['Децибел · дБ','Логарифмическая мера отношения уровней. В цифровом звуке дБFS отсчитываются от максимального отсчёта.','A15'],
 ['RMS','Среднеквадратическая амплитуда. Учитывает энергию по всему отрезку, включая паузы.','A02'],
 ['Спектр и FFT','Спектр показывает, сколько в сигнале разных частот. FFT вычисляет его из окна отсчётов.','A01'],
 ['Тембр','Характер звука. На него влияют состав частот, атака и затухание.','A09'],
 ['Динамика и компрессия','Динамика описывает перепады уровня. Компрессия может уменьшить разницу между сильными и слабыми участками.','A02'],
 ['Задержка и реверберация','Задержка повторяет звук позже. Реверберация моделирует хвост множества отражений.','A08'],
 ['Тип даты','Публикация стандарта, коммерческий выпуск и внедрение описывают разные события. Период задаёт границы сюжета.','']
];
export function helpView() {
  return `<div class="page">${title('','Справка и источники')}
  <section class="card help-card"><h2>Звук и устройство вывода</h2><p>Начните с умеренной громкости в Windows. Встроенные опыты формируют сигнал локально на 48 кГц, а Web Audio согласует частоту с устройством.</p>
  <label class="field"><span>Устройство вывода</span><select id="output"><option value="">Системное по умолчанию</option></select></label>
  ${btn('Обновить устройства','outputs',null,'button','reset')}${btn('Проверить звук','hero-play','E04','button quiet','play')}</section>
  <section class="articles"><h2>Масштаб интерфейса</h2><div class="actions" role="group" aria-label="Масштаб">
  ${[100,125,150].map(value=>`<button type="button" class="button" ${attrs('ui-zoom',value)} aria-pressed="${value===100}">${value}%</button>`).join('')}</div></section>
  <section class="articles"><h2>Краткий справочник</h2>${glossary.map(([k,v,l])=>`<details><summary>${k}</summary><p>${v}</p>${l?btn('Открыть опыт','preset',l,'button quiet','lab'):''}</details>`).join('')}</section>
  <section class="articles"><h2>Права и метод</h2><p>Аудиоопыты используют встроенные записи и синтез. Авторы записей указаны в опытах, экспорт аудио доступен по CC0 1.0. Для просмотра внешних источников требуется интернет.</p>
  <details class="sources"><summary>Каталог источников · ${Object.keys(SOURCES).length}</summary><ul>${Object.keys(SOURCES).map(sourceLine).join('')}</ul></details>
  <p class="muted">Эволюция звука · 0.9.0</p></section></div>`;
}
