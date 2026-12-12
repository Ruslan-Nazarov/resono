import {LESSONS,byId,SOURCES,ROUTES,dateRange} from '../content/catalog.mjs';
import {labsById,defaultPattern,defaults,ENGINE_VERSION} from './presets.mjs';
import {renderPair,wav,manifest} from './audio-core.mjs';
import {waveChart,spectrumChart,spectrogramChart} from './charts.mjs';
import {Transport} from './transport.mjs';
import {blank,loadProgress,persist,mergeProgress,openSource,setNativeZoom} from './storage.mjs';
import {icon} from './icons.mjs';
import {nav,sidebar,home,timeline,lessonView,toolsView,labView,mapView,routeView,helpView,
  iconBtn,esc,measureView,midiView} from './views.mjs';

const $ = id => document.getElementById(id);
const main=$('main'), player=$('player'), search=$('search');
const introPair=renderPair(labsById.A01);
const audio=new Transport(status=>{
  if (status) toast(status);
  paintTransport();
});
let local=blank();
let loaded=false;
let corrupt=false;
let history=[{page:'home',id:null}];
let position=0;
let query='',filters={};
let graphRoute=null, graphZoom=0, graphEdge=null;
let session=null;
let outputs=[], uiZoom=100;
let toastTimer, renderTimer, volumeTimer, clockTimer;
let saves=Promise.resolve();

function toast(message) {
  $('toast').textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').textContent='',4200);
}

function changeLocal(next,message='') {
  if (!loaded || corrupt) {
    toast('Личное хранилище недоступно. Проверьте папку данных и перезапустите приложение.');
    return Promise.resolve(false);
  }
  local=next;
  $('sidebar').innerHTML=sidebar(history[position].page,local);
  saves=saves.then(async()=>{
    try { await persist(next); if(message) toast(message); return true; }
    catch(error) { toast('Не удалось записать данные на диск. Экспортируйте резервную копию, пока окно открыто.'); return false; }
  });
  return saves;
}

function prepare(lesson, saved) {
  const lab=labsById[lesson.lab];
  session={
    lesson,lab, params:saved ? {...saved.params}:defaults(lab),
    pattern:structuredClone(saved?.pattern??defaultPattern),
    seed:saved?.seed??lab.seed,matching:saved?.matching??lab.match,
    slot:'a',blind:false,swap:false,reveal:false,loop:false,chart:'wave',
    cache:new Map(),pair:null
  };
  audio.setLoop(false);
  updateAudio();
}

function channel() { return session.blind && session.swap ? (session.slot==='a'?'b':'a') : session.slot; }
function options() { return {seed:session.seed,pattern:session.pattern,matching:session.matching}; }
function updateAudio() {
  if(!session) return;
  clearTimeout(renderTimer);
  try {
    session.pair=renderPair(session.lab,session.params,options());
    session.cache.clear();
    audio.replace(session.pair,channel());
    draw();
  } catch(error) {
    session.pair=null;
    audio.replace(null);
    draw();
    toast('Не удалось создать аудио для опыта. Попробуйте сбросить параметры.');
  }
}
function scheduleAudio() {
  clearTimeout(renderTimer);
  renderTimer=setTimeout(updateAudio,70);
}
function visit(id) {
  if (!loaded || corrupt) return;
  void changeLocal({...local,last:id,visited:{...local.visited,[id]:new Date().toISOString()}});
}

