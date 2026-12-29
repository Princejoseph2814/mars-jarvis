/* EJ Nexus Tools — on-device utilities. Nothing here sends your text, passwords or files to a server. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const el=(tag,props={},kids=[])=>{const n=document.createElement(tag);Object.entries(props).forEach(([k,v])=>{if(k==="text")n.textContent=v;else if(k==="className")n.className=v;else n.setAttribute(k,v)});kids.forEach(k=>n.appendChild(k));return n};
 const opt=(value,label)=>el("option",{value,text:label});

 /* ---------- Shell: a nav entry and a section ---------- */
 function build(){
  if($("ejtools"))return;
  const anchor=$("cyber");
  const section=el("section",{id:"ejtools"});
  const head=el("h2",{text:"Tools"});
  const intro=el("div",{className:"mut",text:"On-device utilities. Your text, passwords and files stay on this device."});
  section.append(head,intro,
   card("Unit converter",convCard()),
   card("Search my notes and records",searchCard()),
   card("Photoshop coach",psCard()),
   card("Colour palette helper",paletteCard()),
   card("Phishing checker",phishCard()),
   card("Password check",passCard()));
  if(anchor)anchor.insertAdjacentElement("afterend",section);else document.querySelector("main,body")?.appendChild(section);
  const nav=document.querySelector('button[data-s="cyber"]');
  if(nav){const btn=el("button",{type:"button","data-s":"ejtools"});btn.innerHTML='<span class="ic">⚒</span>Tools';btn.addEventListener("click",()=>{if(typeof window.go==="function")window.go("ejtools")});nav.querySelector('button[data-s="research"]')?.insertAdjacentElement("afterend",btn)}
 }
 function card(title,body){const c=el("div",{className:"card glass",style:"margin-bottom:12px"});c.append(el("h3",{text:title}),body);return c}
 function row(...kids){return el("div",{className:"row",style:"flex-wrap:wrap;gap:8px;margin-top:8px"},kids)}
 function out(){return el("pre",{className:"mut",style:"white-space:pre-wrap;margin-top:8px;font-size:13px"})}

 /* ---------- 1. Unit converter ---------- */
 const UNITS={
  length:{m:1,km:1000,cm:0.01,mm:0.001,mi:1609.344,yd:0.9144,ft:0.3048,in:0.0254},
  mass:{kg:1,g:0.001,mg:0.000001,lb:0.45359237,oz:0.028349523125,t:1000},
  volume:{l:1,ml:0.001,m3:1000,gal:3.785411784,qt:0.946352946,cup:0.2365882365,floz:0.0295735295625}
 };
 function convCard(){
  const kind=el("select",{id:"ejtKind"},[opt("length","Length"),opt("mass","Mass / weight"),opt("volume","Volume"),opt("temp","Temperature")]);
  const val=el("input",{id:"ejtVal",type:"number",value:"1",step:"any",style:"max-width:140px"});
  const from=el("select",{id:"ejtFrom"}),to=el("select",{id:"ejtTo"});
  const res=out();
  const fill=()=>{const k=kind.value;const list=k==="temp"?["C","F","K"]:Object.keys(UNITS[k]);from.replaceChildren(...list.map(u=>opt(u,u)));to.replaceChildren(...list.map(u=>opt(u,u)));if(list.length>1)to.selectedIndex=1;run()};
  const run=()=>{const v=Number(val.value);if(!Number.isFinite(v)){res.textContent="Enter a number.";return}
   const k=kind.value;let r;
   if(k==="temp"){const c=from.value==="C"?v:from.value==="F"?(v-32)*5/9:v-273.15;r=to.value==="C"?c:to.value==="F"?c*9/5+32:c+273.15}
   else{const base=v*UNITS[k][from.value];r=base/UNITS[k][to.value]}
   res.textContent=v+" "+from.value+" = "+(Math.abs(r)>=1e6||(Math.abs(r)<1e-4&&r!==0)?r.toExponential(4):Number(r.toFixed(6)))+" "+to.value};
  kind.onchange=fill;[val,from,to].forEach(n=>n.oninput=n.onchange=run);
  fill();
  return el("div",{},[row(val,from,el("span",{className:"mut",text:"to"}),to,kind),res]);
 }

 /* ---------- 2. Search notes and records ---------- */
 function searchCard(){
  const q=el("input",{id:"ejtSearch",placeholder:"Search notes, tasks, research and chats…",style:"flex:1;min-width:160px"});
  const btn=el("button",{className:"btn",type:"button",text:"Search"});
  const res=el("div",{className:"mut",style:"margin-top:8px"});
  const run=()=>{
   const term=q.value.trim().toLowerCase();res.replaceChildren();
   if(!term){res.textContent="Type something to search.";return}
   const d=window.EJNexusBridge?.data||{};
   const hits=[];
   ["notes","tasks","research","reminders","facts","routines","money","habits"].forEach(k=>(d[k]||[]).forEach(item=>{
     const text=JSON.stringify(item).toLowerCase();if(text.includes(term))hits.push({k,item})}));
   (d.conversations||[]).forEach(c=>{const t=JSON.stringify(c).toLowerCase();if(t.includes(term))hits.push({k:"chat",item:c})});
   if(!hits.length){res.textContent="No matches on this device.";return}
   res.textContent=hits.length+" match"+(hits.length===1?"":"es")+" (showing up to 25):";
   hits.slice(0,25).forEach(h=>{const label=String(h.item.title||h.item.text||h.item.name||h.item.task||h.item.note||h.item.content||h.item.q||"(untitled)").slice(0,140);res.appendChild(el("div",{className:"mut",style:"margin-top:4px",text:"["+h.k+"] "+label}))});
  };
  btn.onclick=run;q.onkeydown=e=>{if(e.key==="Enter")run()};
  return el("div",{},[row(q,btn),res]);
 }

 /* ---------- 3. Photoshop coach ---------- */
 const PS={
  "Remove a background":["Open the photo (File → Open).","Press W (Quick Selection Tool) or choose Select → Subject.","Click and drag over the subject until the marching ants cover it; hold Alt to remove parts.","Click the layer's Add Layer Mask button at the bottom of the Layers panel.","Check the mask edges by zooming in (Ctrl + / Ctrl −) and paint with black (hide) or white (show) using B."],
  "Make a selection and copy it": ["Press M (Rectangle Marquee) or L (Lasso) and drag around the area.","Press Ctrl+J to copy the selection to a new layer.","Press Ctrl+D to deselect when finished."],
  "Resize an image": ["Choose Image → Image Size.","Turn on Resample and keep Constrain Proportions ticked.","Type the new width or height, then click OK.","Save a copy with File → Export → Export As so the original is kept."],
  "Adjust brightness and contrast": ["Click the Adjustment Layer icon (half-filled circle) at the bottom of Layers.","Choose Brightness/Contrast or Levels.","Move the sliders; the change is non-destructive and can be turned off with the eye icon."],
  "Add text": ["Press T (Horizontal Type Tool) and click on the canvas.","Type your text.","Press Ctrl+Enter to commit, or Esc to cancel.","Adjust size and font in the Character panel (Window → Character)."],
  "Undo mistakes": ["Press Ctrl+Z to undo one step.","Press Ctrl+Alt+Z to keep stepping back.","Open Window → History to jump to any earlier state."]
 };
 const PS_SHORTCUTS=[["Ctrl+J","Duplicate layer (copy selection to new layer)"],["Ctrl+T","Free transform"],["Ctrl+Z / Ctrl+Alt+Z","Undo / step back further"],["Ctrl+D","Deselect"],["Ctrl+Shift+I","Invert selection"],["Ctrl+Alt+G","Create clipping mask"],["Ctrl+E","Merge layer down"],["Ctrl+Shift+N","New layer"],["B / E / M / V / T / W","Brush / Eraser / Marquee / Move / Text / Quick Selection"],["Ctrl + / Ctrl −","Zoom in / out"],["Space + drag","Move the canvas (pan)"]];
 function psCard(){
  const pick=el("select",{id:"ejtPs"},Object.keys(PS).map(k=>opt(k,k)));
  const steps=out();
  const cheat=out();
  cheat.textContent="Shortcuts (Windows; on Mac use Cmd instead of Ctrl)\n"+PS_SHORTCUTS.map(([k,v])=>k.padEnd(22)+v).join("\n");
  const show=()=>{steps.textContent=PS[pick.value].map((s,i)=>(i+1)+". "+s).join("\n")};
  pick.onchange=show;show();
  return el("div",{},[row(pick),steps,el("div",{className:"mut",style:"margin-top:10px",text:"Cheat sheet"}),cheat]);
 }

 /* ---------- 4. Colour palette helper ---------- */
 function hexToHsl(hex){let r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,s=0;const l=(mx+mn)/2;if(mx!==mn){const d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?((b-r)/d+2):((r-g)/d+4);h*=60}return [h,s*100,l*100]}
 function hslToHex(h,s,l){h=((h%360)+360)%360;s=Math.max(0,Math.min(100,s))/100;l=Math.max(0,Math.min(100,l))/100;const a=s*Math.min(l,1-l);const f=n=>{const k=(n+h/30)%12;const c=l-a*Math.max(-1,Math.min(k-3,9-k,1));return Math.round(255*c).toString(16).padStart(2,"0")};return "#"+f(0)+f(8)+f(4)}
 function paletteCard(){
  const base=el("input",{id:"ejtBase",type:"color",value:"#3b82f6",style:"width:60px;height:36px"});
  const mode=el("select",{id:"ejtMode"},[opt("analogous","Analogous"),opt("complementary","Complementary"),opt("triadic","Triadic"),opt("mono","Monochrome")]);
  const sw=el("div",{style:"display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"});
  const css=out();
  const run=()=>{const [h,s,l]=hexToHsl(base.value);let cols;
   if(mode.value==="analogous")cols=[h-30,h,h+30].map(x=>hslToHex(x,s,l));
   else if(mode.value==="complementary")cols=[hslToHex(h,s,l),hslToHex(h+180,s,l),hslToHex(h,s,Math.max(10,l-30)),hslToHex(h+180,s,Math.min(90,l+25))];
   else if(mode.value==="triadic")cols=[h,h+120,h+240].map(x=>hslToHex(x,s,l));
   else cols=[10,30,55,75,92].map(x=>hslToHex(h,s,x));
   cols=[...new Set(cols)];
   sw.replaceChildren(...cols.map(c=>el("div",{title:c,style:"width:56px;height:56px;border-radius:10px;background:"+c+";border:1px solid rgba(255,255,255,.2)"})));
   css.textContent=":root {\n"+cols.map((c,i)=>"  --ej-colour-"+(i+1)+": "+c+";").join("\n")+"\n}";};
  base.oninput=mode.onchange=run;run();
  return el("div",{},[row(base,mode),sw,el("div",{className:"mut",style:"margin-top:10px",text:"CSS variables (copy into your stylesheet)"}),css]);
 }

 /* ---------- 5. Phishing checker (reads text only; never opens links) ---------- */
 const SHORTENERS=/^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|cutt\.ly|rb\.gy)$/i;
 function analysePhish(text){
  const t=String(text||""),flags=[];
  const urls=[...t.matchAll(/https?:\/\/[^\s<>"')]+/gi)].map(m=>m[0]);
  if(/\b(urgent|immediately|within 24 hours|account (will be )?(suspended|locked|closed)|verify your (account|identity)|unusual sign-?in)\b/i.test(t))flags.push("Pressure or urgency language about your account.");
  if(/\b(password|pin|otp|one[- ]time code|bank details|card number|social security|bvn|nin)\b/i.test(t))flags.push("Asks for a password, code, or financial/ID details.");
  if(/\b(gift card|crypto|bitcoin|wire transfer|prize|you('| ha)ve won|inheritance)\b/i.test(t))flags.push("Money, prize, or payment request.");
  urls.forEach(u=>{let h="";try{h=new URL(u).hostname}catch(_){flags.push("Malformed link: "+u.slice(0,60));return}
   if(/^\d{1,3}(\.\d{1,3}){3}$/.test(h))flags.push("Link uses a raw IP address: "+h);
   if(h.startsWith("xn--")||h.includes(".xn--"))flags.push("Link uses punycode (can imitate other letters): "+h);
   if(SHORTENERS.test(h))flags.push("Shortened link hides its real destination: "+h);
   if(h.split(".").length>4)flags.push("Unusually many subdomains: "+h);
   if(/(login|verify|secure|account|update|signin)/i.test(h)&&!/\.(com|org|net|gov|edu)$/i.test(h))flags.push("Login-style words on an unusual domain: "+h);
  });
  return {urls,flags};
 }
 function phishCard(){
  const box=el("textarea",{id:"ejtPhish",rows:"5",placeholder:"Paste the message or the link here. Links are checked as text and are NOT opened.",style:"width:100%"});
  const res=out();
  const btn=el("button",{className:"btn",type:"button",text:"Check message"});
  btn.onclick=()=>{const {urls,flags}=analysePhish(box.value);
   if(!box.value.trim()){res.textContent="Paste something to check.";return}
   res.textContent=(flags.length?"Warning signs found ("+flags.length+"):\n• "+flags.join("\n• "):"No common warning signs found. This is a heuristic, not a guarantee. Check the sender through the official app or website instead.")+"\n\nLinks found: "+(urls.length||0)};
  return el("div",{},[box,row(btn),res]);
 }

 /* ---------- 6. Password check (runs locally; nothing stored or sent) ---------- */
 function strength(p){
  if(!p)return {score:0,label:"Enter a password"};
  let pool=0;if(/[a-z]/.test(p))pool+=26;if(/[A-Z]/.test(p))pool+=26;if(/\d/.test(p))pool+=10;if(/[^A-Za-z0-9]/.test(p))pool+=32;
  const bits=Math.round(p.length*Math.log2(Math.max(pool,1)));
  const common=/^(password|123456|qwerty|letmein|iloveyou|admin|welcome|abc123|111111)/i.test(p)||/(.)\1{3,}/.test(p);
  let label=bits<40?"Weak":bits<60?"Fair":bits<80?"Good":"Strong";
  if(common)label="Weak (common pattern)";
  return {score:bits,label};
 }
 function passCard(){
  const pw=el("input",{id:"ejtPw",type:"password",placeholder:"Type a password to check",autocomplete:"off",style:"flex:1;min-width:160px"});
  const res=out();
  const tips=el("div",{className:"mut",style:"margin-top:8px",text:"Use a unique password per account, a password manager, and two-factor authentication on email, bank and cloud accounts."});
  pw.oninput=()=>{const s=strength(pw.value);res.textContent=pw.value?"Strength: "+s.label+(s.score?" (about "+s.score+" bits)":""):""};
  return el("div",{},[row(pw),res,tips]);
 }

/* Tutorial motion: soft fade-in, card rise, staggered items and a gentle icon glow. */
 (function(){
  const st=document.createElement("style");st.id="ej-tour-motion";
  st.textContent=`
  @keyframes ejtFade{from{opacity:0}to{opacity:1}}
  @keyframes ejtRise{from{opacity:0;transform:translateY(24px) scale(.96)}to{opacity:1;transform:none}}
  @keyframes ejtItem{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
  @keyframes ejtGlow{0%,100%{text-shadow:0 0 0 rgba(0,230,255,0)}50%{text-shadow:0 0 14px rgba(0,230,255,.75)}}
  @keyframes ejtFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
  body.ej-sec-open #home,body.ej-sec-open #homeChatPanel,body.ej-sec-open .dash{display:none!important}
  main>section.on:not(#home){z-index:60!important}
  #ejSectionTour{animation:ejtFade .35s ease-out both}
  #ejSectionTour .ejst-card{animation:ejtRise .5s cubic-bezier(.16,1,.3,1) both}
  #ejSectionTour .ejst-item{opacity:0;animation:ejtItem .45s cubic-bezier(.22,1,.36,1) both}
  #ejSectionTour .ejst-item:nth-child(1){animation-delay:.12s}
  #ejSectionTour .ejst-item:nth-child(2){animation-delay:.2s}
  #ejSectionTour .ejst-item:nth-child(3){animation-delay:.28s}
  #ejSectionTour .ejst-item:nth-child(4){animation-delay:.36s}
  #ejSectionTour .ejst-item:nth-child(5){animation-delay:.44s}
  #ejSectionTour .ejst-item:nth-child(6){animation-delay:.52s}
  #ejSectionTour .ejst-item:nth-child(n+7){animation-delay:.6s}
  #ejSectionTour .ejst-icon{display:inline-block;animation:ejtFloat 3.2s ease-in-out infinite,ejtGlow 3.2s ease-in-out infinite}
  #ejSectionTour h2{animation:ejtItem .5s .05s both}
  @media (prefers-reduced-motion:reduce){#ejSectionTour,#ejSectionTour *{animation-duration:.01s!important;animation-iteration-count:1!important;animation-delay:0s!important}}
  `;
  document.head.appendChild(st);
 })();
   /* Live "what I heard" preview above the composer. */
  (function(){
   let box=null,timer=0;
   function show(text,final){
    if(!box){box=document.createElement("div");box.id="ejHearing";
     box.style.cssText="position:fixed;left:12px;right:12px;bottom:92px;z-index:80;padding:10px 14px;border-radius:14px;background:rgba(8,20,44,.94);border:1px solid rgba(0,230,255,.35);color:#dff9ff;font-size:14px;line-height:1.4;box-shadow:0 8px 24px rgba(0,0,0,.45);opacity:0;transform:translateY(10px);transition:opacity .25s,transform .25s;pointer-events:none";
     document.body.appendChild(box)}
    box.textContent=(final?"Heard: ":"Hearing: ")+String(text||"").slice(0,300);
    requestAnimationFrame(()=>{box.style.opacity="1";box.style.transform="none"});
    clearTimeout(timer);timer=setTimeout(()=>{box.style.opacity="0";box.style.transform="translateY(10px)"},final?3500:6000);
   }
   window.nxHeard=function(text,isFinal){show(text,!!isFinal)};
  })();
 /* Chat composer follows the visible screen: it rises with the keyboard and drops back when it closes. */
 function followKeyboard(){
  const vv=window.visualViewport;const panel=document.getElementById("homeChatPanel");
  if(!vv||!panel)return;
  const h=Math.round(vv.height),t=Math.round(vv.offsetTop||0);
  if(h>=window.innerHeight-80&&t<=2){["top","height","bottom"].forEach(p=>panel.style.removeProperty(p));return}
  panel.style.setProperty("top",t+"px","important");
  panel.style.setProperty("height",h+"px","important");
  panel.style.setProperty("bottom","auto","important");
 }
 if(window.visualViewport){window.visualViewport.addEventListener("resize",followKeyboard);window.visualViewport.addEventListener("scroll",followKeyboard)}
 function syncSectionOpen(){
  const open=[...document.querySelectorAll("main>section.on")].some(x=>x.id!=="home");
  document.body.classList.toggle("ej-sec-open",open);
 }
 new MutationObserver(syncSectionOpen).observe(document.body,{subtree:true,attributes:true,attributeFilter:["class"]});
 syncSectionOpen();
 window.addEventListener("resize",followKeyboard);
 window.addEventListener("focusout",()=>setTimeout(followKeyboard,150));
 setInterval(followKeyboard,1000);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",build);else build();
})();
