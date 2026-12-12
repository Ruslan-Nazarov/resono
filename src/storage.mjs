import {byId} from '../content/catalog.mjs';
import {labsById,ENGINE_VERSION,validPattern,validParams} from './presets.mjs';
const key = 'resono.public.progress.v1';
const host = globalThis.chrome?.webview;
const pending = new Map();
let requestId = 0;
host?.addEventListener('message', e => {
  const {id,ok,value} = e.data;
  const request = pending.get(id);
  if (!request) return;
  pending.delete(id);
  clearTimeout(request.timer);
  if (ok) request.resolve(value);
  else request.reject(new Error('Операция Windows не выполнена.'));
});

function call(type,value) {
  return new Promise((resolve,reject)=>{
    const id = ++requestId;
    const timer = setTimeout(()=>{
      pending.delete(id);
      reject(new Error('Windows не ответила.'));
    },4000);
    pending.set(id,{resolve,reject,timer});
    try { host.postMessage({id,type,value}); }
    catch(error) {
      pending.delete(id);
      clearTimeout(timer);
      reject(error);
    }
  });
}

export const blank = () => ({version:1,visited:{},bookmarks:[],notes:{},experiments:[],last:null,volume:.42});
const record = value => value && typeof value==='object' && !Array.isArray(value);
const timestamp = value => typeof value === 'string' && value.length<=30 && Number.isFinite(Date.parse(value));
const lessonId = id => typeof id==='string' && /^E\d{2}$/.test(id) && !!byId[id];

export function validateProgress(value) {
  if (!record(value) || value.version!==1 || !record(value.visited) || !record(value.notes)
      || !Array.isArray(value.bookmarks) || !Array.isArray(value.experiments)
      || value.experiments.length>200 || value.bookmarks.length>100
      || (value.last!==null && !lessonId(value.last)) ||
      !Number.isFinite(value.volume) || value.volume<0 || value.volume>1) throw new Error('Неподдерживаемый формат маршрута.');
  const visited = Object.entries(value.visited);
  const notes = Object.entries(value.notes);
  if (!value.bookmarks.every(lessonId) || !visited.every(([id,time])=>lessonId(id)&&timestamp(time))
      || !notes.every(([id,note])=>lessonId(id)&&typeof note==='string'&&note.length<=4000))
    throw new Error('В маршруте есть неизвестные эпизоды или некорректные заметки.');
  const seen = new Set();
  const experiments = value.experiments.map(item=>{
    if (!record(item) || typeof item.id!=='string' || !/^[\da-f-]{36}$/i.test(item.id) || seen.has(item.id)
        || typeof item.lab!=='string' || !/^A\d{2}$/.test(item.lab)) throw new Error('Некорректный идентификатор опыта.');
    seen.add(item.id);
    const lab = labsById[item.lab];
    if (!lab || item.engineVersion!==ENGINE_VERSION || !lessonId(item.lesson) || byId[item.lesson].lab!==item.lab ||
        !validParams(lab,item.params) || !validPattern(item.pattern) ||
        !Number.isInteger(item.seed) || item.seed<0 || item.seed>4294967295 ||
        typeof item.matching!=='boolean' || (!lab.match && item.matching) || !timestamp(item.savedAt))
      throw new Error('Опыт создан несовместимой версией или содержит неверные параметры.');
    return {id:item.id,lab:item.lab,engineVersion:item.engineVersion,lesson:item.lesson,
      params:Object.fromEntries(lab.controls.map(k=>[k.id,item.params[k.id]])),pattern:item.pattern,
      seed:item.seed,matching:item.matching,savedAt:item.savedAt};
  });
  return {version:1,visited:Object.fromEntries(visited),notes:Object.fromEntries(notes),
    bookmarks:[...new Set(value.bookmarks)],experiments,last:value.last,volume:value.volume};
}

export function mergeProgress(current,incoming) {
  current = validateProgress(current);
  const checked = validateProgress(incoming);
  const visited = {...current.visited};
  for(const [id,time] of Object.entries(checked.visited)) {
    if (!visited[id] || Date.parse(visited[id])<Date.parse(time)) visited[id] = time;
  }
  const notes = {...current.notes};
  for(const [id,note] of Object.entries(checked.notes)) {
    if (notes[id] && note && notes[id]!==note) {
      const addition = '\n\n[Из резервной копии]\n'+note;
      if (!notes[id].endsWith(addition)) notes[id] += addition;
    } else if (note) notes[id] = note;
  }
  const experiments = new Map(current.experiments.map(item=>[item.id,item]));
  for(const item of checked.experiments) {
    const existing = experiments.get(item.id);
    if (existing && JSON.stringify(item)!==JSON.stringify(existing)) throw new Error('Совпали идентификаторы разных опытов.');
    experiments.set(item.id,item);
  }
  return validateProgress({...current,visited,notes,last:current.last??checked.last,
    bookmarks:[...new Set([...current.bookmarks,...checked.bookmarks])],experiments:[...experiments.values()]});
}

export async function loadProgress() {
  const saved = host ? await call('load') : JSON.parse(localStorage.getItem(key)??'null');
  return saved === null ? blank() : validateProgress(saved);
}

export async function persist(value) {
  const cleaned = validateProgress(value);
  if (host) await call('save',cleaned);
  else localStorage.setItem(key,JSON.stringify(cleaned));
}

export async function setNativeZoom(percent) {
  if (host) return call('zoom',percent);
  document.documentElement.style.zoom=String(percent/100);
}

export async function openSource(url) {
  if (host) return call('open',url);
  window.open(url,'_blank','noopener,noreferrer');
}