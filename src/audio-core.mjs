import { defaultPattern, defaults, ENGINE_VERSION } from './presets.mjs';
export const SAMPLE_RATE = 48000;
export const PEAK_LIMIT = .82;
const TAU = Math.PI * 2;
const NOTES = [48,55,58,62,53,60,57,50,55,62,65,69,58,62,60,55];
const frequency = note => 440 * 2 ** ((note - 69) / 12);
const dbGain = db => 10 ** (db / 20);
const empty = seconds => new Float32Array(Math.round(seconds * SAMPLE_RATE));
const scaled = (audio, gain) => audio.map(value => value * gain);
const recordings = new Map();
const drumRecordings = ['kick','snare','hat'];

// Deterministic procedural stand-ins for this offline edition.
function recording(name) {
  if (!recordings.has(name)) {
    const drum = drumRecordings.indexOf(name);
    const samples = drum >= 0
      ? drumVoice(drum, .16, random(4201 + drum), false)
      : name === 'voice'
        ? phrase({voice:'tone',shape:1,step:.29,level:.32,attack:.045})
        : phrase({voice:'pluck',step:.28,level:.5,attack:.003,duration:5.06});
    recordings.set(name,samples);
  }
  return recordings.get(name);
}

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function osc(phase, shape) {
  if (!shape) return Math.sin(phase);
  let value = 0;
  for (let n = 1; n <= 11; n += shape === 2 ? 2 : 1) {
    value += Math.sin(n * phase) * (shape === 1 && n % 2 === 0 ? -1 : 1) / n;
  }
  return value * .68;
}

function addNote(buffer, time, duration, note, amplitude, voice = 'pluck', shape = 0, attack = .009) {
  const start = Math.round(time * SAMPLE_RATE);
  const length = Math.min(buffer.length - start, Math.round(duration * SAMPLE_RATE));
  const f = frequency(note);
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE;
    const phase = TAU * f * t;
    const envelope = Math.min(1, t / attack, (length - i) / (SAMPLE_RATE * .022));
    let value = osc(phase, shape);
    if (voice === 'pluck') {
      value = (Math.sin(phase) + .45 * Math.sin(phase * 2.001) * Math.exp(-7*t) +
        .29 * Math.sin(phase * 3.006) * Math.exp(-11*t) + .14 * Math.sin(phase * 11) * Math.exp(-30*t)) *
        Math.exp(-3.3*t);
    }
    buffer[start+i] += amplitude * value * envelope;
  }
}

function phrase({voice='pluck',shape=0, step=.258, duration=5, gate=.9, level=.25,
                 attack=.009, octave=0, count=16, notes=NOTES}={}) {
  const buffer = empty(duration);
  for (let i = 0; i < count; i++) {
    const accent = [1,.73,.87,.65][i%4];
    addNote(buffer, .055+i*step, step*gate, notes[i % notes.length]+octave*12, level*accent, voice, shape, attack);
  }
  return buffer;
}

export function lowPass(buffer, hz) {
  const alpha = 1 - Math.exp(-TAU * hz/SAMPLE_RATE);
  let y = 0;
  return buffer.map(x => (y += alpha * (x-y)));
}

function band(buffer, low, high) {
  const bass = lowPass(buffer, low);
  let result = buffer.map((x, i) => x-bass[i]);
  for (let n = 0; n < 3; n++) result = lowPass(result, high);
  return result;
}

export function saturate(buffer, drive) {
  return buffer.map(x => Math.tanh(x * drive) / Math.tanh(drive));
}

export function stepTimes(bpm, swing = 50, count = 16) {
  const step = 60/bpm/4;
  return Array.from({length:count}, (_,i) => .055 + step * (i + (i%2 ? (swing-50)/50 : 0)));
}

