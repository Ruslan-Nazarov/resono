import test from 'node:test';
import assert from 'node:assert/strict';
import {LABS,labsById,defaults,defaultPattern} from '../src/presets.mjs';
import {SAMPLE_RATE,PEAK_LIMIT,renderPair,fft,saturate,measure,averageSpectrum,stepTimes,wav,manifest} from '../src/audio-core.mjs';
const options = lab => ({seed:lab.seed,pattern:defaultPattern,matching:lab.match});
const sine = (samples=8192,f=440,amplitude=.28) =>
  Float32Array.from({length:samples},(_,i)=>amplitude*Math.sin(i*2*Math.PI*f/SAMPLE_RATE));
const gap = (a,b) => a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
const cue = (pair,side,t1,t2)=>measure(pair[side].slice(Math.floor(t1*SAMPLE_RATE),Math.floor(t2*SAMPLE_RATE))).rms;

test('FFT locates a 440 Hz sinusoid and nonlinear saturation adds third harmonic',()=>{
  const size=8192;
  const input=sine(size);
  const clean=fft(input,0,size), over=fft(saturate(input,10),0,size);
  const max=clean.indexOf(Math.max(...clean));
  assert.ok(Math.abs(max*SAMPLE_RATE/size-440)<SAMPLE_RATE/size);
  const bin=Math.round(1320*size/SAMPLE_RATE);
  assert.ok(over[bin]>.09);
  assert.ok(over[bin]>clean[bin]*1000);
});

test('A01 wider channel has significantly more high-band energy at equal RMS',()=>{
  const lab=labsById.A01;
  const pair=renderPair(lab);
  const high = buffer=>averageSpectrum(buffer).slice(230,440).reduce((sum,v)=>sum+v*v,0);
  assert.ok(high(pair.b) > 2*high(pair.a));
  assert.ok(Math.abs(pair.stats[0].rms-pair.stats[1].rms)<2e-7);
  assert.equal(pair.a.length,pair.b.length);
});

test('Repeated renders leave the cached stand-ins for voice and guitar intact',()=>{
  for (const id of ['A03','A05']) {
    const lab=labsById[id];
    const first=renderPair(lab);
    const next=renderPair(lab);
    assert.deepEqual(next.a,first.a,id);
    assert.deepEqual(next.b,first.b,id);
  }
});

test('A11 controls timing and actual drum events, not playback pitch or volume',()=>{
  const lab=labsById.A11;
  const params=defaults(lab);
  const empty=Array.from({length:3},()=>Array(16).fill(0));
  const one=structuredClone(empty);
  one[0][3]=1;
  const opts={...options(lab),matching:false};
  const quiet=renderPair(lab,params,{...opts,pattern:empty});
  const beat=renderPair(lab,params,{...opts,pattern:one});
  const slow=stepTimes(100),fast=stepTimes(140),swung=stepTimes(100,66);
  assert.equal(quiet.stats[1].peak,0);
  const event=stepTimes(params.bpm)[3];
  assert.equal(cue(beat,'b',0,event),0);
  assert.ok(cue(beat,'b',event+.015,event+.09)>.15);
  assert.ok(swung[1]>slow[1] && swung[2]===slow[2]);
  assert.ok(Math.abs((slow[1]-slow[0])/(fast[1]-fast[0])-1.4)<1e-12);
  const varying=renderPair(lab,{...params,kick:100},{...opts,pattern:one});
  assert.ok(cue(beat,'b',event+.22,event+.27)>2*cue(varying,'b',event+.22,event+.27));
  const quick=renderPair(lab,{...params,bpm:140},{...opts,pattern:one});
  const quickEvent=stepTimes(140)[3];
  const head=(p,t)=>p.b.slice(Math.round(t*SAMPLE_RATE),Math.round(t*SAMPLE_RATE)+1500);
  assert.deepEqual(head(beat,event),head(quick,quickEvent));
});

test('A02/A04/A15 preserve level differences and global digital peak guard',()=>{
  for(const id of ['A02','A04','A15']){
    const lab=labsById[id];
    const pair=renderPair(lab,defaults(lab),{...options(lab),matching:true});
    const ratio=pair.stats[1].rms/pair.stats[0].rms;
    assert.ok(ratio>.0 && Math.abs(ratio-1)>.09,id);
    assert.ok(Math.max(...pair.stats.map(s=>s.peak))<=PEAK_LIMIT+1e-6);
  }
});

for(const lab of LABS){
  test(lab.id+' renders distinct non-silent PCM and every control changes B',()=>{
    const params=defaults(lab);
    const pair=renderPair(lab,params);
    assert.equal(pair.a.length,pair.b.length);
    assert.ok(pair.stats.every(s=>s.rms>.001 && s.peak<=PEAK_LIMIT+1e-6),lab.id);
    assert.ok(gap(pair.a,pair.b)>.001,lab.id);
    for(const k of lab.controls){
      const value=k.initial===k.min?k.max:k.min;
      const changed=renderPair(lab,{...params,[k.id]:value});
      assert.ok(gap(pair.b,changed.b)>.00005,lab.id+' '+k.id);
    }
  });
}

test('Restored seed is bit-identical in this runtime and another seed changes modeled live rhythm',()=>{
  const lab=labsById.A11,params=defaults(lab),opts=options(lab);
  const fromJSON=JSON.parse(JSON.stringify({params,opts}));
  const first=renderPair(lab,params,opts), next=renderPair(lab,fromJSON.params,fromJSON.opts);
  assert.deepEqual(first.a,next.a);
  assert.deepEqual(first.b,next.b);
  assert.ok(gap(first.a,renderPair(lab,params,{...opts,seed:111}).a)>.01);
});

test('WAV PCM16 stereo frame counts, metadata and A/B separation',()=>{
  const lab=labsById.A05,params=defaults(lab),opts=options(lab);
  const pair=renderPair(lab,params,opts);
  const info=manifest(lab,params,opts);
  const data=Buffer.from(wav([pair.a,pair.b],info));
  assert.equal(data.toString('ascii',0,4),'RIFF');
  assert.equal(data.toString('ascii',8,12),'WAVE');
  assert.equal(data.readUInt32LE(4),data.length-8);
  assert.equal(data.readUInt16LE(20),1);
  assert.equal(data.readUInt16LE(22),2);
  assert.equal(data.readUInt32LE(24),48000);
  assert.equal(data.readUInt16LE(34),16);
  const bytes=data.readUInt32LE(40);
  assert.equal(bytes,(pair.a.length+pair.b.length+15360)*4);
  const t=44+pair.a.length*4;
  assert.ok(data.subarray(t,t+15360*4).every(x=>x===0));
  assert.ok(data.subarray(44,t).some(x=>x!==0));
  assert.equal(data.toString('ascii',44+bytes,48+bytes),'LIST');
  assert.ok(data.includes(Buffer.from('"synthetic":true')));
});