function go(page,id=null,{play=false,saved=null,add=true,focus=true}={}) {
  if (page==='lesson' || page==='lab' || page==='map') {
    if (!byId[id]) id='E04';
  } else if (!nav.some(([key])=>key===page)) return;
  if(add) {
    const current=history[position];
    if(current.page!==page || current.id!==id) {
      history=history.slice(0,position+1);
      history.push({page,id});
      position++;
    }
  }
  clearTimeout(renderTimer);
  audio.stop();
  audio.replace(null);
  session=null;
  if(page==='lab'||page==='lesson') {
    prepare(byId[id],saved);
    visit(id);
  }
  render();
  main.scrollTop=0;
  if (focus) main.focus({preventScroll:true});
  if(play) void audio.play();
}
function redraw() {
  const prev=document.activeElement;
  const id=prev?.id;
  const action=prev?.dataset?.action;
  const value=prev?.dataset?.value;
  const filter=prev?.dataset?.filter;
  const open=[...main.querySelectorAll('details')].map(node=>node.open);
  render();
  [...main.querySelectorAll('details')].forEach((node,i)=>{if(open[i]!=null) node.open=open[i];});
  if(id) $(id)?.focus({preventScroll:true});
  else if(action || filter) {
    const targets=main.querySelectorAll(action ? '[data-action]':'[data-filter]');
    [...targets].find(el=>action ? el.dataset.action===action && el.dataset.value===value:el.dataset.filter===filter)?.focus({preventScroll:true});
  }
}

function render() {
  const {page,id}=history[position];
  $('sidebar').innerHTML=sidebar(page,local);
  $('back').disabled=position===0;
  $('forward').disabled=position>=history.length-1;
  $('crumb').textContent=page==='lesson'?dateRange(byId[id])+' / Эпизод':nav.find(n=>n[0]===page)?.[1]??'';
  const screens={home:()=>home(local,introPair),timeline:()=>timeline(query,filters),map:()=>mapView(id,graphRoute,graphZoom,graphEdge),
    tools:toolsView,lesson:()=>lessonView(byId[id],session,local),lab:()=>labView(byId[id],session),route:()=>routeView(local),help:helpView};
  main.innerHTML=screens[page]();
  player.hidden=!session;
  if(session){
    player.innerHTML=`<span class="player-emblem">${icon('wave',22)}</span>
      <div class="player-title"><strong>${esc(session.lab.title)}</strong><span>Авторская модель</span></div>
      ${iconBtn('Воспроизвести','play',null,'play')}${iconBtn('Остановить','stop',null,'stop')}
      <div class="mini-ab">${['a','b'].map(s=>`<button type="button" data-action="side" data-value="${s}" aria-pressed="false">${s.toUpperCase()}</button>`).join('')}</div>
      <label class="seek"><span id="clock">0.0 / 0.0 с</span><input id="seek" type="range" min="0" max="${session.pair?.duration??0}" step=".01" value="0" aria-label="Положение воспроизведения"></label>
      <label class="volume">${icon('sound',18)}<input type="range" id="volume" min="0" max="1" step=".01" value="${audio.volume}" aria-label="Громкость"></label>`;
    draw();
  } else {
    player.innerHTML='';
    if(page==='help') {paintOutputs(); paintZoom();}
  }
}

function draw() {
  const display=$('display-chart');
  if(!display || !session) return;
  if (!session.pair) {
    display.textContent='Аудиосигнал недоступен для измерения.';
    return;
  }
  const side=channel(), key=session.chart+side, data=session.pair[side];
  if(!session.cache.has(key)) {
    const kind=session.chart;
    const content=kind==='fft'?spectrumChart(data):kind==='spec'?spectrogramChart(data,session.pair.duration):waveChart(data,session.pair.duration);
    session.cache.set(key,content);
  }
  display.innerHTML=session.cache.get(key);
  if($('metrics')) $('metrics').innerHTML=measureView(session.pair.stats[side==='a'?0:1]);
  if($('midi-events')) $('midi-events').innerHTML=midiView(session.params);
  if($('seek')) $('seek').max=session.pair.duration;
  paintTransport();
}