function drumVoice(kind, decay, rng, machine) {
  const length = kind === 0 ? decay*3.7 : kind === 1 ? .24 : .10;
  const wave = empty(length);
  for (let i=0; i<wave.length; i++) {
    const t = i/SAMPLE_RATE;
    const noise = 2*rng()-1;
    const fade = Math.min(t/.002,1,(wave.length-i)/160);
    if (kind === 0) {
      const base = machine ? 48 : 77;
      const phase = TAU*(base*t+66*.025*(1-Math.exp(-t/.025)));
      wave[i] = fade * .48 * Math.exp(-t/decay) * (Math.sin(phase) + (!machine ? .23*noise*Math.exp(-t*40) : 0));
    } else if (kind === 1) {
      const burst = machine ? .38 + .62 * Math.exp(-(((t%.012)/.003)**2)) : .72;
      wave[i] = fade * .23 * Math.exp(-t*24) * (noise*burst + .26 * Math.sin(TAU*180*t));
    } else {
      wave[i] = fade * .095 * Math.exp(-t*62) * noise * (1+.6*Math.sin(TAU*6400*t));
    }
  }
  return wave;
}

function addWave(to, wave, at, gain=1, rate=1) {
  const start = Math.max(0,Math.round(at*SAMPLE_RATE));
  const length = Math.min(to.length-start, Math.floor(wave.length/rate));
  for (let i=0; i<length; i++) {
    const p = i*rate;
    const lo = Math.floor(p);
    const hi = Math.min(wave.length-1, lo+1);
    to[start+i] += gain * (wave[lo]+(p-lo)*(wave[hi]-wave[lo]));
  }
}

function drums(bpm, swing, decay, pattern, seed, machine, duration, steps=32) {
  const buffer = empty(duration);
  const timing = random(seed);
  const times = stepTimes(bpm,swing,steps);
  for (let voice=0;voice<3;voice++) {
    times.forEach((time,index) => {
      const jitter = timing()-.5;
      if (!pattern[voice][index%16]) return;
      const wave = machine ? drumVoice(voice,decay,random(seed+71*index+991*voice),true) : recording(drumRecordings[voice]);
      addWave(buffer,wave,time+(machine ? 0 : jitter*.045),machine ? 1 : .76+jitter*.43);
    });
  }
  return buffer;
}

function mix(base, layer, gain=1) {
  for (let i=0;i<base.length;i++) base[i] += gain * layer[i];
  return base;
}

function dampedReflections(source, wet, delay, decay) {
  const result = scaled(source,1-wet*.48);
  const reflected = lowPass(source,4300);
  for (let i=0;i<18;i++) {
    const time = delay + i*(.022 + delay*.35) + .009*Math.sin(i*3);
    const weight = wet*.7*Math.exp(-(time-delay)/(decay*.59));
    addWave(result,reflected,time,weight*(i%4===3 ? -.57 : .78));
  }
  return result;
}

export function measure(buffer) {
  let sum = 0, peak = 0;
  for (const x of buffer) {
    peak = Math.max(peak,Math.abs(x));
    sum += x*x;
  }
  const rms = Math.sqrt(sum/buffer.length);
  return {peak,rms,crest:rms ? 20*Math.log10(peak/rms) : null};
}
export const asDb = amplitude => amplitude > 0 ? (20*Math.log10(amplitude)).toFixed(1) : '−∞';

export function midiEvents(velocity = 93) {
  return NOTES.slice(0,8).map((note,i) => ({note, velocity, on: .055+i*.3, off:.055+i*.3+.24}));
}

function renderMidi(events, shape) {
  const buffer = empty(5);
  events.forEach(({note,velocity,on,off}) =>
    addNote(buffer,on,off-on,note,.32*(velocity/127),'tone',shape,.012));
  return buffer;
}

