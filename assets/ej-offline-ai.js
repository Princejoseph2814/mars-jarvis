/* Laptop-only Offline AI controller. Model data stays in this browser's Cache API. */
(function(){
  "use strict";
  const MODEL_ID="Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
  const MODE_KEY="ej_offline_ai_mode",INSTALLED_KEY="ej_offline_ai_installed";
  let worker=null,requestId=0,pending=new Map(),ready=false,loading=false;
  const script=document.currentScript;
  const workerUrl=new URL("./ej-offline-ai.worker.js",script&&script.src?script.src:location.href);
  const $=id=>document.getElementById(id);
  const eligible=()=>typeof window.ejNexusOfflineAIEligible==="function"&&window.ejNexusOfflineAIEligible()&&localStorage.getItem("ej_device_type")==="laptop";
  const isReady=()=>ready||localStorage.getItem(INSTALLED_KEY)==="1";
  function status(message){const el=$("ejOfflineAIStatus");if(el)el.textContent=message}
  function progress(info){
    const el=$("ejOfflineAIProgress"),label=$("ejOfflineAIProgressLabel");
    if(el&&Number.isFinite(info.progress))el.value=Math.max(0,Math.min(1,info.progress));
    if(label)label.textContent=info.text||"Preparing local model…";
    if(info.text)status(info.text);
  }
  function setMode(enabled){
    if(enabled&&!eligible()){status("Offline AI is available only on a device selected as Laptop.");return false}
    if(enabled&&!isReady()){status("Download the local model before enabling Offline AI.");return false}
    localStorage.setItem(MODE_KEY,enabled?"1":"0");
    const button=$("ejOfflineAIToggle");
    if(button){button.textContent=enabled?"Offline AI: ON":"Use Offline AI";button.classList.toggle("on",enabled)}
    status(enabled?"Offline AI is active. Chat replies will run locally on this laptop.":"Online AI mode is active. Offline AI remains installed on this laptop.");
    return true;
  }
  function ensureWorker(){
    if(worker)return worker;
    if(!eligible())throw new Error("Offline AI is laptop-only. Select Laptop in EJ Nexus Settings.");
    if(!("Worker" in window))throw new Error("This browser does not support background workers required by Offline AI.");
    worker=new Worker(workerUrl,{type:"module",name:"ej-nexus-offline-ai"});
    worker.onmessage=event=>{
      const message=event.data||{};
      if(message.type==="progress"){progress(message);return}
      const job=pending.get(message.id);if(!job)return;
      if(message.type==="token"){job.text+=message.text||"";return}
      pending.delete(message.id);
      if(message.type==="done"){job.resolve(message.text||job.text);return}
      if(message.type==="error")job.reject(new Error(message.error||"Local model failed."));
    };
    worker.onerror=event=>{const error=new Error(event.message||"Offline AI worker failed to start.");pending.forEach(job=>job.reject(error));pending.clear();worker?.terminate();worker=null;ready=false};
    return worker;
  }
  function send(type,payload,onProgress){
    const target=ensureWorker(),id=++requestId;
    return new Promise((resolve,reject)=>{
      pending.set(id,{resolve,reject,text:"",onProgress});
      target.postMessage({id,type,...payload});
    });
  }
  async function initialize(){
    if(ready)return true;
    if(loading){while(loading)await new Promise(resolve=>setTimeout(resolve,150));return ready}
    if(!eligible())throw new Error("Offline AI is available only on a selected laptop.");
    if(!navigator.gpu)throw new Error("This browser does not provide WebGPU. Use a current Chrome or Edge browser on a compatible laptop.");
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter)throw new Error("No compatible graphics adapter was found for local AI.");
    if(!navigator.onLine&&localStorage.getItem(INSTALLED_KEY)!=="1")throw new Error("Connect to the internet once to download the Offline AI model.");
    loading=true;status(navigator.onLine?"Downloading or loading the local model…":"Loading the saved local model…");
    try{
      await send("init",{modelId:MODEL_ID});
      ready=true;localStorage.setItem(INSTALLED_KEY,"1");
      const button=$("ejOfflineAIToggle");if(button)button.disabled=false;
      const download=$("ejOfflineAIDownload");if(download)download.textContent="Load model";
      status("Local model ready on this laptop. You can now use it without internet.");
      return true;
    }finally{loading=false}
  }
  async function downloadOrLoad(){
    if(!eligible()){status("This feature is restricted to laptops.");return}
    if(!navigator.gpu){status("WebGPU is unavailable. Please use a compatible laptop browser (Chrome or Edge).");return}
    if(navigator.onLine){
      try{
        const estimate=await navigator.storage?.estimate?.();
        const free=estimate&&estimate.quota?estimate.quota-(estimate.usage||0):null;
        if(free!==null&&free<1024*1024*1024){status("Not enough browser storage is available. Free at least 1 GB, then try again.");return}
        if(navigator.storage?.persist)await navigator.storage.persist().catch(()=>false);
      }catch(_){}
    }
    const button=$("ejOfflineAIDownload");if(button)button.disabled=true;
    const bar=$("ejOfflineAIProgress");if(bar)bar.hidden=false;
    try{await initialize()}
    catch(error){status(error.message||String(error))}
    finally{if(button)button.disabled=false}
  }
  async function generate(messages){
    if(!eligible())throw new Error("Offline AI is available only on a laptop.");
    await initialize();
    const safe=(Array.isArray(messages)?messages:[]).slice(-10).map(item=>({role:item.role==="model"?"assistant":item.role,content:String(item.content||"").slice(0,12000)})).filter(item=>["system","user","assistant"].includes(item.role)&&item.content);
    if(!safe.some(item=>item.role==="user"))throw new Error("There is no user message to answer.");
    status("Offline AI · generating locally…");
    const answer=await send("chat",{messages:safe});
    return String(answer||"").trim();
  }
  function render(){
    const settings=$("settings");if(!settings)return;
    let card=$("ejOfflineAICard");
    if(!card){
      card=document.createElement("div");card.id="ejOfflineAICard";card.className="card glass";card.style.marginBottom="14px";
      card.innerHTML='<h3 style="margin:0 0 6px">Offline AI · Laptop only</h3><div class="mut">Download a small AI model once while online. After setup, text chat can run locally without an internet connection. The model stays in this browser on this laptop.</div><div class="row" style="margin-top:10px"><button class="btn on" id="ejOfflineAIDownload" type="button">Download model</button><button class="btn" id="ejOfflineAIToggle" type="button" disabled>Use Offline AI</button></div><progress id="ejOfflineAIProgress" max="1" value="0" hidden style="width:100%;height:8px;margin:7px 0"></progress><div class="mut" id="ejOfflineAIProgressLabel" aria-live="polite"></div><div class="mut" id="ejOfflineAIStatus" aria-live="polite" style="margin-top:7px">Checking laptop compatibility…</div><div class="mut" style="margin-top:8px">Limitations: text chat only; no live web search, image/audio/file analysis, cloud sync or remote actions while offline. Local answers may be less capable than online AI. Model download requires WebGPU and about 1 GB of free browser storage.</div>';
      const first=settings.querySelector("h2");settings.insertBefore(card,first||settings.firstChild);
      $("ejOfflineAIDownload").addEventListener("click",downloadOrLoad);
      $("ejOfflineAIToggle").addEventListener("click",()=>setMode(localStorage.getItem(MODE_KEY)!=="1"));
    }
    const allowed=eligible();card.hidden=!allowed;
    if(allowed){
      const installed=localStorage.getItem(INSTALLED_KEY)==="1";
      const download=$("ejOfflineAIDownload"),toggle=$("ejOfflineAIToggle");
      if(download)download.textContent=installed?"Load model":"Download model";
      if(toggle){toggle.disabled=!installed;toggle.textContent=localStorage.getItem(MODE_KEY)==="1"?"Offline AI: ON":"Use Offline AI";toggle.classList.toggle("on",localStorage.getItem(MODE_KEY)==="1")}
      if(!navigator.gpu)status("This laptop's browser does not support WebGPU. Use a current compatible Chrome or Edge browser.");
      else status(installed?"Model downloaded on this laptop. Load it to start using Offline AI.":"Ready to download the local model. This is a one-time download.");
    }
  }
  window.ejOfflineAI={eligible,isReady,generate,download:downloadOrLoad,setMode,mode:()=>localStorage.getItem(MODE_KEY)==="1"};
  document.addEventListener("DOMContentLoaded",render,{once:true});
  window.addEventListener("ej-device-type-changed",()=>{render();if(!eligible()){localStorage.setItem(MODE_KEY,"0");ready=false;if(worker){worker.terminate();worker=null}}});
  window.addEventListener("storage",event=>{if(event.key==="ej_device_type"||event.key===MODE_KEY)render()});
  render();
})();