function paintTransport() {
  if(!session) return;
  const running=!!audio.source;
  if(running && !clockTimer) clockTimer=setInterval(updateClock,100);
  if(!running && clockTimer) {clearInterval(clockTimer);clockTimer=null;}
  document.querySelectorAll('[data-action="play"]').forEach(button=>{
    const label=running?'Пауза':'Воспроизвести';
    if(button.classList.contains('iconbtn')){
      button.innerHTML=icon(running?'pause':'play');
      button.setAttribute('aria-label',label);
      button.title=label;
    } else button.innerHTML=icon(running?'pause':'play',18)+label;
    button.disabled=!session.pair;
  });
  document.querySelectorAll('[data-action="side"]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.value===session.slot));
  });
  document.querySelectorAll('[data-action="loop"]').forEach(button=>button.setAttribute('aria-pressed',String(session.loop)));
  updateClock();
}
function updateClock() {
  if(!session?.pair||!$('clock')) return;
  const t=audio.time, end=session.pair.duration, offset=44+740*t/end;
  const label=t.toFixed(1)+' / '+end.toFixed(1)+' с';
  if($('clock').textContent!==label) $('clock').textContent=label;
  if(document.activeElement!==$('seek')) $('seek').value=String(t);
  const cursor=$('wave-cursor');
  if(cursor){cursor.setAttribute('x1',offset);cursor.setAttribute('x2',offset);}
}

function download(filename,parts,type) {
  const blob=new Blob(parts,{type});
  const url=URL.createObjectURL(blob);
  const el=document.createElement('a');
  el.href=url;
  el.download=filename;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function flushRender() {
  clearTimeout(renderTimer);
  updateAudio();
  return !!session?.pair;
}
function getLessonForPreset(id) { return LESSONS.find(l=>l.lab===id)?.id; }

async function refreshOutputs() {
  try {
    outputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId&&d.deviceId!=='default');
    paintOutputs();
    if (!outputs.length) toast('Доступен системный вывод. Выбрать устройство можно в настройках звука Windows.');
  } catch(error) {toast('Список устройств недоступен. Используйте системный вывод Windows.');}
}
function paintOutputs() {
  const select=$('output');
  if(!select) return;
  for(const node of [...select.options].slice(1)) node.remove();
  for(const [index,d] of outputs.entries()) select.add(new Option(d.label||('Выход '+(index+1)),d.deviceId));
  select.value=audio.sink || '';
  if(!select.value && audio.sink) audio.sink='';
}
navigator.mediaDevices?.addEventListener('devicechange',async()=>{
  if(!audio.sink) return;
  try {
    const updated=await navigator.mediaDevices.enumerateDevices();
    if(updated.some(d=>d.deviceId===audio.sink)) return;
    await audio.useOutput('');
    toast('Устройство отключено. Выбран системный вывод.');
    paintOutputs();
  } catch(error){audio.pause(); toast('Устройство отключено. Выберите работающий вывод в Windows.');}
});

function paintZoom() {
  for(const button of main.querySelectorAll('[data-action="ui-zoom"]')) {
    button.setAttribute('aria-pressed',String(Number(button.dataset.value)===uiZoom));
  }
}

