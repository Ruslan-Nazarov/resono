import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {LESSONS,LINKS,ROUTES,SOURCES,byId,related} from '../content/catalog.mjs';
import {LABS,labsById,defaults,validParams} from '../src/presets.mjs';
const unique = (ids,name)=>assert.equal(new Set(ids).size,ids.length,name);
const words = s => s.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length??0;
assert.ok(LESSONS.length>=24 && LABS.length>=12 && LINKS.length>=30 && ROUTES.length>=6);
assert.equal(Math.min(...LESSONS.map(l=>l.year)),1900);
assert.equal(Math.max(...LESSONS.map(l=>l.end)),2026);
unique(LESSONS.map(l=>l.id),'Duplicate lesson');
unique(LESSONS.map(l=>l.tool),'Duplicate instrument');
unique(LABS.map(l=>l.id),'Duplicate lab');
unique(LINKS.map(l=>l.id),'Duplicate link');
unique(Object.values(SOURCES).map(s=>s.url),'Duplicate source URL');
for (const lesson of LESSONS) {
  const {id,year,end,lab,sourceIds,history,practice,limits}=lesson;
  const count=words([history,practice,limits].join(' '));
  assert.ok(count>=150 && count<=350,id+': '+count+' words');
  assert.ok(labsById[lab] && related(id).length && lesson.summary && lesson.question, id);
  assert.ok(year>=1900 && end<=2026 && end>=year && lesson.dateKind, id);
  assert.ok(sourceIds.length>=1 && sourceIds.length<=3 && sourceIds.every(s=>SOURCES[s]), id);
  assert.ok(lesson.claims.every(c=>c.sourceIds.length && c.sourceIds.every(s=>SOURCES[s]) && c.limitations),id);
  assert.doesNotMatch([history,practice,limits].join(' '),/TODO|lorem ipsum|заглушка/i,id);
}
for(const lab of LABS){
  assert.ok(LESSONS.some(l=>l.lab===lab.id),lab.id);
  assert.ok(lab.a&&lab.b&&lab.expected&&lab.variable&&lab.limits&&lab.provenance,lab.id);
  assert.ok(validParams(lab,defaults(lab)),lab.id);
}
for (const link of LINKS) {
  assert.ok(byId[link.from]&&byId[link.to]&&SOURCES[link.sourceId]&&link.text&&link.effect&&link.certainty,link.id);
}
for (const [title,context,ids] of ROUTES) {
  assert.ok(title&&context&&ids.length>=3&&ids.every(id=>byId[id]));
}
const seen = new Set(['E04']);
const queue = ['E04'];
while (queue.length) {
  const id=queue.shift();
  for (const e of related(id)) {
    const next=e.from===id?e.to:e.from;
    if(!seen.has(next)){seen.add(next);queue.push(next);}
  }
}
assert.equal(seen.size,LESSONS.length,'Disconnected lessons');
for(const source of Object.values(SOURCES)){
  assert.ok(new URL(source.url).protocol==='https:'&&source.publisher&&source.title&&source.note&&source.accessedAt);
  assert.equal(source.rights,'external_link_only');
}
for(const path of ['src','content','scripts','tests']){
  for(const file of readdirSync(path).filter(name=>name.endsWith('.mjs'))){
    const result=spawnSync(process.execPath,['--check',path+'/'+file],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const source=readFileSync(path+'/'+file,'utf8');
    assert.doesNotMatch(source,/^(?:<<<<<<< |=======\r?$|>>>>>>> )/m);
  }
}
assert.doesNotMatch(readFileSync('index.html','utf8'),/(?:src|href)=["']https?:/i);
for(const path of ['src','content']) assert.ok(readdirSync(path).every(f=>f.endsWith('.mjs')));
console.log(`Catalogue: ${LESSONS.length} lessons, ${LABS.length} labs, ${LINKS.length} links, ${ROUTES.length} routes, ${Object.keys(SOURCES).length} sources. Syntax and local bundle validated.`);
