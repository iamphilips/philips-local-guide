/*! หน้าจอโหลดแบตเตอรี่นีออน 4 ช่องสำหรับแผนที่เชียงแสน (ลีนพิเศษ ไม่ใช้ Canvas/rAF ลูป) */
(()=>{if(window.PhilipsLiquidLoader)return;
/* สไตล์หลักธีมมืด เต็มจอ แนวนอนบนแท็บเล็ต/คอม และแนวตั้งบนมือถือ */
const CSS=`[data-philips-loader]{--c:#ff3b5c;--g:rgba(255,59,92,.46);--bg:rgba(255,59,92,.1);position:fixed;inset:0;width:100vw;height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:#0f0f0f;overflow:hidden;z-index:2147483647;font-family:'philipsfont',system-ui,-apple-system,sans-serif;transition:opacity .45s cubic-bezier(.22,1,.36,1),transform .45s cubic-bezier(.22,1,.36,1);will-change:opacity,transform}
[data-philips-loader][data-step="2"]{--c:#ff8c1a;--g:rgba(255,140,26,.46);--bg:rgba(255,140,26,.1)}
[data-philips-loader][data-step="3"]{--c:#ffe600;--g:rgba(255,230,0,.44);--bg:rgba(255,230,0,.1)}
[data-philips-loader][data-step="4"]{--c:#2dff7a;--g:rgba(45,255,122,.48);--bg:rgba(45,255,122,.11)}
[data-philips-loader].pl-out{opacity:0;transform:scale(1.025);pointer-events:none}
.pl-bat{display:flex;align-items:center;justify-content:center}
.pl-body{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(8px,1.4vw,14px);padding:clamp(9px,1.5vw,14px);border:2.5px solid var(--c);border-radius:clamp(16px,2.2vw,24px);background:rgba(15,15,15,.92);box-shadow:0 0 18px var(--g),inset 0 0 12px var(--bg);transition:border-color .38s ease,box-shadow .38s ease}
.pl-cap{width:clamp(10px,1.2vw,16px);height:clamp(42px,6vw,68px);margin-left:-2.5px;border:2.5px solid var(--c);border-left:none;border-radius:0 10px 10px 0;background:rgba(15,15,15,.92);box-shadow:4px 0 14px var(--g);transition:border-color .38s ease,box-shadow .38s ease}
.pl-cell{position:relative;width:clamp(84px,13vw,138px);height:clamp(94px,14.5vw,152px);border:2px solid var(--c);border-radius:clamp(11px,1.5vw,16px);overflow:hidden;display:flex;align-items:center;justify-content:center;background:transparent;opacity:.24;transition:border-color .38s ease,box-shadow .38s ease,background-color .38s ease,opacity .32s ease}
.pl-cell.on{opacity:1;background:var(--bg);box-shadow:0 0 12px var(--g),inset 0 0 10px var(--bg)}
.pl-icon{width:84%;height:84%;display:block;opacity:0;transform:translate3d(0,118%,0) scale(.82);transition:transform .48s cubic-bezier(.22,1.26,.36,1),opacity .28s ease;will-change:transform,opacity}
.pl-cell.on .pl-icon{opacity:1;transform:translate3d(0,0,0) scale(1)}
[data-philips-loader][data-step="4"].pl-hold .pl-body{animation:plPulse 1.6s ease-in-out infinite}
@keyframes plPulse{0%,100%{box-shadow:0 0 18px var(--g),inset 0 0 12px var(--bg)}50%{box-shadow:0 0 28px var(--g),inset 0 0 18px var(--bg)}}
/* ล็อกข้อความโหลดไว้กึ่งกลางล่างสุดตำแหน่งเดียวกับ #initial-load เดิม */
.pl-msg-wrap{position:fixed;bottom:max(7%,calc(env(safe-area-inset-bottom,0px) + 16px));left:0;right:0;width:100%;padding:0 24px;box-sizing:border-box;text-align:center;pointer-events:none}
.pl-msg{font-size:1rem;font-weight:500;line-height:1.6;letter-spacing:.02em;white-space:normal;overflow-wrap:anywhere;color:var(--c);text-shadow:0 0 12px var(--g);transition:color .38s ease,text-shadow .38s ease}
.pl-msg .load-en{display:block;margin-top:4px;font-size:.875rem;font-weight:400;line-height:1.5;letter-spacing:.045em;color:#b8c0bc;text-shadow:none}
@media(max-width:480px){.pl-msg-wrap{padding:0 16px}}
/* มือถือแนวตั้ง: เรียงแบตเตอรี่แนวตั้งจากล่างขึ้นบนเหมือนชาร์จไฟจริง */
@media(max-width:767px)and (orientation:portrait){.pl-bat{flex-direction:column-reverse;transform:translateY(-3vh)}.pl-body{grid-template-columns:1fr;grid-template-rows:repeat(4,1fr);display:flex;flex-direction:column-reverse;gap:9px;padding:10px;border-radius:20px}.pl-cap{width:54px;height:12px;margin-left:0;margin-bottom:-2.5px;border:2.5px solid var(--c);border-bottom:none;border-radius:9px 9px 0 0;box-shadow:0 -4px 14px var(--g)}.pl-cell{width:min(42vw,146px);height:clamp(68px,11.5dvh,104px);border-radius:12px}.pl-icon{width:76%;height:86%}}
@media(prefers-reduced-motion:reduce){.pl-icon{transform:none;transition:opacity .25s ease}[data-philips-loader][data-step="4"].pl-hold .pl-body{animation:none}}`;

/* ไอคอน SVG สไตล์ Low-Poly เบาพิเศษ 4 ช่อง: เรือข้ามฟาก, กองไฟ, เนสซี่ (ไม่มีวิปครีม), ยาน UFO */
const ICONS=[
/* ช่อง 1: เรือข้ามฟากเชียงแสน */
`<svg class="pl-icon" viewBox="0 0 120 120" aria-hidden="true"><polygon points="22,68 98,66 86,90 36,92" fill="#7c4727"/><polygon points="22,68 98,66 94,75 27,76" fill="#2f8fb0"/><polygon points="27,76 94,75 86,90 36,92" fill="#5e341b"/><polygon points="30,66 86,65 82,71 34,71" fill="#c9955e"/><polygon points="44,65 76,65 76,69 44,69" fill="#9e6c3c"/><polygon points="88,67 98,66 105,45 97,44" fill="#a66c3e"/><polygon points="97,44 105,45 101,56 94,55" fill="#7c4727"/><polygon points="98,55 103,56 106,68 101,67" fill="#e63946"/><polygon points="95,56 99,57 100,67 96,66" fill="#ffd166"/><line x1="36" y1="66" x2="38" y2="47" stroke="#b88450" stroke-width="2.5"/><line x1="72" y1="65" x2="70" y2="47" stroke="#b88450" stroke-width="2.5"/><polygon points="31,48 54,41 78,48 74,52 34,52" fill="#e6be8a"/><polygon points="54,41 78,48 74,52 54,47" fill="#c99a62"/><line x1="25" y1="67" x2="25" y2="33" stroke="#d4a373" stroke-width="2"/><polygon points="26,34 40,32 40,42 26,44" fill="#d62828"/><polygon points="26,36 40,34 40,40 26,42" fill="#f8f9fa"/><polygon points="26,37.4 40,35.4 40,38.6 26,40.6" fill="#1d3557"/></svg>`,
/* ช่อง 2: กองไฟ */
`<svg class="pl-icon" viewBox="0 0 120 120" aria-hidden="true"><polygon points="20,89 60,79 62,88 24,97" fill="#6b3e22"/><polygon points="100,89 60,79 58,88 96,97" fill="#8c5430"/><polygon points="30,98 60,86 90,98 84,104 60,94 36,104" fill="#522e18"/><polygon points="20,89 24,97 29,94 25,87" fill="#c79563"/><polygon points="100,89 96,97 91,94 95,87" fill="#c79563"/><polygon points="60,20 42,52 36,78 60,90 84,78 78,52" fill="#ff5a1f"/><polygon points="60,20 78,52 84,78 60,90" fill="#ff7b1c"/><polygon points="44,44 33,66 44,82 54,68" fill="#ff8f1f"/><polygon points="76,46 88,68 76,82 66,66" fill="#ff6a1a"/><polygon points="60,36 47,62 50,84 60,90 70,84 73,62" fill="#ffb627"/><polygon points="60,52 52,72 60,88 68,72" fill="#fff07c"/></svg>`,
/* ช่อง 3: เนสซี่ (ไม่มีวิปครีมบนหัว) */
`<svg class="pl-icon" viewBox="0 0 120 120" aria-hidden="true"><polygon points="78,78 97,62 93,86 76,94" fill="#2d8a56"/><polygon points="78,78 97,62 88,78" fill="#4cc47c"/><polygon points="58,64 78,74 84,96 42,96 46,74" fill="#36a364"/><polygon points="46,74 62,74 58,96 42,96" fill="#7be0a2"/><polygon points="44,44 62,46 66,76 46,76" fill="#3eb36e"/><polygon points="44,44 54,46 54,76 46,76" fill="#89e8ad"/><polygon points="31,34 45,25 61,27 65,42 54,48 34,46" fill="#4cc47c"/><polygon points="31,34 45,25 52,36 34,46" fill="#6ee09a"/><polygon points="34,46 54,48 52,43 36,42" fill="#277a4b"/><circle cx="44" cy="36" r="3.4" fill="#102418"/><circle cx="45.2" cy="34.8" r="1.2" fill="#ffffff"/><polygon points="64,62 72,66 68,72" fill="#226e43"/><polygon points="72,70 80,74 75,80" fill="#226e43"/><polygon points="42,92 26,99 48,101" fill="#2d8a56"/><polygon points="70,92 92,100 66,102" fill="#2d8a56"/></svg>`,
/* ช่อง 4: ยาน UFO */
`<svg class="pl-icon" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="plBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d4ff8a" stop-opacity=".62"/><stop offset="100%" stop-color="#2dff7a" stop-opacity="0"/></linearGradient></defs><polygon points="48,66 72,66 90,108 30,108" fill="url(#plBeam)"/><polygon points="43,45 52,31 68,31 77,45" fill="#7cebe0"/><polygon points="52,31 68,31 60,45" fill="#c7fbf5"/><polygon points="43,45 52,31 60,45" fill="#48c4b8"/><polygon points="18,54 43,44 77,44 102,54 84,64 36,64" fill="#b4c0c9"/><polygon points="18,54 43,44 60,54 36,64" fill="#dce4ea"/><polygon points="18,54 102,54 84,64 36,64" fill="#7a8791"/><polygon points="44,64 76,64 70,69 50,69" fill="#4f5b64"/><circle cx="32" cy="54" r="3" fill="#ffe66d"/><circle cx="50" cy="57" r="3.2" fill="#b8ff4d"/><circle cx="70" cy="57" r="3.2" fill="#b8ff4d"/><circle cx="88" cy="54" r="3" fill="#ffe66d"/></svg>`
];

window.PhilipsLiquidLoader={mount(host,opt){
const el=host||document.body,msg=opt?.message||"";
/* ฉีดสไตล์ครั้งเดียวต่อหน้า */
let st=document.getElementById("philips-battery-loader-css");
if(!st){st=document.createElement("style");st.id="philips-battery-loader-css";st.textContent=CSS;document.head.appendChild(st)}
/* สร้างโครงสร้าง DOM ที่เข้ากันได้กับตัวสลับข้อความเดิมของ Blogger 100% */
const root=document.createElement("div");
root.setAttribute("data-philips-loader","");
root.setAttribute("data-step","0");
root.innerHTML=`<div class="pl-bat"><div class="pl-body">${ICONS.map((s,i)=>`<div class="pl-cell" data-i="${i+1}">${s}</div>`).join("")}</div><div class="pl-cap"></div></div><div class="pl-msg-wrap"><div class="pl-msg"></div></div>`;
const msgEl=root.querySelector(".pl-msg");
msgEl.appendChild(document.createTextNode(msg));
el.appendChild(root);

const cells=root.querySelectorAll(".pl-cell"),timers=[];
let stepsDone=!1,mapDone=!1,exiting=!1,doneCbs=[];
const after=(fn,ms)=>{const id=setTimeout(fn,ms);timers.push(id);return id};
const clearAll=()=>{while(timers.length)clearTimeout(timers.pop())};

/* ลำดับเปิดทีละช่อง 1 -> 2 -> 3 -> 4 พร้อมเปลี่ยนสีนีออนทั้งแบตเตอรี่ */
const stepDelay=[120,640,1160,1680];
stepDelay.forEach((ms,idx)=>{after(()=>{
  root.setAttribute("data-step",String(idx+1));
  cells[idx]?.classList.add("on");
},ms)});

/* รอให้ช่องที่ 4 pop เสร็จจริงก่อนปลดล็อกประตูตัดฉาก */
after(()=>{
  stepsDone=!0;
  if(!mapDone)root.classList.add("pl-hold");
  tryExit();
},2180);

/* ตัดฉากแบบนุ่มนวลหลังครบทั้ง 4 ช่อง + แผนที่ฉากหลังพร้อม + พักจังหวะให้ GPU นิ่ง */
function tryExit(){
  if(exiting||!stepsDone||!mapDone)return;
  exiting=!0;
  root.classList.remove("pl-hold");
  after(()=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      root.classList.add("pl-out");
      after(()=>{
        clearAll();
        root.remove();
        doneCbs.splice(0).forEach(f=>{try{f()}catch{}});
      },460);
    }));
  },360);
}

return{
  /* เรียกเมื่อแผนที่ฉากหลังโหลดเสร็จ (ส่ง immediate=true เมื่อเกิด error เพื่อปิดทันที) */
  finish(cb,immediate){
    return new Promise(res=>{
      const done=()=>{try{cb?.()}catch{}res()};
      if(immediate){clearAll();root.remove();return void done()}
      doneCbs.push(done);
      mapDone=!0;
      tryExit();
    });
  }
};
}};
})();
