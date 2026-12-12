import test from 'node:test';
import assert from 'node:assert/strict';
import {Transport} from '../src/transport.mjs';

test('20 quick A/B stop cycles disconnect buffer and gain nodes; device interruption permits retry',async()=>{
  const live=new Set();
  const messages=[];
  let rejectResume=false;
  const duration=.2;
  const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},cancelAndHoldAtTime(){}});
  function node(attributes={}){
    const value={...attributes,
      connect(next){live.add(this);return next;},
      disconnect(){live.delete(this);}};
    return value;
  }
  globalThis.AudioContext=class {
    state='suspended'; currentTime=0; destination={};
    async resume(){
      if(rejectResume) throw Error('device');
      this.state='running';
    }
    createGain(){return node({gain:param()});}
    createBuffer(){return {copyToChannel(){}};}
    createBufferSource(){return node({start(){},stop(){queueMicrotask(()=>this.onended());}});}
  };
  try {
    const transport=new Transport(message=>{if(message)messages.push(message);});
    const data=Float32Array.of(.1,.2,0);
    rejectResume=true;
    transport.replace({a:data,b:data,duration});
    await transport.play();
    assert.equal(transport.source,null);
    assert.match(messages.at(-1),/Звук недоступен/);
    rejectResume=false;
    for(let loop=0;loop<20;loop++){
      await transport.play();
      assert.ok(transport.source);
      transport.replace(transport.pair,loop%2?'a':'b');
      transport.stop();
      await new Promise(queueMicrotask);
      assert.equal(transport.source,null);
      assert.equal(live.size,1,'Only master gain remains');
    }
    await transport.play();
    transport.context.state='suspended';
    transport.context.onstatechange();
    assert.equal(transport.source,null);
    assert.match(messages.at(-1),/прерван/);
    await transport.play();
    assert.ok(transport.source);
    transport.stop();
  } finally {
    delete globalThis.AudioContext;
  }
});