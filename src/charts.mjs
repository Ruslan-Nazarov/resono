import {averageSpectrum,fft,asDb,SAMPLE_RATE} from './audio-core.mjs';
const ink='#a9b2bf', muted='#576470', grid='#2d343f', hot='#f2a45e';
const svg = (w,h,label,children) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><rect width="${w}" height="${h}" fill="#131820"/>${children}</svg>`;
const W=800,H=164, left=44,right=784, top=16,bottom=128;
const x = p => left+(right-left)*p;
const y = p => bottom-(bottom-top)*p;
const text = (a,b,s,anchor='middle') => `<text x="${a}" y="${b}" fill="${ink}" font-family="system-ui" font-size="12" text-anchor="${anchor}">${s}</text>`;
const path = (d,color=hot) => `<path d="${d}" stroke="${color}" stroke-width="1.3" fill="none"/>`;
const n = value => value.toFixed(1);
const point = (x,y) => n(x)+','+n(y);
const line = (x1,y1,x2,y2) => path('M'+point(x1,y1)+'L'+point(x2,y2),grid);
const timeline = duration => [0,.25,.5,.75,1].map(t=>line(x(t),top,x(t),bottom)+text(x(t),149,`${(t*duration).toFixed(1)} с`)).join('');

export function waveChart(data, duration, cursor=true) {
  const envelopes = Array.from({length:540},(_,i)=>{
    let min=0,max=0;
    for (let j=Math.floor(i*data.length/540);j<Math.floor((i+1)*data.length/540);j++) {
      min=Math.min(min,data[j]);max=Math.max(max,data[j]);
    }
    const cx=x(i/539);
    return 'M'+point(cx,y(.5+.49*min))+'L'+point(cx,y(.5+.49*max));
  }).join('');
  return svg(W,H,'Осциллограмма выбранного PCM: время и амплитуда',
    timeline(duration)+line(left,y(.5),right,y(.5))+text(32,y(.5)+4,'0','end')+
    text(32,24,'+1','end')+text(32,130,'−1','end')+path(envelopes)+
    (cursor?`<line id="wave-cursor" x1="${left}" y1="${top}" x2="${left}" y2="${bottom}" stroke="#eef0f2" opacity=".8"/>`:''));
}

export function spectrumChart(data) {
  const amps=averageSpectrum(data);
  const freq=[40,100,250,500,1000,2000,4000,8000,16000];
  const fx = f => x(Math.log(f/40)/Math.log(400));
  const fy = amp => y(Math.max(0,Math.min(1,(20*Math.log10(amp)+95)/95)));
  let d = '';
  for(let i=4;i<amps.length && i*48000/4096<=16000;i++) {
    d+=(d?'L':'M')+point(fx(i*48000/4096),fy(amps[i]));
  }
  const levels=[0,-30,-60,-90];
  return svg(W,H,'Усреднённый FFT по буферу, логарифмическая шкала частот',
    freq.map(f=>line(fx(f),top,fx(f),bottom)+text(fx(f),149,f>=1000?`${f/1000}к`:f)).join('')+
    levels.map(v=>line(left,y((95+v)/95),right,y((95+v)/95))+text(36,y((95+v)/95)+4,v,'end')).join('')+
    path(d)+text(18,151,'дБ')+text(770,158,'Гц','end'));
}

export function spectrogramChart(data,duration) {
  const cols=62,bands=29,size=1024;
  let cells='';
  for(let i=0;i<cols;i++) {
    const frame=fft(data,Math.floor((data.length-size)*i/(cols-1)),size);
    for(let j=0;j<bands;j++){
      const lo=Math.max(1,Math.floor(85*180**(j/bands)*size/SAMPLE_RATE));
      const hi=Math.max(lo+1,Math.ceil(85*180**((j+1)/bands)*size/SAMPLE_RATE));
      let peak=0;
      for(let k=lo;k<hi;k++) peak=Math.max(peak,frame[k]);
      const level=Math.max(0,Math.min(1,(Number(asDb(peak))+75)/62));
      if(level>.04) cells+=`<rect x="${n(x(i/cols))}" y="${n(y((j+1)/bands))}" width="${n((right-left)/cols+.1)}" height="${n((bottom-top)/bands+.1)}" fill="${hot}" opacity="${level.toFixed(2)}"/>`;
    }
  }
  return svg(W,H,'Спектрограмма: частота по вертикали, время по горизонтали, яркость соответствует уровню',
    [0,.25,.5,.75,1].map(t=>text(x(t),149,`${(t*duration).toFixed(1)} с`)).join('')+
    text(35,y(.97)+4,'15к','end')+text(35,y(.5)+4,'1к','end')+text(35,y(0)+4,'85','end')+cells);
}

export function heroWave(pair) {
  const traces = ['a','b'].map((side,k)=>{
    const data = pair[side];
    const d = Array.from({length:192},(_,i)=>{
      let amp=0;
      for(let j=Math.floor(i*data.length/192);j<Math.floor((i+1)*data.length/192);j++) amp=Math.max(amp,Math.abs(data[j]));
      const at=56+i*1.75, level=Math.min(41,amp*53), center=95+k*99;
      return 'M'+point(at,center-level)+'v'+n(level*2);
    }).join('');
    return path(d,k?hot:muted);
  }).join('');
  const tags = `<text x="56" y="49" fill="${ink}">A · РУПОР</text><text x="56" y="147" fill="${hot}">B · МИКРОФОН</text>`;
  const guides = [95,194].map(y=>line(55,y,393,y)).join('');
  return `<svg class="hero-wave" viewBox="0 0 450 251" role="img" aria-label="Реальные огибающие PCM двух моделей записи"><g font-family="system-ui" font-size="11" letter-spacing="2">${tags}</g>${guides}${traces}</svg>`;
}