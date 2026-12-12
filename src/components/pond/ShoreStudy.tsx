"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ShoreStudyEngine } from "@/src/engine/pond3d/ShoreStudyEngine";
import styles from "./ShoreStudy.module.css";

export default function ShoreStudy(){
  const [attempt,setAttempt]=useState(0);
  return <Session key={attempt} retry={()=>setAttempt(n=>n+1)}/>;
}

function Session({retry}:{retry:()=>void}){
  const host=useRef<HTMLDivElement>(null),engine=useRef<ShoreStudyEngine|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState('');
  const [paused,setPaused]=useState(true),[water,setWater]=useState(true),[detail,setDetail]=useState(false),[light,setLight]=useState(false);
  useEffect(()=>{
    const parent=host.current;if(!parent)return;
    const mount=document.createElement('div');mount.className=styles.mount;parent.appendChild(mount);
    const controller=new AbortController();let instance:ShoreStudyEngine|null=null;
    const fail=(message:string)=>{if(controller.signal.aborted)return;setError(message);setReady(false);engine.current=null;instance?.destroy();};
    void import('@/src/engine/pond3d/ShoreStudyEngine').then(async({ShoreStudyEngine})=>{
      if(controller.signal.aborted)return;
      const created=await ShoreStudyEngine.create(mount,{signal:controller.signal,onError:fail});
      if(controller.signal.aborted){created.destroy();return;}
      instance=created;engine.current=created;setReady(true);
    }).catch(e=>{if(!controller.signal.aborted)fail(e instanceof Error?e.message:'样片加载失败');});
    return()=>{controller.abort();instance?.destroy();engine.current=null;mount.remove();};
  },[]);
  return <main className={styles.page}>
    <header className={styles.header}><Link href="/koi-pond/lab" prefetch={false}>← 整池对照</Link><span>水境 · 局部研究 01</span></header>
    <div className={styles.layout}>
      <section className={styles.visual} aria-label="岸水叶局部样片">
        <div ref={host} className={styles.canvas}/>
        {!ready&&<div className={styles.overlay} role="status"><p>{error||'正在载入石材与环境光…'}</p>{error&&<button onClick={retry}>重新载入</button>}</div>}
        <div className={styles.caption}><span>石岸 / 浅水 / 浮叶</span><span>{ready?(paused?'静止观察':'水流运行中'):'加载中'}</span></div>
      </section>
      <aside className={styles.panel}>
        <p className={styles.eyebrow}>先让一小片水成立</p>
        <h1>岸与水之间</h1>
        <p className={styles.intro}>看石头怎样进入水里，<br/>看一片叶子怎样停在水上。</p>
        <div className={styles.controls}>
          <button disabled={!ready} className={styles.primary} onClick={()=>{engine.current?.setPaused(!paused);setPaused(!paused);}}>{paused?'开始水流':'暂停观察'}</button>
          <button disabled={!ready||paused} onClick={()=>engine.current?.disturb()}>叶边落一滴水</button>
          <label><span>显示水面</span><input type="checkbox" checked={water} disabled={!ready} onChange={e=>{setWater(e.target.checked);engine.current?.setWater(e.target.checked);}}/></label>
          <label><span>池底颗粒与光纹</span><input type="checkbox" checked={detail} disabled={!ready} onChange={e=>{setDetail(e.target.checked);engine.current?.setDetail(e.target.checked);}}/></label>
          <label><span>光从右侧照入</span><input type="checkbox" checked={light} disabled={!ready} onChange={e=>{setLight(e.target.checked);engine.current?.setLight(e.target.checked);}}/></label>
        </div>
        <p className={styles.note}>默认暂停，并关闭池底装饰细节。先看静止画面能否读出水深、湿润边缘与叶片厚度。</p>
        <ol className={styles.checklist}><li>后侧大石：露出水面</li><li>中间石块：半浸在水里</li><li>右前小石：完全位于水下</li></ol>
        <p className={styles.note}>切换水面和光照，可对照遮挡、折射与受光变化。本页是局部样片，尚未替换整池。</p>
      </aside>
    </div>
  </main>;
}