const actions={
  nav:key=>{if(key==='timeline'){query=search.value.trim();} if(key==='map'){graphRoute=null;graphZoom=0;graphEdge=null;} go(key);},
  back:()=>{if(position>0){const p=history[--position];go(p.page,p.id,{add:false});}},
  forward:()=>{if(position<history.length-1){const p=history[++position];go(p.page,p.id,{add:false});}},
  lesson:id=>go('lesson',id),
  lab:id=>go('lab',id),
  preset:id=>go('lab',getLessonForPreset(id)),
  map:id=>{
    graphEdge=null;
    if(!ROUTES[graphRoute]?.[2].includes(id)) graphRoute=null;
    const current=history[position];
    if(current.page==='map'){
      history[position]={page:'map',id};
      redraw();
    } else {graphZoom=0;go('map',id);}
  },
  edge:id=>{graphEdge=graphEdge===id?null:id;redraw();},
  zoom:dir=>{graphZoom=Math.max(0,Math.min(3,graphZoom+Number(dir)));redraw();},
  'hero-play':id=>go('lesson',id,{play:true}),
  play:()=>audio.source?audio.pause():void audio.play(),
  stop:()=>audio.stop(),
  side:side=>{if(!session) return; session.slot=side; audio.replace(session.pair,channel()); draw();},
  loop:()=>{session.loop=!session.loop;audio.setLoop(session.loop);},
  chart:value=>{session.chart=value;redraw();},
  reveal:()=>{session.reveal=!session.reveal;redraw();},
  reset:()=>{
    const {lab}=session;
    session.params=defaults(lab);session.pattern=structuredClone(defaultPattern);
    session.seed=lab.seed;session.matching=lab.match;
    updateAudio();redraw();toast('Возвращены исходные параметры.');
  },
  step:(where,node)=>{
    const [r,i]=where.split(':').map(Number);
    session.pattern[r][i]=1-session.pattern[r][i];
    node.setAttribute('aria-pressed',String(!!session.pattern[r][i]));
    scheduleAudio();
  },
  decade:year=>{
    const from=Number(year),to=Math.min(from+9,2026);
    filters=filters.from===from && filters.to===to ? {...filters,from:undefined,to:undefined}:{...filters,from,to};
    redraw();
  },
  clear:()=>{filters={};query='';search.value='';redraw();},
  bookmark:(id,node)=>{
    const was=local.bookmarks.includes(id);
    void changeLocal({...local,bookmarks:was?local.bookmarks.filter(key=>key!==id):[...local.bookmarks,id]},
      was?'Закладка убрана.':'Закладка добавлена.');
    node.setAttribute('aria-pressed',String(!was));
    node.setAttribute('aria-label',was?'В закладки':'Убрать закладку');
    node.title=node.getAttribute('aria-label');
  },
  note:id=>{
    const notes={...local.notes};
    const note=$('note').value.trim();
    if(note) notes[id]=note; else delete notes[id];
    void changeLocal({...local,notes},'Заметка сохранена.');
  },
  'save-exp':()=>{
    if(local.experiments.length>=200){toast('Достигнут предел из 200 опытов.');return;}
    if(!flushRender()) return;
    const saved={id:crypto.randomUUID(),lab:session.lab.id,lesson:session.lesson.id,engineVersion:ENGINE_VERSION,
      params:{...session.params},...options(),pattern:structuredClone(session.pattern),savedAt:new Date().toISOString()};
    void changeLocal({...local,experiments:[...local.experiments,saved]},'Опыт сохранён в «Мой маршрут».');
  },
  restore:id=>{
    const saved=local.experiments.find(e=>e.id===id);
    if(saved)go('lab',saved.lesson,{saved});
  },
  wav:()=>{
    if(!flushRender())return;
    const {a,b}=session.pair;
    const label=session.lab.id+'-AB';
    const meta=manifest(session.lab,session.params,options(),{lesson:session.lesson.id,
      order:[session.lab.a,session.lab.b],secondsEach:session.pair.duration,gapSeconds:.32});
    download(label+'.wav',[wav([a,b],meta)],'audio/wav');
    download(label+'.json',[JSON.stringify(meta,null,2)],'application/json');
    toast('Экспорт A/B передан в загрузки. Между A и B — 0,32 с.');
  },
  image:()=>{
    if(!flushRender())return;
    const graph=$('display-chart').querySelector('svg').cloneNode(true);
    graph.querySelector('#wave-cursor')?.remove();
    download(session.lab.id+'-'+session.chart+'.svg',[new XMLSerializer().serializeToString(graph)],'image/svg+xml');
    toast('График SVG передан в загрузки.');
  },
  backup:()=>{download('evolution-progress.json',[JSON.stringify(local,null,2)],'application/json');toast('Копия маршрута передана в загрузки.');},
  import:()=>$('import-file').click(),
  source:async id=>{
    try { await openSource(SOURCES[id].url); toast('Источник открыт в браузере. Для страницы нужен интернет.'); }
    catch(error){ toast('Не удалось открыть источник. Проверьте интернет или скопируйте адрес из карточки.'); }
  },
  'ui-zoom':async value=>{
    try {await setNativeZoom(Number(value));uiZoom=Number(value);paintZoom();}
    catch(error) {toast('Не удалось изменить масштаб.');}
  },
  outputs:()=>void refreshOutputs()
};

