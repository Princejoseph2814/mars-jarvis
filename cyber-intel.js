/* EJ Nexus Cyber Intelligence — passive public-source lookups and scoped security workflow. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const state={scope:null,findings:"",lastKind:""};
 const setStatus=(message,ok=false)=>{
  const badge=$("cyberAuthBadge"),status=$("cyberAuthStatus");
  if(badge){badge.textContent=ok?"SCOPE CONFIRMED":"SCOPE NOT VERIFIED";badge.style.color=ok?"var(--grn)":"var(--amb)"}
  if(status)status.textContent=message;
 };
 const cleanTarget=value=>String(value||"").trim().replace(/^https?:\/\//i,"").replace(/\/.*$/,"").replace(/\.$/,"").toLowerCase();
 const isIPv4Address=value=>{
  const p=String(value).split(".");
  return p.length===4&&p.every(x=>/^(0|[1-9]\d{0,2})$/.test(x)&&Number(x)<=255);
 };
 const ipv4=value=>{
  const p=String(value).split(".");
  if(p.length!==4||p.some(x=>!/^(0|[1-9]\d{0,2})$/.test(x)||Number(x)>255))return false;
  const n=p.map(Number);
  return !(n[0]===0||n[0]===10||n[0]===127||n[0]>=224||
    (n[0]===169&&n[1]===254)||(n[0]===172&&n[1]>=16&&n[1]<=31)||
    (n[0]===192&&n[1]===168)||(n[0]===100&&n[1]>=64&&n[1]<=127)||
    (n[0]===198&&(n[1]===18||n[1]===19))||(n[0]===192&&n[1]===0)||
    (n[0]===198&&n[1]===51&&n[2]===100)||(n[0]===203&&n[1]===0&&n[2]===113));
 };
 const isDomain=value=>value.length<=253&&value.includes(".")&&value.split(".").every(x=>x.length>0&&x.length<=63&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x))&&!/\.(?:local|localhost|test|invalid|example)$/i.test(value);
 const authorised=()=>{
  const t=cleanTarget($("cyberScope")?.value);
  const basis=$("cyberAuthority")?.value;
  const checked=$("cyberAuthorised")?.checked===true;
  const lab=basis==="lab";
  const valid=!!basis&&checked&&t.length>0&&(isDomain(t)||isIPv4Address(t)||(lab&&/^(?:localhost|[a-z0-9.-]+)$/.test(t)));
  if(!valid){state.scope=null;setStatus("Select an authority, enter a valid exact target and confirm permission.");return false}
  state.scope={target:t,basis,reference:String($("cyberPermissionRef")?.value||"").trim(),confirmedAt:Date.now()};
  setStatus("Scope confirmed for this browser session: "+t+". Reconfirm after changing targets or reloading.",true);
  return true;
 };
 const requireScope=()=>{
  const t=cleanTarget($("cyberScope")?.value);
  if(!t){out("cyberResults","Enter a domain or public IP address first.");$("cyberScope")?.focus();return false}
  state.scope={target:t,basis:"public-source-lookup"};
  return true;
 };
 const out=(id,text)=>{const el=$(id);if(el)el.textContent=text};
 const busy=(id,on)=>{const el=$(id);if(el){el.disabled=on;el.setAttribute("aria-busy",String(on))}};
 async function getJson(url){
  const response=await fetch(url,{method:"GET",headers:{Accept:"application/json"},cache:"no-store",credentials:"omit",redirect:"follow"});
  if(response.url&&new URL(response.url).protocol!=="https:")throw new Error("Public lookup redirected to a non-HTTPS endpoint");
  if(!response.ok)throw new Error("Public source returned HTTP "+response.status);
  return response.json();
 }
 function saveFindings(kind,text){
  state.findings=text;state.lastKind=kind;
  if($("cyberCopy"))$("cyberCopy").disabled=!text;
  if($("cyberExplain"))$("cyberExplain").disabled=!text;
 }
 async function domainLookup(){
  if(!requireScope())return;
  const target=state.scope.target;
  if(!isDomain(target)){out("cyberResults","Enter an exact public domain in the authorised scope for domain/DNS lookup.");return}
  busy("cyberDomainLookup",true);out("cyberResults","Querying public RDAP and DNS records…");
  try{
   const [rdap,...dns]=await Promise.all([
    getJson("https://rdap.org/domain/"+encodeURIComponent(target)),
    ...["A","AAAA","MX","NS","TXT","CAA"].map(type=>getJson("https://cloudflare-dns.com/dns-query?name="+encodeURIComponent(target)+"&type="+type).catch(e=>({Status:-1,Answers:[],_error:e.message,_type:type})))
   ]);
   const lines=["PASSIVE DOMAIN RECONNAISSANCE", "Target: "+target,"Source: RDAP and Cloudflare DNS-over-HTTPS",""];
   lines.push("REGISTRATION");
   lines.push("Registrar: "+(rdap.entities?.find(e=>(e.roles||[]).includes("registrar"))?.vcardArray?.[1]?.find(x=>x[0]==="fn")?.[3]||"Not published"));
   lines.push("Registration events: "+(rdap.events||[]).map(e=>(e.eventAction||"event")+": "+(e.eventDate||"unknown")).join("; "));
   lines.push("Nameservers: "+(rdap.nameservers||[]).map(n=>n.ldhName).filter(Boolean).join(", "));
   lines.push("DNS RECORDS");
   for(let i=0;i<dns.length;i++){
    const type=["A","AAAA","MX","NS","TXT","CAA"][i],answers=dns[i].Answers||[];
    lines.push(type+": "+(answers.length?answers.map(a=>a.data).join(" | "):(dns[i]._error||"No public answer")));
   }
   lines.push("","Limit: passive public records only; this does not establish ownership, identify a person, or test services.");
   const result=lines.join("\n");out("cyberResults",result);saveFindings("domain",result);
  }catch(e){out("cyberResults","Lookup failed: "+String(e.message||e)+". No target probing was performed.");saveFindings("domain","")}
  finally{busy("cyberDomainLookup",false)}
 }
 async function ipLookup(){
  if(!requireScope())return;
  const target=state.scope.target;
  if(!ipv4(target)){out("cyberResults","Enter an exact public IPv4 address in the authorised scope. Private and reserved ranges are not sent to public lookup services.");return}
  busy("cyberIpLookup",true);out("cyberResults","Querying public IP registration and approximate network metadata…");
  try{
   const [rdap,geo]=await Promise.all([
    getJson("https://rdap.org/ip/"+encodeURIComponent(target)),
    getJson("https://ipwho.is/"+encodeURIComponent(target))
   ]);
   if(geo.success===false)throw new Error(geo.message||"IP metadata unavailable");
   const lines=["PUBLIC IP INTELLIGENCE", "Target: "+target,"Source: RDAP and ipwho.is","",
    "Network name: "+(rdap.name||"Not published"),
    "Network handle: "+(rdap.handle||"Not published"),
    "Country (registry): "+(rdap.country||"Not published"),
    "Address range: "+(rdap.startAddress||"?")+" – "+(rdap.endAddress||"?"),
    "ASN: "+(geo.connection?.asn||"Not published"),
    "ISP: "+(geo.connection?.isp||"Not published"),
    "Organisation: "+(geo.connection?.org||"Not published"),
    "Approximate region: "+[geo.city,geo.region,geo.country].filter(Boolean).join(", "),
    "Approximate coordinates: "+(Number.isFinite(Number(geo.latitude))&&Number.isFinite(Number(geo.longitude))?Number(geo.latitude).toFixed(5)+", "+Number(geo.longitude).toFixed(5):"Not provided"),
    "Timezone: "+(geo.timezone?.id||"Not published"),
    "","Privacy/accuracy: IP geolocation is approximate and usually describes a network endpoint, VPN, proxy or provider—not a person's exact location or identity."];
   const result=lines.join("\n");out("cyberResults",result);saveFindings("ip",result);
   if(Number.isFinite(Number(geo.latitude))&&Number.isFinite(Number(geo.longitude)))showGeoPoint({lat:geo.latitude,lon:geo.longitude,time:Date.now()},"Approximate public-IP network geolocation (not device GPS)");
  }catch(e){out("cyberResults","Lookup failed: "+String(e.message||e)+". No connection was made to the target IP.");saveFindings("ip","")}
  finally{busy("cyberIpLookup",false)}
 }
 async function cveLookup(){
  if(!requireScope())return;
  const target=state.scope.target;
  if(!isDomain(target)){out("cyberResults","CVE research in this quick action requires a domain target. Use the vulnerability research box for a software or CVE keyword.");return}
  busy("cyberCveLookup",true);out("cyberResults","Searching public vulnerability records for "+target+"…");
  try{
   const data=await getJson("https://services.nvd.nist.gov/rest/json/cves/2.0?keywordSearch="+encodeURIComponent(target)+"&resultsPerPage=8");
   const lines=["PUBLIC CVE RESEARCH", "Keyword: "+target,"Results: "+(data.totalResults||0),"Source: NIST National Vulnerability Database",""];
   for(const item of data.vulnerabilities||[]){
    const c=item.cve||{},desc=(c.descriptions||[]).find(x=>x.lang==="en")?.value||"No English description";
    lines.push((c.id||"Unknown CVE")+" · "+(c.published||"date unknown"));
    lines.push(desc.slice(0,600));
    const score=c.metrics?.cvssMetricV31?.[0]?.cvssData?.baseScore||c.metrics?.cvssMetricV30?.[0]?.cvssData?.baseScore;
    if(score!==undefined)lines.push("CVSS: "+score);
    lines.push("");
   }
   lines.push("A keyword match does not prove the target is vulnerable. Verify product, version, configuration and vendor advisories.");
   const result=lines.join("\n");out("cyberResults",result);saveFindings("cve",result);
  }catch(e){out("cyberResults","CVE lookup failed: "+String(e.message||e));saveFindings("cve","")}
  finally{busy("cyberCveLookup",false)}
 }
 async function threatSearch(){
  const q=String($("cyberThreatQuery")?.value||"").trim().slice(0,100);
  if(q.length<3){out("cyberThreatResults","Enter at least three characters.");return}
  busy("cyberThreatSearch",true);out("cyberThreatResults","Searching NIST NVD…");
  try{
   const data=await getJson("https://services.nvd.nist.gov/rest/json/cves/2.0?keywordSearch="+encodeURIComponent(q)+"&resultsPerPage=10");
   const lines=["NVD SEARCH: "+q,"Total matches: "+(data.totalResults||0),"Source: NIST National Vulnerability Database",""];
   for(const item of data.vulnerabilities||[]){
    const c=item.cve||{},desc=(c.descriptions||[]).find(x=>x.lang==="en")?.value||"";
    const metric=c.metrics?.cvssMetricV31?.[0]?.cvssData||c.metrics?.cvssMetricV30?.[0]?.cvssData;
    lines.push((c.id||"CVE")+" | Published: "+(c.published||"unknown")+" | CVSS: "+(metric?.baseScore??"n/a"));
    lines.push(desc.slice(0,500));lines.push("");
   }
   lines.push("Confirm affected versions and vendor advisories before drawing conclusions.");
   out("cyberThreatResults",lines.join("\n"));
  }catch(e){out("cyberThreatResults","Search failed: "+String(e.message||e))}
  finally{busy("cyberThreatSearch",false)}
 }
 function openThreatPortal(kind){
  const target=cleanTarget($("cyberScope")?.value);
  if(!(isDomain(target)||ipv4(target))){out("cyberAuthStatus","Enter a public domain or public IPv4 address in the target field first.");return}
  let url="";
  if(kind==="virustotal")url="https://www.virustotal.com/gui/search/"+encodeURIComponent(target);
  else if(kind==="urlscan")url="https://urlscan.io/search/#"+encodeURIComponent(target);
  else if(kind==="certs"&&isDomain(target))url="https://crt.sh/?q="+encodeURIComponent("%."+target);
  else{out("cyberAuthStatus","Certificate transparency search requires a domain name.");return}
  window.open(url,"_blank","noopener,noreferrer");
 }
 async function copyFindings(){
  if(!state.findings)return;
  try{await navigator.clipboard.writeText(state.findings);out("cyberAuthStatus","Findings copied to clipboard.")}
  catch(_){out("cyberAuthStatus","Clipboard unavailable. Select and copy the findings manually.")}
 }
 async function prepareAnalysis(){
  if(!state.findings||!requireScope())return;
  const prompt="Act as EJ Nexus Cyber Intelligence analyst. Analyse these passive public-source findings only. Separate verified facts from inference, explain uncertainty, identify relevant defensive risks, recommend safe validation and remediation steps, and do not claim that a system is vulnerable without version/configuration evidence. Do not propose unauthorised access or intrusive testing.\n\nAuthorised scope: "+(state.scope?.target||"not supplied")+"\nAuthority basis: "+(state.scope?.basis||"not supplied")+"\n\n"+state.findings;
  if(typeof window.openChatMode==="function")window.openChatMode({preserve:true});
  if(typeof window.log==="function")window.log("you",prompt);
  if(typeof window.ask==="function"){out("cyberAuthStatus","Sending findings to EJ Nexus AI for evidence-based analysis…");await window.ask(prompt,[])}else{out("cyberAuthStatus","Chat integration is unavailable. Copy the findings and ask EJ Nexus to analyse them.")}
 }
 async function labPrompt(){
  if(!requireScope())return;
  const target=state.scope.target;
  const prompt="Design a beginner-to-advanced defensive cybersecurity lab for this explicitly authorised isolated target: "+target+". Assume it is a local lab/CTF or an environment with written permission. Provide learning objectives, safe setup, scope boundaries, non-destructive validation steps, expected observations, evidence to collect, and remediation. Do not include instructions to attack public systems, evade detection, steal credentials, persist, exfiltrate data or bypass real access controls.";
  if(typeof window.openChatMode==="function")window.openChatMode({preserve:true});
  if(typeof window.log==="function")window.log("you",prompt);
  if(typeof window.ask==="function"){out("cyberAuthStatus","Preparing your scoped security lab exercise…");await window.ask(prompt,[])}else{out("cyberAuthStatus",prompt)}
 }
 async function runDesktopNmap(){
  if(!authorised()){out("cyberToolsOutput","Choose the scope basis and tick the simple confirmation above before active testing. No documents or proof are required.");return;}
  const bridge=window.ejNexusCyberTools;
  const output=$("cyberToolsOutput"),button=$("cyberNmapRun");
  if(!bridge?.runNmapInventory){if(output)output.textContent="Nmap execution is available only in the Windows desktop app.";return}
  if(button){button.disabled=true;button.textContent="Scanning…"}
  if(output)output.textContent="Running a limited TCP service inventory against the one exact authorised target. This is an active scan; only continue if you have permission.";
  try{
   const result=await bridge.runNmapInventory(state.scope.target,$("cyberAuthorised")?.checked===true);
   if(output)output.textContent="NMAP INVENTORY COMPLETE\nReport: "+result.report+"\n\n"+result.output;
  }catch(error){if(output)output.textContent="Nmap scan failed: "+String(error.message||error)}
  finally{if(button){button.disabled=false;button.textContent="Run scoped Nmap inventory"}}
 }
 async function runDesktopFolderScan(toolId){
  const bridge=window.ejNexusCyberTools;
  const output=$("cyberToolsOutput");
  const button=$(toolId==="trivy"?"cyberTrivyRun":"cyberGitleaksRun");
  if(!bridge?.runLocalScan){if(output)output.textContent="Local scanning is available only in the Windows desktop app.";return}
  if(button){button.disabled=true;button.textContent="Scanning…"}
  if(output)output.textContent="Choose a local folder in the Windows file picker. Files are scanned locally; no folder is uploaded by this action.";
  try{
   const result=await bridge.runLocalScan(toolId);
   if(result.canceled){if(output)output.textContent="Folder selection cancelled.";return}
   if(output)output.textContent=toolId.toUpperCase()+" SCAN COMPLETE\nReport: "+result.report+"\n\n"+result.output;
  }catch(error){if(output)output.textContent=toolId.toUpperCase()+" scan failed: "+String(error.message||error)}
  finally{if(button){button.disabled=false;button.textContent=toolId==="trivy"?"Scan a local folder with Trivy":"Check a local repo with Gitleaks"}}
 }
 async function runYaraDesktop(){
  const bridge=window.ejNexusCyberTools,output=$("cyberToolsOutput"),button=$("cyberYaraRun");
  if(!bridge?.runYaraScan){if(output)output.textContent="YARA analysis is available only in the Windows desktop app.";return}
  if(button){button.disabled=true;button.textContent="Analysing…"}
  if(output)output.textContent="Choose a trusted YARA rules file and one evidence file or folder. Samples are scanned as data and are never executed.";
  try{const result=await bridge.runYaraScan();if(output)output.textContent=result.canceled?"Analysis cancelled.":"YARA ANALYSIS\nReport: "+result.report+"\n\n"+result.output}
  catch(error){if(output)output.textContent="YARA analysis failed: "+String(error.message||error)}
  finally{if(button){button.disabled=false;button.textContent="Analyse with YARA rules"}}
 }
 async function runForensicDesktop(){
  const bridge=window.ejNexusCyberTools,output=$("cyberToolsOutput"),button=$("cyberForensicsRun");
  if(!bridge?.runForensicFileAnalysis){if(output)output.textContent="File evidence analysis is available only in the Windows desktop app.";return}
  if(button){button.disabled=true;button.textContent="Analysing…"}
  if(output)output.textContent="Select one file. EJ Nexus calculates its SHA-256 hash locally and extracts metadata if ExifTool is installed. The file is not uploaded or executed.";
  try{const result=await bridge.runForensicFileAnalysis();if(output)output.textContent=result.canceled?"Analysis cancelled.":"FILE EVIDENCE REPORT\nSaved: "+result.report+"\n\n"+result.output}
  catch(error){if(output)output.textContent="File analysis failed: "+String(error.message||error)}
  finally{if(button){button.disabled=false;button.textContent="Analyse file evidence"}}
 }
 async function initDesktopTools(){
  const panel=$("cyberDesktopTools");
  const bridge=window.ejNexusCyberTools;
  if(!panel||!window.ejNexusDesktopApp?.isDesktop||!bridge)return;
  panel.hidden=false;
  const list=$("cyberToolsList"),status=$("cyberToolsStatus");
  const refresh=$("cyberToolsRefresh");
  const setMessage=value=>{if(status)status.textContent=value};
  const render=items=>{
   if(!list)return;
   list.replaceChildren();
   for(const tool of items){
    const card=document.createElement("div");
    card.className="row";
    card.style.cssText="align-items:center;justify-content:space-between;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px;flex-wrap:wrap";
    const info=document.createElement("div");
    info.style.cssText="min-width:180px;flex:1";
    const name=document.createElement("div");
    name.style.cssText="font-weight:700";
    name.textContent=tool.name+" · "+(tool.installed?"Installed":"Not installed");
    const desc=document.createElement("div");
    desc.className="mut";
    desc.textContent=tool.group+" — "+tool.purpose;
    info.append(name,desc);
    const button=document.createElement("button");
    button.type="button";
    button.className="btn"+(tool.installed?"":" on");
    button.textContent=tool.installed?"Installed":"Install";
    button.disabled=!!tool.installed;
    if(!tool.installed)button.addEventListener("click",async()=>{
     button.disabled=true;
     button.textContent="Installing…";
     setMessage("Installing "+tool.name+" through Windows Package Manager. Follow any Windows permission prompt.");
     try{
      const result=await bridge.install(tool.id);
      button.textContent="Installed";
      setMessage(result.name+" installation completed. Refreshing tool status…");
      await refreshTools();
     }catch(error){
      button.disabled=false;
      button.textContent="Retry install";
      setMessage(tool.name+" could not be installed: "+String(error.message||error).slice(0,500));
     }
    });
    card.append(info,button);
    list.append(card);
   }
  };
  async function refreshTools(){
   if(refresh)refresh.disabled=true;
   setMessage("Checking which security tools are installed on this Windows laptop…");
   try{
    const items=await bridge.list();
    render(items);
    const count=items.filter(x=>x.installed).length;
    setMessage(count+" of "+items.length+" tools installed.");
   }catch(error){
    setMessage(String(error.message||error));
   }finally{if(refresh)refresh.disabled=false}
  }
  refresh?.addEventListener("click",refreshTools);
  $("cyberNmapRun")?.addEventListener("click",runDesktopNmap);
  $("cyberTrivyRun")?.addEventListener("click",()=>runDesktopFolderScan("trivy"));
  $("cyberGitleaksRun")?.addEventListener("click",()=>runDesktopFolderScan("gitleaks"));
  $("cyberYaraRun")?.addEventListener("click",runYaraDesktop);
  $("cyberForensicsRun")?.addEventListener("click",runForensicDesktop);
  await refreshTools();
 }

 function localPhoneCheck(){
  const raw=String($("cyberLostPhone")?.value||"").trim();
  const digits=raw.replace(/[\s().-]/g,"");
  const result=$("cyberPhoneResult");
  if(!/^\+[1-9]\d{7,14}$/.test(digits)){
   if(result)result.textContent="Enter an international number in E.164 format, e.g. +2348012345678. This check is local and does not identify a subscriber or locate a phone.";
   return;
  }
  const plans=[
   ["234","Nigeria",10],["1","United States / Canada",10],["44","United Kingdom",10],
   ["91","India",10],["27","South Africa",9],["254","Kenya",9],["233","Ghana",9],
   ["61","Australia",9],["49","Germany",7],["33","France",9],["971","United Arab Emirates",9]
  ];
  const plan=plans.sort((a,b)=>b[0].length-a[0].length).find(p=>digits.slice(1).startsWith(p[0]));
  const national=plan?digits.slice(1+plan[0].length):"";
  let numberType="Unknown — national numbering plan not recognised";
  if(plan&&national.length===plan[2]){
   if(plan[0]==="234")numberType=/^[789]/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else if(plan[0]==="44")numberType=/^7/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else if(plan[0]==="91")numberType=/^[6-9]/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else if(plan[0]==="27")numberType=/^[6-8]/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else if(plan[0]==="254")numberType=/^[17]/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else if(plan[0]==="233")numberType=/^[235]/.test(national)?"Likely mobile":"Unknown / non-mobile range";
   else numberType="Valid-length number; type not reliably determined";
  }
  if(result)result.textContent=[
   "Format: Valid international E.164",
   "Normalised number: "+digits,
   "Country: "+(plan?plan[1]:"Calling code recognised; country not in local reference list"),
   "National number length: "+(national?national.length:"Not determined"),
   "Number type: "+numberType,
   "Current carrier: Not available from a reliable free public lookup (number portability makes prefix guesses unreliable).",
   "Location: Not available. A phone number cannot reveal live GPS or a subscriber's address."
  ].join("\n");
 }
 function workbenchOutput(message){const el=$("cyberWorkbenchOutput");if(el)el.textContent=message;}
 async function runLocalHash(){
  const value=String($("cyberHashInput")?.value||"");
  if(!value){workbenchOutput("Enter text to calculate its SHA-256 hash.");return}
  if(!crypto?.subtle){workbenchOutput("SHA-256 requires a secure browser context (HTTPS).");return}
  try{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");workbenchOutput("SHA-256 (calculated locally):\n"+hash+"\n\nInput length: "+new TextEncoder().encode(value).length+" bytes.")}
  catch(e){workbenchOutput("Hash calculation failed: "+String(e.message||e))}
 }
 function decodeBase64Url(value){
  let s=String(value).replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";
  const binary=atob(s),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return new TextDecoder().decode(bytes);
 }
 function runJwtDecode(){
  const token=String($("cyberJwtInput")?.value||"").trim(),parts=token.split(".");
  if(parts.length!==3){workbenchOutput("This does not look like a three-part JWT.");return}
  try{
   const header=JSON.parse(decodeBase64Url(parts[0])),claims=JSON.parse(decodeBase64Url(parts[1]));
   const lines=["JWT HEADER (decoded, not verified)",JSON.stringify(header,null,2),"","CLAIMS (decoded, not verified)",JSON.stringify(claims,null,2)];
   if(claims.exp){const date=new Date(Number(claims.exp)*1000);lines.push("","Expiry: "+date.toLocaleString()+(date.getTime()<Date.now()?" (expired)":" (not expired by local clock)"))}
   lines.push("","Security: Signature was NOT verified. Do not trust claims until verified by the issuing service. Keep tokens private.");
   workbenchOutput(lines.join("\n"));
  }catch(e){workbenchOutput("Could not decode JWT JSON: "+String(e.message||e))}
 }
 function runUrlInspect(){
  const raw=String($("cyberUrlInput")?.value||"").trim();
  try{
   const u=new URL(raw);
   if(!["https:","http:"].includes(u.protocol))throw new Error("Only http:// and https:// URLs are accepted.");
   const host=u.hostname.toLowerCase(),isIp=/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
   const lines=["URL STRUCTURE (no network request made)","Protocol: "+u.protocol,"Host: "+host,"Port: "+(u.port||"default"),"Path: "+u.pathname,"Query keys: "+Array.from(u.searchParams.keys()).join(", "),"Fragment present: "+(!!u.hash),"Credentials embedded: "+(!!(u.username||u.password)),"HTTPS: "+(u.protocol==="https:"?"Yes":"No — avoid entering credentials or sensitive data"),"Host type: "+(isIp?"IP address":"Domain name"),"Internationalised hostname: "+(/[^\x00-\x7F]/.test(raw)?"Check carefully for lookalike characters":"Not detected")];
   if(u.username||u.password)lines.push("WARNING: URL contains embedded credentials.");
   workbenchOutput(lines.join("\n"));
  }catch(e){workbenchOutput("URL could not be parsed: "+String(e.message||e))}
 }
 function runPasswordCheck(){
  const value=String($("cyberPasswordInput")?.value||"");
  if(!value){workbenchOutput("Enter a password to estimate its strength. It stays in this browser and is not uploaded.");return}
  let score=0;
  if(value.length>=12)score++;if(value.length>=16)score++;if(/[a-z]/.test(value)&&/[A-Z]/.test(value))score++;if(/\d/.test(value))score++;if(/[^A-Za-z0-9]/.test(value))score++;
  const common=/^(password|password123|123456|123456789|qwerty|letmein|admin|iloveyou)$/i.test(value);
  const repeated=/(.)\1{3,}/.test(value),sequence=/0123|1234|2345|3456|4567|5678|6789|abcd|qwer/i.test(value);
  if(common||repeated||sequence)score=Math.min(score,1);
  const rating=score<=1?"Weak":score<=3?"Fair":score===4?"Good":"Strong";
  workbenchOutput("Estimated strength: "+rating+" ("+score+"/5)\nLength: "+value.length+" characters\n"+(common?"Warning: common password pattern detected.\n":"")+(repeated?"Warning: repeated-character pattern detected.\n":"")+(sequence?"Warning: predictable sequence detected.\n":"")+"Use a unique passphrase, ideally 16+ characters, and a password manager. This is a local heuristic, not a breach-database check.");
 }
 function imeiCheck(){
  const raw=String($("cyberLostImei")?.value||"").replace(/\D/g,"");
  const result=$("cyberImeiResult");
  if(!/^\d{15}$/.test(raw)){
   if(result)result.textContent="Enter exactly 15 digits. Most standard phone IMEIs use 15 digits.";
   return;
  }
  let sum=0;
  for(let i=0;i<raw.length;i++){
   let n=Number(raw[i]);
   if(i%2===1){n*=2;if(n>9)n-=9}
   sum+=n;
  }
  const valid=sum%10===0;
  if(result)result.textContent=valid?"IMEI checksum is valid. This does not confirm the device model, blacklist status, ownership or location.":"IMEI checksum is invalid. Recheck the digits against the device box, purchase record or *#06# on a device you own.";
 }
 let lostDeviceReport="";
 function prepareLostDeviceReport(){
  const phone=String($("cyberLostPhone")?.value||"").trim();
  const imei=String($("cyberLostImei")?.value||"").replace(/\\D/g,"");
  const model=String($("cyberLostModel")?.value||"").trim();
  const lastSeen=String($("cyberLostLastSeen")?.value||"").trim();
  const place=String($("cyberLostPlace")?.value||"").trim();
  const lines=["EJ NEXUS — LOST / STOLEN DEVICE REPORT","Prepared locally: "+new Date().toLocaleString(),"","Device model: "+(model||"Not supplied"),"Phone number: "+(phone||"Not supplied"),"IMEI: "+(imei||"Not supplied"),"Last known time: "+(lastSeen||"Not supplied"),"Last known place: "+(place||"Not supplied"),"","Recovery actions:","1. Open Google Find Hub using the Google Account linked to the device: https://android.com/find","2. Mark the device as lost / secure it if the service offers that option.","3. Contact the mobile operator to suspend the SIM and ask about IMEI blocking.","4. Report the theft to local police and provide proof of ownership and the IMEI.","5. Do not confront a suspected thief or attempt an unauthorised recovery.","","Location limitation: this report contains only details entered by the owner. Phone number and IMEI do not reveal live GPS or historical locations."];
  lostDeviceReport=lines.join("\\n");
  const output=$("cyberLostReportOutput"),copy=$("cyberLostCopy");
  if(output)output.textContent=lostDeviceReport;
  if(copy)copy.disabled=false;
 }
 async function copyLostDeviceReport(){
  if(!lostDeviceReport)return;
  try{await navigator.clipboard.writeText(lostDeviceReport);out("cyberLostReportOutput",lostDeviceReport+"\\n\\nCopied to clipboard.");}
  catch(_){out("cyberLostReportOutput",lostDeviceReport+"\\n\\nClipboard unavailable; select and copy the report manually.");}
 }
 const GEO_HISTORY_KEY="ej_cyber_geo_history_v1";
 let geoWatchId=null,mapLibre=null,mapLibrePromise=null,cyberMapPoint=null,cyberMapMarker=null,cyberMapMode="street3d";
 const mapContainer=()=>$("cyberGeoMap");
 function readGeoHistory(){try{const v=JSON.parse(localStorage.getItem(GEO_HISTORY_KEY)||"[]");return Array.isArray(v)?v:[]}catch(_){return[]}}
 function renderGeoHistory(){const el=$("cyberGeoHistory");if(!el)return;const items=readGeoHistory().slice(-20).reverse();el.textContent=items.length?"Recent saved points (stored only on this device):\n"+items.map(p=>new Date(p.time).toLocaleString()+" — "+Number(p.lat).toFixed(5)+", "+Number(p.lon).toFixed(5)+" (±"+Math.round(p.accuracy||0)+" m)").join("\n"):"No locally saved location history."}
 function loadMapLibre(){
  if(window.maplibregl)return Promise.resolve(window.maplibregl);
  if(mapLibrePromise)return mapLibrePromise;
  mapLibrePromise=new Promise((resolve,reject)=>{
   if(!document.querySelector('link[data-ej-maplibre="1"]')){const css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";css.dataset.ejMaplibre="1";document.head.appendChild(css)}
   const script=document.createElement("script");script.src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";script.async=true;
   script.onload=()=>window.maplibregl?resolve(window.maplibregl):reject(new Error("3D map library did not initialise."));
   script.onerror=()=>reject(new Error("3D map library could not load. Check your connection and retry."));
   document.head.appendChild(script);
  }).catch(error=>{mapLibrePromise=null;throw error});
  return mapLibrePromise;
 }
 let lastResolvedAreaKey="",lastResolvedArea="",lastAreaLookupAt=0;
 async function reverseGeocode(lat,lon){
  const key=Number(lat).toFixed(3)+","+Number(lon).toFixed(3);
  if(key===lastResolvedAreaKey&&lastResolvedArea)return lastResolvedArea;
  if(Date.now()-lastAreaLookupAt<3000&&lastResolvedArea)return lastResolvedArea;
  lastAreaLookupAt=Date.now();
  try{
   const response=await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat="+encodeURIComponent(lat)+"&lon="+encodeURIComponent(lon),{headers:{Accept:"application/json"},cache:"no-store"});
   if(!response.ok)throw new Error("Address lookup unavailable");
   const data=await response.json(),a=data.address||{};
   const parts=[a.house_number&&a.road?[a.house_number,a.road].join(" "):a.road,a.neighbourhood||a.suburb||a.quarter,a.city||a.town||a.village||a.municipality,a.state||a.region,a.country].filter(Boolean);
   lastResolvedArea=parts.length?parts.join(", "):"Area details are not available for this location.";
   lastResolvedAreaKey=key;return lastResolvedArea;
  }catch(_){return lastResolvedArea||"Area and address details are unavailable right now; the map coordinates are still shown."}
 }
 let hybridHiddenBuildingLayers=[],extrusionVisibility=[],hybridBuildingsAreHidden=false,extrusionsAreHidden=false;
 function setHybridBuildingVisibility(hidden){
  const layers=mapLibre?.getStyle()?.layers||[];
  if(hidden){
   if(hybridBuildingsAreHidden)return;
   hybridBuildingsAreHidden=true;
   hybridHiddenBuildingLayers=[];
   for(const layer of layers){
    if(layer.type==="fill"&&/building/i.test(layer["source-layer"]||layer.id)){
     hybridHiddenBuildingLayers.push({id:layer.id,visibility:layer.layout?.visibility||"visible"});
     mapLibre.setLayoutProperty(layer.id,"visibility","none");
    }
   }
  }else{
   if(!hybridBuildingsAreHidden)return;
   for(const saved of hybridHiddenBuildingLayers)if(mapLibre?.getLayer(saved.id))mapLibre.setLayoutProperty(saved.id,"visibility",saved.visibility);
   hybridHiddenBuildingLayers=[];hybridBuildingsAreHidden=false;
  }
 }
 function ensureSatelliteLayer(hybrid){
  if(!mapLibre.getSource("ej-satellite-source"))mapLibre.addSource("ej-satellite-source",{type:"raster",tiles:["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],tileSize:256,attribution:"Tiles © Esri"});
  if(mapLibre.getLayer("ej-satellite-layer"))mapLibre.removeLayer("ej-satellite-layer");
  if(hybrid){
   const layers=mapLibre.getStyle()?.layers||[];
   const firstRoadOrLabel=layers.find(layer=>layer.type==="line"||layer.type==="symbol"||layer.type==="fill-extrusion");
   mapLibre.addLayer({id:"ej-satellite-layer",type:"raster",source:"ej-satellite-source",paint:{"raster-opacity":1}},firstRoadOrLabel?.id);
   setHybridBuildingVisibility(true);
  }else{
   setHybridBuildingVisibility(false);
   mapLibre.addLayer({id:"ej-satellite-layer",type:"raster",source:"ej-satellite-source",paint:{"raster-opacity":1}});
  }
 }
 function set3DBuildingVisibility(visible){
  const layers=mapLibre?.getStyle()?.layers||[];
  if(visible){
   if(!extrusionsAreHidden)return;
   for(const saved of extrusionVisibility)if(mapLibre?.getLayer(saved.id))mapLibre.setLayoutProperty(saved.id,"visibility",saved.visibility);
   extrusionVisibility=[];extrusionsAreHidden=false;
  }else{
   if(extrusionsAreHidden)return;
   extrusionsAreHidden=true;
   extrusionVisibility=[];
   for(const layer of layers)if(layer.type==="fill-extrusion"){extrusionVisibility.push({id:layer.id,visibility:layer.layout?.visibility||"visible"});mapLibre.setLayoutProperty(layer.id,"visibility","none")}
  }
 }
 function ensure3DBuildings(){
  const map=mapLibre;if(!map)return;
  const layers=map.getStyle()?.layers||[];
  const existing3d=layers.find(layer=>layer.type==="fill-extrusion"&&/building/i.test(layer["source-layer"]||layer.id));
  const building=layers.find(layer=>layer.type==="fill"&&layer.source&&layer["source-layer"]&&/building/i.test(layer["source-layer"]||layer.id));
  if(!existing3d&&building&&!map.getLayer("ej-3d-buildings")){
   try{
    const symbolLayer=layers.find(layer=>layer.type==="symbol"&&layer.layout?.["text-field"]);
    map.addLayer({id:"ej-3d-buildings",type:"fill-extrusion",source:building.source,"source-layer":building["source-layer"],minzoom:13,filter:building.filter||["all"],paint:{"fill-extrusion-color":["case",["has","colour"],["get","colour"],"#8ab9e8"],"fill-extrusion-height":["max",7,["to-number",["coalesce",["get","render_height"],["get","height"],["*",["to-number",["get","levels"]],3],9]]],"fill-extrusion-base":["max",0,["to-number",["coalesce",["get","render_min_height"],["get","min_height"],0]]],"fill-extrusion-opacity":0.94}},symbolLayer?.id);
   }catch(error){console.warn("EJ 3D building layer unavailable:",error)}
  }
 }
 function setMapMode(mode){
  if(!["street","street3d","satellite","satellite3d"].includes(mode))mode="street3d";
  cyberMapMode=mode;
  const map=mapLibre;
  const controls=[["cyberMapStreet","street"],["cyberMap3D","street3d"],["cyberMapSatellite","satellite"],["cyberMapSatellite3D","satellite3d"]];
  for(const [id,value] of controls){const button=$(id);if(button){button.setAttribute("aria-pressed",String(mode===value));button.classList.toggle("on",mode===value)}}
  if(!map||!map.isStyleLoaded())return;
  if(mode==="satellite"||mode==="satellite3d")ensureSatelliteLayer(mode==="satellite3d");
  else{if(map.getLayer("ej-satellite-layer"))map.removeLayer("ej-satellite-layer");setHybridBuildingVisibility(false)}
  if(mode==="street"||mode==="satellite"){set3DBuildingVisibility(false);map.easeTo({pitch:0,bearing:0,zoom:Math.max(map.getZoom(),15.5),duration:650})}
  else{set3DBuildingVisibility(true);ensure3DBuildings();map.easeTo({pitch:82,bearing:-15,zoom:Math.max(map.getZoom(),17.8),duration:950})}
 }
 function placeCyberMapMarker(lat,lon){
  if(!mapLibre||!window.maplibregl)return;
  if(cyberMapMarker)cyberMapMarker.remove();
  cyberMapMarker=new window.maplibregl.Marker({color:"#38a8ff"}).setLngLat([lon,lat]).addTo(mapLibre);
 }
 async function renderCyberMap(lat,lon){
  const container=mapContainer();if(!container)return;
  container.style.display="block";const controls=$("cyberMapControls");if(controls)controls.style.display="flex";
  const lib=await loadMapLibre();
  if(!mapLibre){
   mapLibre=new lib.Map({container,style:"https://tiles.openfreemap.org/styles/liberty",center:[lon,lat],zoom:17.8,pitch:82,bearing:-15,maxPitch:85,antialias:true});
   mapLibre.addControl(new lib.NavigationControl({visualizePitch:true}),"top-right");
   mapLibre.addControl(new lib.ScaleControl({unit:"metric"}),"bottom-left");
   mapLibre.on("load",()=>{setMapMode(cyberMapMode);if(cyberMapPoint)placeCyberMapMarker(cyberMapPoint.lat,cyberMapPoint.lon)});
  }else{
   mapLibre.flyTo({center:[lon,lat],zoom:(cyberMapMode==="street3d"||cyberMapMode==="satellite3d")?17.8:16,pitch:(cyberMapMode==="street3d"||cyberMapMode==="satellite3d")?82:0,bearing:(cyberMapMode==="street3d"||cyberMapMode==="satellite3d")?-15:0,duration:850});
  }
  if(mapLibre.isStyleLoaded())setMapMode(cyberMapMode);
  placeCyberMapMarker(lat,lon);
  const open=$("cyberMapOpen");if(open)open.href="https://www.openstreetmap.org/?mlat="+lat+"&mlon="+lon+"#map=17/"+lat+"/"+lon;
  const streetView=$("cyberMapStreetView");if(streetView)streetView.href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint="+encodeURIComponent(lat+","+lon);
  requestAnimationFrame(()=>mapLibre?.resize());
 }
 async function showGeoPoint(point,source){
  const lat=Number(point.lat),lon=Number(point.lon);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
  cyberMapPoint={lat,lon};const map=mapContainer();if(map){map.style.display="block";try{await renderCyberMap(lat,lon)}catch(error){out("cyberGeoStatus","Map unavailable: "+String(error.message||error)+". You can still open the location in the external map.");}}
  const area=await reverseGeocode(lat,lon);
  out("cyberGeoDetails","Area: "+area+"\nLatitude: "+lat.toFixed(6)+"\nLongitude: "+lon.toFixed(6)+(Number.isFinite(Number(point.accuracy))?"\nAccuracy: ±"+Math.round(point.accuracy)+" m":"\nAccuracy: not supplied")+"\nCaptured: "+new Date(point.time||Date.now()).toLocaleString()+"\nSource: "+source);
 }
 async function searchGeoPlace(){
  const input=$("cyberGeoSearch"),query=String(input?.value||"").trim();
  if(!query){out("cyberGeoStatus","Enter a country, state, area, street or address to show it on the map.");input?.focus();return}
  const button=$("cyberGeoSearchButton");if(button)button.disabled=true;
  out("cyberGeoStatus","Searching public map data for “"+query+"”…");
  try{
   const response=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q="+encodeURIComponent(query),{headers:{Accept:"application/json"},cache:"no-store"});
   if(!response.ok)throw new Error("Place search is temporarily unavailable.");
   const rows=await response.json();if(!rows.length)throw new Error("No matching place was found. Try a nearby town, area or street name.");
   const row=rows[0],point={lat:Number(row.lat),lon:Number(row.lon),time:Date.now()};
   cyberMapPoint={lat:point.lat,lon:point.lon};
   await showGeoPoint(point,"Place search (no device GPS used)");
   out("cyberGeoStatus","Showing "+(row.display_name||query)+". No device location permission was needed.");
  }catch(error){out("cyberGeoStatus",String(error.message||error))}
  finally{if(button)button.disabled=false}
 }
 function geoError(error){
  const messages={1:"Location access was declined. No location was collected. You can still explore the map manually.",2:"Your device could not determine its location. Check location services and try again.",3:"Location request timed out. Try again."};
  out("cyberGeoStatus",messages[error?.code]||"Location unavailable: "+(error?.message||"unknown error"));
  const start=$("cyberGeoStart"),stop=$("cyberGeoStop");if(start)start.disabled=false;if(stop)stop.disabled=true;
 }
 async function startGeoTracking(){
  if(!navigator.geolocation){out("cyberGeoStatus","Location is not supported in this browser. You can still search for any place on the map.");return}
  if(geoWatchId!==null)return;
  const start=$("cyberGeoStart"),stop=$("cyberGeoStop");if(start)start.disabled=true;if(stop)stop.disabled=true;
  out("cyberGeoStatus","Checking location access…");
  try{
   if(navigator.permissions?.query){
    const permission=await navigator.permissions.query({name:"geolocation"});
    if(permission.state==="denied"){geoError({code:1});return}
   }
  }catch(_){}
  out("cyberGeoStatus","Requesting one location reading only. EJ Nexus will not keep tracking you.");
  navigator.geolocation.getCurrentPosition(async position=>{
   const p={lat:position.coords.latitude,lon:position.coords.longitude,accuracy:position.coords.accuracy,time:position.timestamp||Date.now()};
   const rows=readGeoHistory();rows.push(p);try{localStorage.setItem(GEO_HISTORY_KEY,JSON.stringify(rows.slice(-100)))}catch(_){}
   await showGeoPoint(p,"One-time device GPS (user enabled)");renderGeoHistory();
   out("cyberGeoStatus","Your current area is shown. No continuous tracking is running; tap Show my area again only when you want an update.");
   if(start)start.disabled=false;if(stop)stop.disabled=true;
  },error=>{geoError(error);if(start)start.disabled=false;},{enableHighAccuracy:true,maximumAge:15000,timeout:25000});
 }
 function stopGeoTracking(){
  if(geoWatchId!==null){navigator.geolocation.clearWatch(geoWatchId);geoWatchId=null;}
  const stop=$("cyberGeoStop"),start=$("cyberGeoStart");if(stop)stop.disabled=true;if(start)start.disabled=false;
  out("cyberGeoStatus","No continuous location tracking is active.");
 }
 function clearGeoHistory(){
  if(!confirm("Delete all location history saved locally on this device?"))return;
  try{localStorage.removeItem(GEO_HISTORY_KEY)}catch(_){}
  renderGeoHistory();out("cyberGeoDetails","No location captured.");
  if(cyberMapMarker){cyberMapMarker.remove();cyberMapMarker=null;}
  if(mapLibre){mapLibre.remove();mapLibre=null;}
  const map=mapContainer();if(map){map.style.display="none";map.replaceChildren();}
 }
 let geoRequestUrl="";
 async function createGeoRequestLink(){
  const status=$("cyberGeoRequestStatus"),copy=$("cyberGeoCopyRequest");
  try{
   geoRequestUrl=new URL("share-location.html",window.location.href).href;
   if(copy)copy.disabled=false;
   if(status)status.textContent="Location request link ready. Send it to the device owner; they must open it and approve GPS sharing.";
   const message="Please share your current GPS location with me using this secure EJ Nexus request. Open the link, tap “Share my current location”, approve the location permission, then send the map link back: "+geoRequestUrl;
   if(navigator.share){
    try{await navigator.share({title:"EJ Nexus location request",text:message,url:geoRequestUrl});}
    catch(error){if(error?.name!=="AbortError"&&status)status.textContent="Link created. Share it manually: "+geoRequestUrl;}
   }else if(navigator.clipboard&&window.isSecureContext){
    await navigator.clipboard.writeText(message);
    if(status)status.textContent="Request message copied. Paste it into WhatsApp, SMS or another app: "+geoRequestUrl;
   }else if(status)status.textContent="Copy and send this link manually: "+geoRequestUrl;
  }catch(error){if(status)status.textContent="Could not create the request link: "+String(error.message||error);}
 }
 async function copyGeoRequestLink(){
  const status=$("cyberGeoRequestStatus");
  if(!geoRequestUrl)return;
  try{await navigator.clipboard.writeText(geoRequestUrl);if(status)status.textContent="Location request link copied: "+geoRequestUrl;}
  catch(_){if(status)status.textContent="Clipboard unavailable. Copy this link manually: "+geoRequestUrl;}
 }
 const ARTEX_URL_KEY="ej_nexus_artex_console_url_v1";
 function artexUrl(value){
  const raw=String(value||"").trim();
  if(!raw)return null;
  let url;
  try{url=new URL(raw)}catch(_){throw new Error("Enter a complete ARTEX address, including https://")}
  const local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  if(url.protocol!=="https:"&&!(local&&url.protocol==="http:"))throw new Error("For security, ARTEX must use HTTPS. HTTP is allowed only for localhost testing.");
  if(url.username||url.password||url.search||url.hash)throw new Error("Enter only the ARTEX server address, without a username, password, query or fragment.");
  if(!url.hostname||url.hostname==="0.0.0.0")throw new Error("Enter a reachable ARTEX server hostname.");
  url.pathname=url.pathname.replace(/\\/+$/,"");
  return url.toString().replace(/\\/$/,"");
 }
 function initArtexConnector(){
  const field=$("cyberArtexUrl"),badge=$("cyberArtexBadge"),status=$("cyberArtexStatus");
  if(!field)return;
  let saved="";
  try{saved=localStorage.getItem(ARTEX_URL_KEY)||""}catch(_){}
  if(saved)field.value=saved;
  const paint=()=>{
   const configured=!!saved;
   if(badge){badge.textContent=configured?"ADDRESS SAVED":"Not connected";badge.style.color=configured?"var(--grn)":"var(--amb)"}
   if(status)status.textContent=configured?"ARTEX address saved on this device. Use Open ARTEX console to sign in to your own server. The ARTEX data remains on that server.":"Not configured. Enter the HTTPS address of your own ARTEX server.";
  };
  $("cyberArtexSave")?.addEventListener("click",()=>{
   try{
    const value=artexUrl(field.value);
    if(!value)throw new Error("Enter your ARTEX server address first.");
    localStorage.setItem(ARTEX_URL_KEY,value);saved=value;field.value=value;paint();
   }catch(error){if(status)status.textContent=String(error.message||error)}
  });
  $("cyberArtexOpen")?.addEventListener("click",()=>{
   try{
    const value=artexUrl(field.value||saved);
    if(!value)throw new Error("Save your ARTEX server address first.");
    if(value!==saved){localStorage.setItem(ARTEX_URL_KEY,value);saved=value;field.value=value;paint()}
    window.open(value+"/","_blank","noopener,noreferrer");
    if(status)status.textContent="Opening your ARTEX console. Sign in there with your ARTEX account. If the browser blocks the new tab, allow pop-ups for EJ Nexus.";
   }catch(error){if(status)status.textContent=String(error.message||error)}
  });
  $("cyberArtexClear")?.addEventListener("click",()=>{
   try{localStorage.removeItem(ARTEX_URL_KEY)}catch(_){}
   saved="";field.value="";paint();
  });
  paint();
 }
 function init(){
  if(!$("cyber"))return;
  initArtexConnector();
  window.addEventListener("ej-location-share-point",async event=>{const p=event.detail||{};const details=mapContainer()?.closest("details");if(details)details.open=true;await showGeoPoint({lat:p.lat,lon:p.lon,accuracy:p.accuracy,time:p.time},"Live location shared by "+String(p.owner||"another EJ Nexus user"));out("cyberGeoStatus","Showing latest approved live location from "+String(p.owner||"another user")+".");});
  initDesktopTools();
  $("cyberGeoSearchButton")?.addEventListener("click",searchGeoPlace);
  $("cyberGeoSearch")?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();searchGeoPlace()}});
  $("cyberGeoStart")?.addEventListener("click",startGeoTracking);
  $("cyberGeoStop")?.addEventListener("click",stopGeoTracking);
  $("cyberGeoClear")?.addEventListener("click",clearGeoHistory);
  $("cyberMapSatellite")?.addEventListener("click",()=>setMapMode("satellite"));
  $("cyberMapStreet")?.addEventListener("click",()=>setMapMode("street"));
  $("cyberMap3D")?.addEventListener("click",()=>setMapMode("street3d"));
  $("cyberMapSatellite3D")?.addEventListener("click",()=>setMapMode("satellite3d"));
  $("cyberGeoRequest")?.addEventListener("click",createGeoRequestLink);
  $("cyberGeoCopyRequest")?.addEventListener("click",copyGeoRequestLink);
  renderGeoHistory();
  $("cyberPhoneCheck")?.addEventListener("click",localPhoneCheck);
  $("cyberHashRun")?.addEventListener("click",runLocalHash);
  $("cyberJwtRun")?.addEventListener("click",runJwtDecode);
  $("cyberUrlRun")?.addEventListener("click",runUrlInspect);
  $("cyberPasswordRun")?.addEventListener("click",runPasswordCheck);
  $("cyberImeiCheck")?.addEventListener("click",imeiCheck);
  $("cyberLostReport")?.addEventListener("click",prepareLostDeviceReport);
  $("cyberLostCopy")?.addEventListener("click",copyLostDeviceReport);
  $("cyberScope")?.addEventListener("input",()=>{state.scope=null;const ack=$("cyberAuthorised");if(ack)ack.checked=false;setStatus("Target changed. Public lookups are ready; confirm the new exact target only if you want to run an active scan.");});
  $("cyberAuthority")?.addEventListener("change",()=>{state.scope=null;const ack=$("cyberAuthorised");if(ack)ack.checked=false;setStatus("Scope basis updated. Confirm the target when you are ready for active testing.");});
  $("cyberAuthorised")?.addEventListener("change",()=>{const target=cleanTarget($("cyberScope")?.value);setStatus($("cyberAuthorised").checked?"Active-scan scope confirmed for "+(target||"the selected target")+".":"Active-scan scope not confirmed. Public lookups remain available.",$("cyberAuthorised").checked);});
  $("cyberDomainLookup")?.addEventListener("click",domainLookup);
  $("cyberIpLookup")?.addEventListener("click",ipLookup);
  $("cyberCveLookup")?.addEventListener("click",cveLookup);
  $("cyberThreatSearch")?.addEventListener("click",threatSearch);
  $("cyberVirusTotal")?.addEventListener("click",()=>openThreatPortal("virustotal"));
  $("cyberUrlscan")?.addEventListener("click",()=>openThreatPortal("urlscan"));
  $("cyberCertSearch")?.addEventListener("click",()=>openThreatPortal("certs"));
  $("cyberCopy")?.addEventListener("click",copyFindings);
  $("cyberExplain")?.addEventListener("click",prepareAnalysis);
  $("cyberLabPrompt")?.addEventListener("click",labPrompt);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();