function synthesize(id, p, seed, pattern) {
  switch(id) {
    case 'A01': {
      const original = recording('voice');
      return [band(original,190,2400),band(original,65,p.cut)];
    }
    case 'A02': {
      const original = recording('voice');
      const dry = scaled(dampedReflections(original,.22,.046,.22),.36);
      const gain = dbGain(p.gain);
      const close = original.map(x => {
        const abs = Math.abs(x);
        return Math.sign(x) * gain * (abs <= .13 ? abs : .13+(abs-.13)/p.ratio);
      });
      return [dry,close];
    }
    case 'A03': {
      const original = recording('voice');
      const rng = random(seed);
      const noisy = original.map(x => x + p.noise/175 * (2*rng()-1));
      return [original.slice(),band(noisy,300,p.cut)];
    }
    case 'A04': {
      const accompaniment = scaled(drums(145,50,.11,defaultPattern,seed,false,5,48),.42);
      const start = .06*SAMPLE_RATE;
      const guitar = scaled(recording('guitar').subarray(start,start+accompaniment.length),.45);
      return [mix(accompaniment.slice(),guitar),mix(accompaniment,guitar,dbGain(p.gain))];
    }
    case 'A05': {
      const clean = recording('guitar').slice();
      return [clean,lowPass(saturate(clean,p.drive),p.tone)];
    }
    case 'A06': {
      const clean = phrase({step:.28});
      const edited = clean.slice();
      const at = Math.round(p.splice*SAMPLE_RATE);
      const region = clean.slice(at,at+Math.round(1.46*SAMPLE_RATE));
      if (p.reverse) region.reverse();
      edited.fill(0,2.17*SAMPLE_RATE);
      addWave(edited,region.map((x,i)=>x*Math.min(1,i/480,(region.length-i)/480)),2.17);
      return [clean,edited];
    }
    case 'A07': {
      const melody = phrase();
      const result = melody.slice();
      if (p.tracks>=2) mix(result,phrase({notes:[36,36,39,43],level:.18,voice:'tone',shape:1}));
      if (p.tracks>=3) mix(result,phrase({notes:[72,67,74,70,69],attack:.045,level:.13,voice:'tone'}));
      if (p.tracks>=4) mix(result,drums(116,50,.16,defaultPattern,seed,false,5),.47);
      return [melody,result];
    }
    case 'A08': {
      const dry = phrase({count:8,step:.37,gate:.38});
      return [dry,dampedReflections(dry,p.wet/100,p.delay/1000,p.decay)];
    }
    case 'A09':
      return [phrase({voice:'tone',shape:0}),lowPass(phrase({voice:'tone',shape:p.shape,attack:p.attack/1000}),p.cut)];
    case 'A10': {
      const step = 60/p.bpm/4;
      const settings = {voice:'tone', shape:1, step,duration:step*24+.1,count:24};
      return [phrase({...settings,gate:.98}),phrase({...settings,gate:p.gate/100,octave:p.octave})];
    }
    case 'A11': {
      const duration = 32*60/p.bpm/4+.1;
      return [drums(p.bpm,50,.097,defaultPattern,seed,false,duration),
        drums(p.bpm,p.swing,p.kick/1000,pattern,seed,true,duration)];
    }
    case 'A12':
      return [renderMidi(midiEvents(93),0),renderMidi(midiEvents(p.velocity),p.shape)];
    case 'A13': {
      const step = 60/p.bpm/4;
      const settings = {step,duration:step*16+.1};
      return [phrase(settings),phrase({...settings,count:p.bars})];
    }
    case 'A14': {
      const a = empty(5), b = empty(5);
      const sample = recording('snare');
      stepTimes(106,50,32).forEach((time,index) => {
        if (index%4!==0 && index%8!==6) return;
        addWave(a,drumVoice(1,.16,random(seed+index*47),false),time);
        addWave(b,sample,time,1,p.rate);
      });
      return [a,b];
    }
    case 'A15': {
      const a = phrase({level:.13});
      return [a,scaled(a,dbGain(p.gain))];
    }
    case 'A16': {
      const a = phrase({attack:.030,level:.31,voice:'tone',shape:1});
      const steps = 2**(p.bits-1);
      return [a,a.map(x=>Math.round(x*steps)/steps)];
    }
    default: throw new Error('Неизвестный звуковой опыт.');
  }
}

