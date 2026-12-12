import {SAMPLE_RATE} from './audio-core.mjs';
export class Transport {
  context = null;
  master = null;
  source = null;
  stamp = 0;
  offset = 0;
  volume = .42;
  loop = false;
  pair = null;
  side = 'a';
  sink = '';
  revision = 0;

  constructor(status) { this.status = status; }

  get time() {
    if (!this.source || !this.context || !this.pair) return Math.min(this.offset,this.pair?.duration??0);
    const current = this.offset+Math.max(0,this.context.currentTime-this.stamp);
    return this.loop ? current%this.pair.duration : Math.min(this.pair.duration,current);
  }

  setVolume(volume) {
    this.volume=volume;
    this.master?.gain.setTargetAtTime(volume,this.context.currentTime,.028);
  }

  async ensure() {
    if (!this.context || this.context.state==='closed') {
      const next = new AudioContext({latencyHint:'interactive'});
      this.context=next;
      this.master=next.createGain();
      this.master.gain.value=this.volume;
      this.master.connect(next.destination);
      next.onstatechange=()=>{
        if (next!==this.context) return;
        if (this.source && next.state!=='running') {
          this.pause();
          this.status('Вывод звука прерван. Проверьте устройство и нажмите «Воспроизвести».');
        }
      };
      if (this.sink && next.setSinkId) await next.setSinkId(this.sink);
    }
    await this.context.resume();
    if(this.context.state!=='running') throw Error('Устройство вывода недоступно.');
  }

  async play() {
    if(!this.pair || this.source) return;
    const revision = ++this.revision;
    try {
      let timer;
      try {
        await Promise.race([this.ensure(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Устройство не ответило.')),2400);})]);
      } finally {clearTimeout(timer);}
      if(revision!==this.revision || !this.pair) return;
      if (this.offset>=this.pair.duration-.002) this.offset=0;
      const data=this.pair[this.side];
      const node=this.context.createBufferSource();
      const gain=this.context.createGain();
      const buffer=this.context.createBuffer(1,data.length,SAMPLE_RATE);
      buffer.copyToChannel(data,0);
      node.buffer=buffer;
      node.loop=this.loop;
      node.connect(gain).connect(this.master);
      const start=this.context.currentTime;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(1,start+.018);
      this.stamp=start;
      this.source={node,gain};
      node.onended=()=>{
        node.disconnect();
        gain.disconnect();
        if(this.source?.node===node) {
          this.source=null;
          this.offset=this.pair?.duration??0;
          this.status();
        }
      };
      node.start(start,this.offset);
      this.status('');
    } catch(error) {
      if(revision===this.revision) this.status('Звук недоступен. Проверьте устройство вывода и попробуйте ещё раз.');
    }
  }

  pause() {
    ++this.revision;
    const current=this.source;
    if (!current) return;
    this.offset=this.time;
    this.source=null;
    const now=this.context.currentTime;
    if(this.context.state==='running') {
      current.gain.gain.cancelAndHoldAtTime(now);
      current.gain.gain.linearRampToValueAtTime(0,now+.018);
      current.node.stop(now+.020);
    } else {
      current.node.stop();
      current.node.disconnect();
      current.gain.disconnect();
    }
    this.status();
  }

  stop() { this.pause(); this.offset=0; this.status(); }

  replace(pair, side=this.side) {
    const running=!!this.source;
    this.pause();
    this.pair=pair;
    this.side=side;
    this.offset=Math.min(this.offset,Math.max(0,(pair?.duration??0)-.002));
    if(running && pair) void this.play();
    this.status();
  }

  seek(seconds) {
    const running=!!this.source;
    this.pause();
    this.offset=seconds;
    if(running) void this.play();
    this.status();
  }

  setLoop(value) {
    this.offset=this.time;
    this.stamp=this.context?.currentTime??0;
    this.loop=value;
    if(this.source) this.source.node.loop=value;
    this.status();
  }

  async useOutput(id) {
    const wasPlaying=!!this.source;
    this.pause();
    await this.ensure();
    if (!this.context.setSinkId && id) throw Error('Прямой выбор устройства недоступен.');
    if(this.context.setSinkId) await this.context.setSinkId(id);
    this.sink=id;
    if(wasPlaying) await this.play();
  }
}