function dispatch(event) {
  const node=event.target.closest('[data-action]');
  if(node) actions[node.dataset.action]?.(node.dataset.value,node);
  if (event.target.closest('.skip')) { event.preventDefault(); main.focus(); }
}
document.addEventListener('click',dispatch);
document.addEventListener('keydown',e=>{
  if ((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k') {e.preventDefault();search.focus();search.select();}
  if ((e.key==='Enter'||e.key===' ') && e.target.matches('g[role="button"]')) {e.preventDefault();dispatch(e);}
});

$('search-form').addEventListener('submit',e=>{
  e.preventDefault(); query=search.value.trim(); filters={}; go('timeline');
});
search.addEventListener('input',()=>{
  if(history[position].page!=='timeline') return;
  query=search.value.trim();
  main.innerHTML=timeline(query,filters);
  main.scrollTop=0;
});

function adjust(input) {
  const key=input.dataset.param??input.dataset.number;
  const control=session.lab.controls.find(k=>k.id===key);
  const val=input.valueAsNumber;
  if(!Number.isFinite(val)) {input.value=session.params[key];return;}
  const clamped=Math.max(control.min, Math.min(control.max, val));
  session.params[key]=clamped;
  for(const target of main.querySelectorAll(`[data-param="${key}"],[data-number="${key}"]`)) target.value=clamped;
  scheduleAudio();
}
document.addEventListener('input',e=>{
  const input=e.target;
  if(input.dataset.param)adjust(input);
  if(input.id==='seek')audio.seek(input.valueAsNumber);
  if(input.id==='volume') {
    audio.setVolume(input.valueAsNumber);
    clearTimeout(volumeTimer);
    volumeTimer=setTimeout(()=>void changeLocal({...local,volume:audio.volume}),200);
  }
});
document.addEventListener('change',async e=>{
  const input=e.target;
  if(input.dataset.number)adjust(input);
  if(input.id==='match'){session.matching=input.checked;updateAudio();}
  if(input.id==='blind'){
    session.blind=input.checked;session.reveal=false;session.swap=audio.pair&&crypto.getRandomValues(new Uint8Array(1))[0]<128;
    audio.replace(session.pair,channel());redraw();
  }
  if(input.id==='preset')actions.preset(input.value);
  if(input.id==='map-node')actions.map(input.value);
  if(input.dataset.filter==='map-route'){
    graphRoute=input.value===''?null:Number(input.value);
    graphEdge=null;
    if(graphRoute!==null)history[position].id=ROUTES[graphRoute][2][0];
    redraw();
  } else if(input.dataset.filter){
    const key=input.dataset.filter;
    if(key==='from'||key==='to'){
      filters[key]=input.value ? Math.max(1900,Math.min(2026,input.valueAsNumber)):undefined;
      if(filters.from>filters.to)filters[key==='from'?'to':'from']=filters[key];
    }else filters[key]=input.value;
    redraw();
  }
  if(input.id==='output') {
    try { await audio.useOutput(input.value);toast('Выход звука выбран.'); }
    catch(error){input.value=audio.sink;toast('Не удалось выбрать устройство. Проверьте его в Windows.');}
  }
  if(input.id==='import-file'){
    const [file]=input.files;
    input.value='';
    if(!file)return;
    try{
      if(file.size>1500000)throw Error('Файл превышает размер резервной копии.');
      const incoming=JSON.parse(await file.text());
      const next=mergeProgress(local,incoming);
      if(await changeLocal(next,'Маршруты объединены.'))render();
    }catch(error){toast('Импорт отклонён. '+error.message);}
  }
});

$('back').innerHTML=icon('left');
$('forward').innerHTML=icon('right');
$('search-icon').innerHTML=icon('search',19);
try {
  local=await loadProgress();
  audio.setVolume(local.volume);
} catch(error){
  corrupt=true;
  toast('Не удалось прочитать личное хранилище. Атлас открыт, сохранение маршрута недоступно.');
}
loaded=true;
render();