export function renderPair(lab, params=defaults(lab), options={}) {
  const {seed=lab.seed,pattern=defaultPattern,matching=lab.match} = options;
  const raw = synthesize(lab.id,params,seed,pattern);
  const faded = raw.map(buffer => {
    const ramp = SAMPLE_RATE*.012;
    for (let i=0;i<ramp;i++) {
      buffer[i] *= i/ramp;
      buffer[buffer.length-1-i] *= i/ramp;
    }
    return buffer;
  });
  const rawStats = faded.map(measure);
  const minRms = Math.min(...rawStats.map(m=>m.rms));
  const gains = rawStats.map(m => matching && lab.match && minRms>0 ? minRms/m.rms : 1);
  const maxPeak = Math.max(...rawStats.map((m,i)=>m.peak*gains[i]));
  const guard = maxPeak > PEAK_LIMIT ? PEAK_LIMIT/maxPeak : 1;
  const [a,b] = faded.map((data,i)=>scaled(data,guard*gains[i]));
  return {a,b,sampleRate:SAMPLE_RATE,duration:a.length/SAMPLE_RATE,stats:[measure(a),measure(b)]};
}

export function fft(buffer, offset=0, size=4096) {
  if (size < 2 || (size & (size-1))) throw Error('Размер FFT должен быть степенью двойки.');
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let n=0,j=0;n<size;n++) {
    re[j] = (buffer[offset+n]??0)*(.5-.5*Math.cos(TAU*n/(size-1)));
    let bit = size>>1;
    for (; j&bit;bit>>=1) j^=bit;
    j^=bit;
  }
  for (let length=2;length<=size;length*=2) {
    for (let step=0;step<length/2;step++) {
      const r = Math.cos(-TAU*step/length), m = Math.sin(-TAU*step/length);
      for (let i=step;i<size;i+=length) {
        const j=i+length/2;
        const xr=re[j]*r-im[j]*m, xi=re[j]*m+im[j]*r;
        re[j]=re[i]-xr; im[j]=im[i]-xi;
        re[i]+=xr; im[i]+=xi;
      }
    }
  }
  return re.slice(0,size/2).map((r,i)=>4*Math.hypot(r,im[i])/size);
}

export function averageSpectrum(buffer, size=4096) {
  const output = new Float64Array(size/2);
  const count = 18;
  for (let i=0;i<count;i++) {
    const frame = fft(buffer,Math.floor((buffer.length-size)*i/(count-1)),size);
    for (let j=0;j<output.length;j++) output[j] += frame[j]*frame[j]/count;
  }
  return output.map(Math.sqrt);
}

export function wav(buffers, metadata={}, rate=SAMPLE_RATE) {
  const gap = buffers.length>1 ? Math.round(rate*.32) : 0;
  const frames = buffers.reduce((length,b)=>length+b.length,0)+gap*(buffers.length-1);
  const info = new TextEncoder().encode(JSON.stringify(metadata)+'\0');
  const paddedInfo = info.length+(info.length%2);
  const dataEnd = 44+frames*4;
  const array = new Uint8Array(dataEnd+20+paddedInfo);
  const view = new DataView(array.buffer);
  const text = (offset,string) => array.set(new TextEncoder().encode(string),offset);
  const u16 = (p,n) => view.setUint16(p,n,true);
  const u32 = (p,n) => view.setUint32(p,n,true);
  text(0,'RIFF');u32(4,array.length-8);text(8,'WAVEfmt ');u32(16,16);
  u16(20,1);u16(22,2);u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);
  text(36,'data');u32(40,frames*4);
  let offset=44;
  buffers.forEach(buffer => {
    for(const sample of buffer) {
      const v = Math.round(Math.max(-1, Math.min(1,sample))*32767);
      view.setInt16(offset,v,true); view.setInt16(offset+2,v,true); offset+=4;
    }
    offset += gap*4;
  });
  text(dataEnd,'LIST');u32(dataEnd+4,12+paddedInfo);text(dataEnd+8,'INFOICMT');
  u32(dataEnd+16,info.length);array.set(info,dataEnd+20);
  return array;
}

export function manifest(lab, params, {seed,matching,pattern}, additional={}) {
  return {format:'evolution-of-sound/audio',version:1,engineVersion:ENGINE_VERSION,preset:lab.id,
    sampleRate:SAMPLE_RATE,channels:'stereo dual mono',seed,params,matching,
    ...(lab.id==='A11' ? {pattern} : {}),synthetic:true,provenance:lab.provenance,...additional};
}
