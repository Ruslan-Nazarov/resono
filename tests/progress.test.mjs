import test from 'node:test';
import assert from 'node:assert/strict';
import {searchLessons,related} from '../content/catalog.mjs';
import {blank,validateProgress,mergeProgress,persist,loadProgress} from '../src/storage.mjs';
import {defaults,labsById,defaultPattern,ENGINE_VERSION} from '../src/presets.mjs';

test('Russian search combines dates, instruments, genres and experiments',()=>{
  assert.ok(searchLessons('синтезатор',{area:'Производство',from:1960,to:1970}).some(l=>l.id==='E13'));
  assert.ok(searchLessons('микрофон',{lab:'A01',from:1925,to:1925}).some(l=>l.id==='E04'));
  assert.equal(searchLessons('микрофон',{genre:'Транс'}).length,0);
  assert.ok(related('E07').some(e=>e.from==='E11'));
  assert.ok(related('E11').some(e=>e.from==='E07'));
});

const time='2026-11-15T12:00:00.000Z';
const experiment={id:'78aa13bf-bab9-4f2b-8eda-fac87580cdeb',lesson:'E18',lab:'A11',engineVersion:ENGINE_VERSION,
  savedAt:time,seed:0xFEAA,matching:true,pattern:defaultPattern,params:{...defaults(labsById.A11),kick:300}};

test('Progress serializes notes, visits, bookmarks and experiment parameters',async()=>{
  const disk=new Map();
  globalThis.localStorage={getItem:id=>disk.get(id),setItem:(id,value)=>disk.set(id,value)};
  try {
    const value={...blank(),visited:{E18:time},bookmarks:['E18'],last:'E18',notes:{E18:'Бочка в B'},experiments:[experiment]};
    await persist(value);
    assert.deepEqual(await loadProgress(),value);
    await assert.rejects(persist({...value,experiments:[{...experiment,seed:-1}]}));
    assert.deepEqual(await loadProgress(),value);
  } finally {
    delete globalThis.localStorage;
  }
});
test('Backup merges, keeps both notes and rejects invalid schema or mismatched lab settings',()=>{
  const a={...blank(),notes:{E04:'A'},bookmarks:['E04'],experiments:[experiment]};
  const b={...blank(),notes:{E04:'B'},bookmarks:['E05'],experiments:[experiment]};
  const merged=mergeProgress(a,b);
  assert.deepEqual(merged.bookmarks,['E04','E05']);
  assert.equal(merged.experiments.length,1);
  assert.match(merged.notes.E04,/A[\s\S]+B/);
  assert.throws(()=>validateProgress({...b,version:2}));
  assert.throws(()=>validateProgress({...b,experiments:[{...experiment,lesson:'E04'}]}));
  assert.throws(()=>validateProgress({...b,notes:JSON.parse('{"__proto__":"evil"}')}));
  assert.throws(()=>mergeProgress(a,{...b,experiments:[{...experiment,seed:11}]}));
});