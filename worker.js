/**
 * AI Studio —— 单文件 Cloudflare Worker
 *
 * 部署方式（不需要 wrangler）：
 *   1. Cloudflare Dashboard → Workers & Pages → 创建 Worker
 *   2. 编辑代码 → 把本文件全部内容粘贴进去 → 部署
 *   3. 设置 → 变量和机密（Variables and Secrets）：新增 ADMIN_KEY（建议加密）
 *   4. 设置 → 绑定（Bindings）→ KV 命名空间，变量名必须是 KV（也兼容 AI_KV / CONFIG_KV）
 *   5. 访问 /admin ，输入 ADMIN_KEY，配置上游 baseUrl + apiKey + 模型
 *
 * 上游要求：OpenAI 兼容网关
 *   POST {baseUrl}/chat/completions
 *   POST {baseUrl}/images/generations
 *   POST {baseUrl}/images/edits
 */

const APP_CSS = String.raw`
:root{
  --bg:#08090c;
  --card:#12141b;
  --card2:#191c25;
  --line:rgba(255,255,255,.075);
  --line2:rgba(255,255,255,.14);
  --text:#f3f5f9;
  --dim:#8a93a6;
  --dim2:#5f6779;
  --b1:#7c9cff;
  --b2:#b58cff;
  --ok:#3ddc97;
  --err:#ff6b7a;
  --r:18px;
  --safe-b:env(safe-area-inset-bottom,0px);
  --safe-t:env(safe-area-inset-top,0px);
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;height:100%}
html{-webkit-text-size-adjust:100%}
body{
  background:var(--bg);
  color:var(--text);
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  font-size:15px;line-height:1.55;
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
  overscroll-behavior:none;
}
body::before{
  content:"";position:fixed;inset:0;pointer-events:none;z-index:0;
  background:
    radial-gradient(680px 420px at 12% -8%, rgba(124,156,255,.20), transparent 62%),
    radial-gradient(560px 380px at 92% 4%, rgba(181,140,255,.14), transparent 60%);
}
button,input,select,textarea{font-family:inherit;font-size:16px;color:inherit}
button{cursor:pointer;touch-action:manipulation}
a{color:inherit;text-decoration:none}
.hidden{display:none !important}

/* ---------- 结构 ---------- */
.app{position:relative;z-index:1;display:flex;flex-direction:column;height:100vh;height:100dvh}
@supports (height:100dvh){.app{height:100dvh}}
.hdr{
  flex:none;display:flex;align-items:center;gap:12px;
  padding:calc(10px + var(--safe-t)) 16px 10px;
}
.brand{display:flex;align-items:center;gap:9px;font-weight:650;font-size:16px;letter-spacing:.2px}
.logo{
  width:26px;height:26px;border-radius:9px;
  background:linear-gradient(135deg,var(--b1),var(--b2));
  box-shadow:0 4px 14px rgba(124,156,255,.42), inset 0 1px 0 rgba(255,255,255,.35);
  display:grid;place-items:center;
}
.logo::after{content:"";width:9px;height:9px;border-radius:3px;background:rgba(8,9,12,.82)}
.spacer{flex:1}
.iconbtn{
  width:38px;height:38px;border-radius:12px;display:grid;place-items:center;
  background:var(--card);border:1px solid var(--line);color:var(--dim);
  transition:.18s;
}
.iconbtn:active{transform:scale(.94);background:var(--card2)}

.seg{display:none;gap:4px;background:var(--card);border:1px solid var(--line);padding:4px;border-radius:999px}
.seg button{
  border:0;background:transparent;color:var(--dim);padding:7px 20px;border-radius:999px;
  font-size:14px;font-weight:550;transition:.2s;
}
.seg button.on{background:linear-gradient(135deg,var(--b1),var(--b2));color:#fff;box-shadow:0 4px 14px rgba(124,156,255,.3)}

.main{flex:1;min-height:0;position:relative}
.view{position:absolute;inset:0;display:flex;flex-direction:column;min-height:0}

/* ---------- 生图 ---------- */
#view-image{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:4px 16px 32px}
.composer{
  flex:none;
  background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0));
  background-color:var(--card);
  border:1px solid var(--line);border-radius:var(--r);padding:12px;
  box-shadow:0 12px 30px -18px rgba(0,0,0,.9);
}
textarea{
  width:100%;border:0;background:transparent;color:var(--text);
  resize:none;outline:none;line-height:1.6;padding:6px 4px;
}
textarea::placeholder{color:var(--dim2)}
#prompt{min-height:84px;font-size:16px}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.opts .sel:first-child{grid-column:1 / -1}
.sel{display:flex;flex-direction:column;gap:4px;min-width:0}
.sel>span{font-size:11px;color:var(--dim2);padding-left:2px;letter-spacing:.3px}
select{
  width:100%;appearance:none;-webkit-appearance:none;
  background:var(--card2);border:1px solid var(--line);border-radius:11px;
  padding:9px 24px 9px 11px;font-size:16px;color:var(--text);outline:none;
  text-overflow:ellipsis;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path d='M1 1l4 4 4-4' stroke='%238a93a6' stroke-width='1.6' fill='none' stroke-linecap='round'/></svg>");
  background-repeat:no-repeat;background-position:right 8px center;
}
.actions{display:flex;gap:8px;margin-top:10px}
.primary{
  flex:1;border:0;border-radius:12px;padding:13px 18px;font-size:15px;font-weight:600;color:#fff;
  background:linear-gradient(135deg,var(--b1),var(--b2));
  box-shadow:0 8px 22px -8px rgba(124,156,255,.75), inset 0 1px 0 rgba(255,255,255,.28);
  transition:transform .14s,opacity .2s;
}
.primary:active{transform:scale(.975)}
.primary:disabled{opacity:.45;box-shadow:none}
.ghost{
  border:1px solid var(--line2);background:rgba(255,255,255,.03);color:var(--dim);
  border-radius:12px;padding:13px 16px;font-size:14px;transition:.15s;
}
.ghost:active{transform:scale(.97);color:var(--text)}
.chip{
  border:1px solid var(--line2);background:transparent;color:var(--dim);
  border-radius:999px;padding:6px 13px;font-size:12px;
}
.usage{margin-top:9px;font-size:11.5px;color:var(--dim2);text-align:center;letter-spacing:.2px}
.err{
  margin-top:9px;background:rgba(255,107,122,.1);border:1px solid rgba(255,107,122,.3);
  color:#ff9aa4;font-size:12.5px;padding:9px 11px;border-radius:10px;word-break:break-word;
}
.editbar{
  display:flex;align-items:center;gap:11px;margin-bottom:10px;
  background:rgba(124,156,255,.09);border:1px solid rgba(124,156,255,.24);
  border-radius:13px;padding:8px 10px;
}
.editbar img{width:42px;height:42px;border-radius:9px;object-fit:cover;flex:none}
.editbar .m{flex:1;min-width:0;display:flex;flex-direction:column;font-size:12px}
.editbar .m b{font-weight:600}
.editbar .m span{color:var(--dim);font-size:11px}

.gallery{flex:none;display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:14px}
.card{
  position:relative;border-radius:14px;overflow:hidden;background:var(--card);
  border:1px solid var(--line);
  animation:pop .3s ease both;
}
@keyframes pop{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
.card img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#0c0e13}
.card .cap{
  padding:7px 9px;font-size:11px;color:var(--dim);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.card .more{
  position:absolute;top:7px;right:7px;width:28px;height:28px;border-radius:9px;border:0;
  background:rgba(8,9,12,.62);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
  color:#fff;font-size:15px;line-height:1;display:grid;place-items:center;
}
.skel{aspect-ratio:1;border-radius:14px;overflow:hidden;position:relative;background:var(--card);border:1px solid var(--line);display:flex;align-items:flex-end}
.skel::before{
  content:"";position:absolute;inset:0;
  background:linear-gradient(100deg,rgba(255,255,255,.03) 28%,rgba(255,255,255,.1) 48%,rgba(255,255,255,.03) 68%);
  background-size:260% 100%;animation:shine 1.5s linear infinite;
}
@keyframes shine{from{background-position:120% 0}to{background-position:-120% 0}}
.skel .t{position:relative;padding:9px;font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums}
.skel .t i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.09);margin-bottom:6px;width:70%}

/* ---------- 对话 ---------- */
#view-chat{padding-bottom:0}
.chatbar{
  flex:none;display:flex;align-items:center;gap:9px;padding:6px 16px 8px;
}
.chatlog{
  flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
  padding:6px 16px 16px;display:flex;flex-direction:column;gap:10px;
}
.msg{
  max-width:86%;padding:10px 14px;border-radius:16px;font-size:14.5px;line-height:1.65;
  white-space:pre-wrap;word-break:break-word;animation:pop .22s ease both;
}
.msg.user{
  align-self:flex-end;color:#fff;border-bottom-right-radius:5px;
  background:linear-gradient(135deg,var(--b1),var(--b2));
  box-shadow:0 8px 22px -12px rgba(124,156,255,.8);
}
.msg.bot{
  align-self:flex-start;background:var(--card);border:1px solid var(--line);
  border-bottom-left-radius:5px;
}
.msg.bot.err{background:rgba(255,107,122,.1);border-color:rgba(255,107,122,.3);color:#ff9aa4}
.typing{display:inline-flex;gap:3px;padding:2px 0}
.typing i{width:5px;height:5px;border-radius:50%;background:var(--dim);animation:bounce 1.1s infinite}
.typing i:nth-child(2){animation-delay:.15s}
.typing i:nth-child(3){animation-delay:.3s}
@keyframes bounce{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
.chatcomposer{
  flex:none;display:flex;gap:9px;align-items:flex-end;
  padding:8px 16px;
  border-top:1px solid var(--line);
  background:rgba(8,9,12,.86);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);
}
#chat-text{
  background:var(--card);border:1px solid var(--line);border-radius:20px;
  padding:11px 15px;max-height:120px;font-size:16px;
}
#chat-text:focus{border-color:rgba(124,156,255,.5)}
.send{
  flex:none;width:44px;height:44px;border-radius:50%;border:0;color:#fff;
  background:linear-gradient(135deg,var(--b1),var(--b2));
  box-shadow:0 6px 18px -6px rgba(124,156,255,.8);
  display:grid;place-items:center;transition:transform .14s,opacity .2s;
}
.send:active{transform:scale(.92)}
.send:disabled{opacity:.4;box-shadow:none}
.empty{
  margin:auto;text-align:center;color:var(--dim2);font-size:13px;padding:40px 20px;line-height:2;
}

/* ---------- 底部标签栏（移动端） ---------- */
.tabbar{
  flex:none;display:flex;gap:6px;justify-content:center;
  padding:7px 14px calc(7px + var(--safe-b));
  border-top:1px solid var(--line);
  background:rgba(8,9,12,.9);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);
}
.tabbar button{
  flex:1;max-width:180px;border:0;background:transparent;color:var(--dim2);
  display:flex;flex-direction:column;align-items:center;gap:3px;
  padding:5px 0;border-radius:12px;font-size:10.5px;transition:.18s;
}
.tabbar button.on{color:var(--text)}
.tabbar button.on svg{stroke:var(--b1)}
.tabbar svg{width:21px;height:21px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}

/* ---------- 大图查看 ---------- */
.viewer{
  position:fixed;inset:0;z-index:60;background:rgba(4,5,7,.97);
  display:flex;flex-direction:column;animation:fade .2s ease;
}
@keyframes fade{from{opacity:0}to{opacity:1}}
.viewer .imgwrap{flex:1;min-height:0;display:grid;place-items:center;padding:14px}
.viewer img{max-width:100%;max-height:100%;border-radius:12px;object-fit:contain}
.viewer .vbar{
  flex:none;display:flex;gap:10px;justify-content:center;
  padding:12px 16px calc(16px + var(--safe-b));
}
.viewer .vbar button{
  border:1px solid var(--line2);background:rgba(255,255,255,.06);color:var(--text);
  border-radius:13px;padding:11px 18px;font-size:14px;
}
.viewer .vbar button:active{transform:scale(.96)}
.viewer .vclose{
  position:absolute;top:calc(12px + var(--safe-t));right:14px;
  width:36px;height:36px;border-radius:50%;border:0;font-size:20px;
  background:rgba(255,255,255,.1);color:#fff;line-height:1;
}

/* ---------- 桌面端 ---------- */
@media (min-width:900px){
  .hdr{padding:18px 28px 10px;gap:20px}
  .brand{font-size:17px}
  .seg{display:flex}
  .tabbar{display:none}
  .main{max-width:1240px;width:100%;margin:0 auto}
  #view-image{padding:10px 28px 48px}
  #view-chat{padding-bottom:0}
  .chatlog{padding:10px 28px 20px}
  .chatcomposer{padding:10px 28px 20px;background:transparent;backdrop-filter:none;border-top:0}
  .chatbar{padding:8px 28px}
  .gallery{grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;margin-top:20px}
  .composer{padding:16px;border-radius:20px}
  .actions{max-width:340px}
  .msg{max-width:72%;font-size:15px}
  select{font-size:13.5px}
}
@media (min-width:900px){
  #view-image{display:grid;grid-template-columns:minmax(340px,420px) 1fr;gap:30px;align-items:start;overflow-y:auto}
  #view-image .composer{position:sticky;top:8px}
  #view-image .gallery{margin-top:0;align-content:start}
}
`;

/* ============================ 前台页面 ============================ */

const APP_BODY = String.raw`
<div class="app">
  <header class="hdr">
    <div class="brand"><span class="logo"></span><span>AI Studio</span></div>
    <div class="seg" id="seg">
      <button data-view="image" class="on">生图</button>
      <button data-view="chat">对话</button>
    </div>
    <div class="spacer"></div>
    <a class="iconbtn" href="/admin" aria-label="管理后台">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="12" cy="12" r="3"/>
        <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>
      </svg>
    </a>
  </header>

  <main class="main">
    <section class="view" id="view-image">
      <div class="composer">
        <div class="editbar hidden" id="editbar">
          <img id="edit-thumb" alt="">
          <div class="m"><b>编辑模式</b><span>基于这张图重新绘制</span></div>
          <button class="chip" id="edit-cancel">取消</button>
        </div>
        <textarea id="prompt" placeholder="描述你想要的画面…"></textarea>
        <div class="opts">
          <label class="sel"><span>模型</span><select id="img-model"></select></label>
          <label class="sel"><span>尺寸</span><select id="img-size"></select></label>
          <label class="sel"><span>质量</span><select id="img-quality"></select></label>
        </div>
        <div class="actions">
          <button class="ghost" id="upload-btn">上传图片</button>
          <button class="primary" id="gen-btn">生成</button>
        </div>
        <input id="file-input" type="file" accept="image/*" hidden>
        <div class="err hidden" id="img-err"></div>
        <div class="usage" id="usage">正在读取配置…</div>
      </div>
      <div class="gallery" id="gallery"></div>
    </section>

    <section class="view hidden" id="view-chat">
      <div class="chatbar">
        <label class="sel" style="flex:1;max-width:240px"><select id="chat-model"></select></label>
        <div class="spacer"></div>
        <button class="chip" id="clear-chat">清空</button>
      </div>
      <div class="chatlog" id="chatlog"></div>
      <div class="chatcomposer">
        <textarea id="chat-text" rows="1" placeholder="问我任何问题…" enterkeyhint="send"></textarea>
        <button class="send" id="send-btn" aria-label="发送">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 19V5M5 12l7-7 7 7"/>
          </svg>
        </button>
      </div>
    </section>
  </main>

  <nav class="tabbar" id="tabbar">
    <button data-view="image" class="on">
      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>
      <span>生图</span>
    </button>
    <button data-view="chat">
      <svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.7 9.7 0 0 1-3.3-.6L3 21l1.7-4.6A8.3 8.3 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>
      <span>对话</span>
    </button>
  </nav>
</div>

<div class="viewer hidden" id="viewer">
  <button class="vclose" id="viewer-close">×</button>
  <div class="imgwrap"><img id="viewer-img" alt=""></div>
  <div class="vbar">
    <button id="v-download">下载</button>
    <button id="v-edit">以此编辑</button>
    <button id="v-delete">删除</button>
  </div>
</div>
`;

const APP_JS = String.raw`
var $ = function(s){ return document.querySelector(s); };
var state = { cfg:null, editing:null, busy:false, view:'image', messages:[], urls:[], viewer:null };

function el(tag, cls, text){
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function showErr(id, msg){
  var n = $(id);
  if (!n) return;
  n.textContent = msg || '';
  n.classList.toggle('hidden', !msg);
}

/* ---------------- IndexedDB ---------------- */
var dbp = null;
function openDB(){
  if (dbp) return dbp;
  dbp = new Promise(function(resolve, reject){
    var req = indexedDB.open('aistudio', 1);
    req.onupgradeneeded = function(){
      var d = req.result;
      if (!d.objectStoreNames.contains('images')) {
        var s = d.createObjectStore('images', { keyPath: 'id' });
        s.createIndex('createdAt', 'createdAt');
      }
    };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
  return dbp;
}
function txDone(tx){
  return new Promise(function(resolve, reject){
    tx.oncomplete = function(){ resolve(); };
    tx.onerror = function(){ reject(tx.error); };
  });
}
async function saveImage(item){
  var d = await openDB();
  var tx = d.transaction('images', 'readwrite');
  tx.objectStore('images').put(item);
  await txDone(tx);
}
async function removeImage(id){
  var d = await openDB();
  var tx = d.transaction('images', 'readwrite');
  tx.objectStore('images').delete(id);
  await txDone(tx);
}
function listImages(){
  return openDB().then(function(d){
    return new Promise(function(resolve, reject){
      var out = [];
      var tx = d.transaction('images', 'readonly');
      var req = tx.objectStore('images').index('createdAt').openCursor(null, 'prev');
      req.onsuccess = function(e){
        var c = e.target.result;
        if (c) { out.push(c.value); c.continue(); } else { resolve(out); }
      };
      req.onerror = function(){ reject(req.error); };
    });
  });
}

/* ---------------- 数据转换 ---------------- */
function dataUrlToBlob(dataUrl){
  var i = dataUrl.indexOf(',');
  var head = dataUrl.slice(5, i);
  var mime = head.split(';')[0] || 'image/png';
  var bin = atob(dataUrl.slice(i + 1));
  var len = bin.length;
  var bytes = new Uint8Array(len);
  for (var k = 0; k < len; k++) bytes[k] = bin.charCodeAt(k);
  return new Blob([bytes], { type: mime });
}
function fmtTime(t){ return new Date(t).toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }); }

/* ---------------- 初始化 ---------------- */
async function boot(){
  try {
    var r = await fetch('/api/config', { cache:'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    state.cfg = await r.json();
  } catch (e) {
    $('#usage').textContent = '无法读取服务配置：' + e.message;
    return;
  }
  fillModels();
  bind();
  switchView('image');
  refreshUsage();
  renderGallery();
  restoreChat();
}

function fillModels(){
  var c = state.cfg;
  var im = $('#img-model'), cm = $('#chat-model');
  im.innerHTML = ''; cm.innerHTML = '';
  var imgs = c.imageModels || [], texts = c.textModels || [];
  if (!imgs.length) im.appendChild(new Option('未配置生图模型', ''));
  imgs.forEach(function(m){ im.appendChild(new Option(m.label || m.id, m.id)); });
  if (!texts.length) cm.appendChild(new Option('未配置文本模型', ''));
  texts.forEach(function(m){ cm.appendChild(new Option(m.label || m.id, m.id)); });
  im.onchange = fillSizes;
  fillSizes();
  if (!c.ready) {
    $('#usage').textContent = '管理员尚未配置 API Key，暂时无法生成';
  }
}

function currentImageModel(){
  var id = $('#img-model').value;
  var list = state.cfg.imageModels || [];
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}
function fillSizes(){
  var m = currentImageModel();
  var sz = $('#img-size'), q = $('#img-quality');
  sz.innerHTML = ''; q.innerHTML = '';
  var sizes = (m && m.sizes && m.sizes.length) ? m.sizes : ['1024x1024'];
  var quals = (m && m.qualities && m.qualities.length) ? m.qualities : ['medium'];
  sizes.forEach(function(s){ sz.appendChild(new Option(s === 'auto' ? '自动' : s.replace('x',' × '), s)); });
  quals.forEach(function(s){ q.appendChild(new Option(s, s)); });
}

/* ---------------- 视图切换 ---------------- */
function switchView(v){
  state.view = v;
  document.querySelectorAll('.view').forEach(function(n){
    n.classList.toggle('hidden', n.id !== 'view-' + v);
  });
  document.querySelectorAll('[data-view]').forEach(function(n){
    n.classList.toggle('on', n.getAttribute('data-view') === v);
  });
  if (v === 'chat') setTimeout(function(){ $('#chat-text').focus(); }, 60);
}
function bind(){
  document.querySelectorAll('[data-view]').forEach(function(n){
    n.addEventListener('click', function(){ switchView(n.getAttribute('data-view')); });
  });
  $('#gen-btn').addEventListener('click', generate);
  $('#upload-btn').addEventListener('click', function(){ $('#file-input').click(); });
  $('#file-input').addEventListener('change', onFile);
  $('#edit-cancel').addEventListener('click', clearEdit);
  $('#prompt').addEventListener('keydown', function(e){
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); generate(); }
  });
  $('#send-btn').addEventListener('click', sendChat);
  $('#chat-text').addEventListener('keydown', function(e){
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(); }
  });
  $('#chat-text').addEventListener('input', function(){
    var t = $('#chat-text');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 120) + 'px';
  });
  $('#clear-chat').addEventListener('click', function(){
    state.messages = [];
    saveChat();
    renderChat();
  });
  $('#viewer-close').addEventListener('click', closeViewer);
  $('#v-download').addEventListener('click', function(){ if (state.viewer) download(state.viewer); });
  $('#v-edit').addEventListener('click', function(){
    if (!state.viewer) return;
    var it = state.viewer;
    closeViewer();
    startEdit(it.blob, it.prompt);
  });
  $('#v-delete').addEventListener('click', async function(){
    if (!state.viewer) return;
    await removeImage(state.viewer.id);
    closeViewer();
    renderGallery();
  });
}

/* ---------------- 生图 ---------------- */
function setBusy(b){
  state.busy = b;
  var btn = $('#gen-btn');
  btn.disabled = b;
  btn.textContent = b ? '生成中…' : (state.editing ? '重新生成' : '生成');
}

async function generate(){
  if (state.busy) return;
  var prompt = $('#prompt').value.trim();
  if (!prompt) { showErr('#img-err', '请先输入提示词'); $('#prompt').focus(); return; }
  showErr('#img-err', '');
  var model = $('#img-model').value;
  var size = $('#img-size').value;
  var quality = $('#img-quality').value;
  if (!model) { showErr('#img-err', '没有可用的生图模型，请先在后台配置'); return; }

  setBusy(true);
  var skel = makeSkeleton();
  var gallery = $('#gallery');
  gallery.insertBefore(skel.node, gallery.firstChild);
  var t0 = Date.now();
  var timer = setInterval(function(){
    skel.timer.textContent = '已用时 ' + ((Date.now() - t0) / 1000).toFixed(0) + ' 秒';
  }, 400);

  try {
    var res;
    if (state.editing) {
      var fd = new FormData();
      fd.append('model', model);
      fd.append('prompt', prompt);
      fd.append('size', size);
      fd.append('quality', quality);
      fd.append('image', state.editing.blob, 'source.png');
      res = await fetch('/api/edit', { method:'POST', body: fd });
    } else {
      res = await fetch('/api/image', {
        method:'POST',
        headers:{ 'content-type':'application/json' },
        body: JSON.stringify({ model: model, prompt: prompt, size: size, quality: quality })
      });
    }
    var data = await res.json().catch(function(){ return {}; });
    if (!res.ok) throw new Error(data.error || ('生成失败（' + res.status + '）'));

    var blob = dataUrlToBlob(data.image);
    var item = {
      id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
      createdAt: Date.now(),
      prompt: prompt,
      model: model,
      size: size,
      quality: quality,
      blob: blob
    };
    await saveImage(item);
    skel.node.remove();
    gallery.insertBefore(makeCard(item), gallery.firstChild);
    trimHistory();
    clearEdit();
    $('#prompt').value = '';
    refreshUsage();
  } catch (e) {
    skel.node.remove();
    showErr('#img-err', e.message || String(e));
  } finally {
    clearInterval(timer);
    setBusy(false);
  }
}

function makeSkeleton(){
  var node = el('div', 'skel');
  var t = el('div', 't');
  t.appendChild(el('i'));
  t.appendChild(el('i'));
  var timer = el('span', null, '已用时 0 秒');
  timer.style.cssText = 'position:relative;display:block;margin-top:2px';
  t.appendChild(timer);
  node.appendChild(t);
  return { node: node, timer: timer };
}

function makeCard(item){
  var card = el('div', 'card');
  var img = el('img');
  var url = URL.createObjectURL(item.blob);
  state.urls.push(url);
  img.src = url;
  img.loading = 'lazy';
  img.alt = item.prompt;
  img.addEventListener('click', function(){ openViewer(item); });
  var cap = el('div', 'cap', item.prompt);
  var more = el('button', 'more', '⋯');
  more.addEventListener('click', function(e){ e.stopPropagation(); openViewer(item); });
  card.appendChild(img);
  card.appendChild(cap);
  card.appendChild(more);
  return card;
}

async function renderGallery(){
  state.urls.forEach(function(u){ URL.revokeObjectURL(u); });
  state.urls = [];
  var g = $('#gallery');
  g.innerHTML = '';
  var items;
  try { items = await listImages(); } catch (e) { items = []; }
  if (!items.length) {
    var e = el('div', 'empty', '还没有作品。写下你的第一个画面描述吧。');
    e.style.gridColumn = '1 / -1';
    g.appendChild(e);
    return;
  }
  items.forEach(function(it){ g.appendChild(makeCard(it)); });
}

async function trimHistory(){
  try {
    var items = await listImages();
    if (items.length > 100) {
      for (var i = 100; i < items.length; i++) await removeImage(items[i].id);
    }
  } catch (e) { /* 忽略 */ }
}

/* ---------------- 编辑 ---------------- */
function onFile(e){
  var f = e.target.files && e.target.files[0];
  if (!f) return;
  startEdit(f, '');
  e.target.value = '';
}
function startEdit(blob, prompt){
  state.editing = { blob: blob };
  var bar = $('#editbar');
  bar.classList.remove('hidden');
  var thumb = $('#edit-thumb');
  if (state.editing.url) URL.revokeObjectURL(state.editing.url);
  state.editing.url = URL.createObjectURL(blob);
  thumb.src = state.editing.url;
  $('#gen-btn').textContent = '重新生成';
  if (prompt) $('#prompt').value = prompt;
  switchView('image');
  $('#prompt').focus();
  $('#view-image').scrollTo({ top: 0, behavior: 'smooth' });
}
function clearEdit(){
  if (state.editing && state.editing.url) URL.revokeObjectURL(state.editing.url);
  state.editing = null;
  $('#editbar').classList.add('hidden');
  $('#gen-btn').textContent = '生成';
}

/* ---------------- 大图 ---------------- */
function openViewer(item){
  state.viewer = item;
  $('#viewer-img').src = URL.createObjectURL(item.blob);
  $('#viewer-img').alt = item.prompt;
  $('#viewer').classList.remove('hidden');
}
function closeViewer(){
  var img = $('#viewer-img');
  if (img.src.indexOf('blob:') === 0) URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  $('#viewer').classList.add('hidden');
  state.viewer = null;
}
function download(item){
  var url = URL.createObjectURL(item.blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'ai-' + item.id.slice(0, 8) + '.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}

/* ---------------- 配额 ---------------- */
async function refreshUsage(){
  try {
    var r = await fetch('/api/usage', { cache:'no-store' });
    if (!r.ok) return;
    var u = await r.json();
    $('#usage').textContent = '今日剩余 ' + u.points.remaining + ' 点 · 对话剩余 ' + u.chats.remaining + ' 条';
  } catch (e) { /* 忽略 */ }
}

/* ---------------- 对话 ---------------- */
var pumpBuf = '';
var pumpNode = null;
var pumpRaf = 0;
var chatAbort = null;

function chatAtBottom(){
  var log = $('#chatlog');
  return log.scrollHeight - log.scrollTop - log.clientHeight < 120;
}
function chatScroll(force){
  var log = $('#chatlog');
  if (force || chatAtBottom()) log.scrollTop = log.scrollHeight;
}
function pumpTick(){
  pumpRaf = requestAnimationFrame(function(){
    if (!pumpNode) { pumpRaf = 0; return; }
    var len = pumpBuf.length;
    var k = len > 160 ? 16 : len > 60 ? 6 : len > 18 ? 3 : 1;
    if (len > 0) {
      pumpNode.textContent += pumpBuf.slice(0, k);
      pumpBuf = pumpBuf.slice(k);
      chatScroll(false);
    }
    if (pumpBuf.length) pumpTick(); else pumpRaf = 0;
  });
}
function streamAppend(node, text){
  if (!text) return;
  pumpBuf += text;
  pumpNode = node;
  if (!pumpRaf) pumpTick();
}

function makeBubble(role, text){
  var b = el('div', 'msg ' + role);
  b.textContent = text || '';
  return b;
}

function renderChat(){
  var log = $('#chatlog');
  log.innerHTML = '';
  if (!state.messages.length) {
    log.appendChild(el('div', 'empty', '有什么想聊的？\n对话只保存在本机浏览器里。'));
    return;
  }
  state.messages.forEach(function(m){
    log.appendChild(makeBubble(m.role === 'user' ? 'user' : 'bot', m.content));
  });
  chatScroll(true);
}

function saveChat(){
  try { localStorage.setItem('aistudio.chat', JSON.stringify(state.messages.slice(-40))); } catch (e) {}
}
function restoreChat(){
  try {
    var raw = localStorage.getItem('aistudio.chat');
    if (raw) state.messages = JSON.parse(raw) || [];
  } catch (e) { state.messages = []; }
  renderChat();
}

async function sendChat(){
  if (chatAbort) return;
  var input = $('#chat-text');
  var text = input.value.trim();
  if (!text) return;
  var model = $('#chat-model').value;
  if (!model) { input.placeholder = '没有可用的文本模型'; return; }
  input.value = '';
  input.style.height = 'auto';

  state.messages.push({ role:'user', content: text });
  var log = $('#chatlog');
  var empty = log.querySelector('.empty');
  if (empty) empty.remove();
  log.appendChild(makeBubble('user', text));
  chatScroll(true);
  saveChat();

  var bubble = makeBubble('bot', '');
  bubble.appendChild(el('span', 'typing')).innerHTML = '<i></i><i></i><i></i>';
  log.appendChild(bubble);
  chatScroll(true);

  var full = '';
  var btn = $('#send-btn');
  btn.disabled = true;
  chatAbort = new AbortController();
  var started = false;

  try {
    var res = await fetch('/api/chat', {
      method:'POST',
      headers:{ 'content-type':'application/json' },
      body: JSON.stringify({ model: model, messages: state.messages.slice(-20) }),
      signal: chatAbort.signal
    });
    if (!res.ok) {
      var err = await res.json().catch(function(){ return {}; });
      throw new Error(err.error || ('请求失败（' + res.status + '）'));
    }
    var ct = res.headers.get('content-type') || '';
    if (ct.indexOf('text/event-stream') < 0) {
      var txt = await res.text();
      bubble.textContent = txt.slice(0, 4000);
      full = bubble.textContent;
    } else {
      var reader = res.body.getReader();
      var dec = new TextDecoder();
      var buf = '';
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buf += dec.decode(chunk.value, { stream: true });
        var idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          var raw = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          var lines = raw.split('\n');
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (line.indexOf('data:') !== 0) continue;
            var payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            var j;
            try { j = JSON.parse(payload); } catch (e) { continue; }
            var d = j.choices && j.choices[0] && j.choices[0].delta;
            var piece = d && (d.content || '');
            if (piece) {
              if (!started) { started = true; bubble.textContent = ''; }
              full += piece;
              streamAppend(bubble, piece);
            }
          }
        }
      }
    }
  } catch (e) {
    if (e.name === 'AbortError') {
      full = full || '（已停止）';
    } else {
      bubble.classList.add('err');
      bubble.textContent = e.message || String(e);
      full = '';
    }
  } finally {
    pumpBuf = '';
    pumpNode = null;
    bubble.textContent = full || bubble.textContent;
    if (!bubble.textContent) {
      bubble.classList.add('err');
      bubble.textContent = '没有收到内容，可能是上游不支持流式或额度已用尽。';
      full = '';
    }
    if (full) {
      state.messages.push({ role:'assistant', content: full });
      saveChat();
      $('#chatlog').lastChild.scrollIntoView({ block:'end' });
    }
    chatAbort = null;
    btn.disabled = false;
    refreshUsage();
  }
}

boot();
`;

/* ============================ 管理后台 ============================ */

const ADMIN_BODY = String.raw`
<div class="app">
  <header class="hdr">
    <div class="brand"><span class="logo"></span><span>AI Studio 管理</span></div>
    <div class="spacer"></div>
    <a class="iconbtn" href="/" aria-label="返回前台">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>
      </svg>
    </a>
  </header>

  <main class="main" style="overflow-y:auto;padding:6px 16px calc(40px + var(--safe-b))">
    <section id="login" style="max-width:420px;margin:8vh auto 0">
      <div class="composer">
        <div style="font-size:17px;font-weight:650;margin-bottom:4px">管理员登录</div>
        <div style="font-size:12.5px;color:var(--dim);margin-bottom:14px">输入部署时配置的 ADMIN_KEY</div>
        <input id="key" type="password" class="inp" placeholder="管理密钥" autocomplete="current-password">
        <div class="err hidden" id="login-err" style="margin-top:10px"></div>
        <div class="actions" style="margin-top:12px">
          <button class="primary" id="login-btn">进入后台</button>
        </div>
      </div>
    </section>

    <section id="cfg" class="hidden" style="max-width:860px;margin:0 auto">
      <div class="composer" style="margin-bottom:14px">
        <div class="sec-title">上游接口</div>
        <label class="fld"><span>Base URL</span>
          <input id="base-url" class="inp" placeholder="https://api.openai.com/v1">
        </label>
        <label class="fld"><span>API Key</span>
          <input id="api-key" class="inp" type="password" placeholder="留空表示不修改">
        </label>
        <div class="err hidden" id="cfg-err"></div>
        <div class="actions" style="margin-top:12px">
          <button class="ghost" id="test-btn" style="flex:0 0 auto">测试连通</button>
          <button class="primary" id="save-btn">保存配置</button>
        </div>
        <div class="usage" id="cfg-status" style="text-align:left"></div>
      </div>

      <div class="composer" style="margin-bottom:14px">
        <div class="sec-title">文本模型</div>
        <div id="text-models"></div>
        <button class="ghost" id="add-text" style="width:100%;margin-top:8px">+ 添加文本模型</button>
      </div>

      <div class="composer" style="margin-bottom:14px">
        <div class="sec-title">生图模型</div>
        <div id="image-models"></div>
        <button class="ghost" id="add-image" style="width:100%;margin-top:8px">+ 添加生图模型</button>
        <div class="hint">尺寸与质量用英文逗号分隔。例如尺寸：1024x1024,1536x1024,auto；质量：low,medium,high,auto</div>
      </div>

      <div class="composer" style="margin-bottom:14px">
        <div class="sec-title">配额限制</div>
        <div class="grid3">
          <label class="fld"><span>每日生图点数</span><input id="q-daily" class="inp" type="number" min="1"></label>
          <label class="fld"><span>每日对话条数</span><input id="q-chats" class="inp" type="number" min="0"></label>
          <label class="fld"><span>质量点数 low</span><input id="q-low" class="inp" type="number" min="1"></label>
          <label class="fld"><span>质量点数 medium</span><input id="q-med" class="inp" type="number" min="1"></label>
          <label class="fld"><span>质量点数 high</span><input id="q-high" class="inp" type="number" min="1"></label>
        </div>
      </div>

      <div class="actions" style="margin-bottom:30px">
        <button class="ghost" id="logout-btn" style="flex:0 0 auto">退出登录</button>
        <button class="primary" id="save-btn2">保存配置</button>
      </div>
    </section>
  </main>
</div>
`;

const ADMIN_CSS_EXTRA = String.raw`
.inp{
  width:100%;background:var(--card2);border:1px solid var(--line);border-radius:11px;
  padding:11px 13px;font-size:16px;outline:none;color:var(--text);transition:.15s;
}
.inp:focus{border-color:rgba(124,156,255,.55)}
.fld{display:flex;flex-direction:column;gap:5px;margin-top:10px}
.fld>span{font-size:11.5px;color:var(--dim2);padding-left:2px;letter-spacing:.3px}
.sec-title{font-size:13px;font-weight:650;letter-spacing:.3px;color:var(--dim);margin-bottom:2px}
.hint{font-size:11.5px;color:var(--dim2);margin-top:8px;line-height:1.7}
.grid3{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.row-models{
  display:grid;gap:8px;padding:10px;margin-top:8px;
  background:rgba(255,255,255,.025);border:1px solid var(--line);border-radius:12px;
}
.row-models .del{
  justify-self:end;border:1px solid rgba(255,107,122,.3);background:rgba(255,107,122,.08);
  color:#ff9aa4;border-radius:9px;padding:6px 12px;font-size:12px;
}
@media (min-width:700px){
  .grid3{grid-template-columns:repeat(5,1fr)}
  .row-models.t2{grid-template-columns:1.2fr 1fr auto}
  .row-models.t4{grid-template-columns:1fr 1fr 1.3fr 1.1fr auto}
}
`;

const ADMIN_JS = String.raw`
var $ = function(s){ return document.querySelector(s); };
var cfg = null;

function el(tag, cls, text){
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function showErr(id, msg){
  var n = $(id);
  if (!n) return;
  n.textContent = msg || '';
  n.classList.toggle('hidden', !msg);
}

async function boot(){
  var r = await fetch('/api/admin/config', { cache:'no-store' });
  if (r.ok) {
    cfg = await r.json();
    showConfig();
  } else {
    showLogin();
  }
}
function showLogin(){
  $('#login').classList.remove('hidden');
  $('#cfg').classList.add('hidden');
}
function showConfig(){
  $('#login').classList.add('hidden');
  $('#cfg').classList.remove('hidden');
  $('#base-url').value = cfg.baseUrl || '';
  $('#api-key').value = '';
  $('#api-key').placeholder = cfg.hasApiKey ? '已设置（留空表示不修改）' : '未设置';
  $('#q-daily').value = cfg.quota.dailyImagePoints;
  $('#q-chats').value = cfg.quota.dailyChats;
  $('#q-low').value = cfg.quota.points.low;
  $('#q-med').value = cfg.quota.points.medium;
  $('#q-high').value = cfg.quota.points.high;
  renderTextModels(cfg.textModels || []);
  renderImageModels(cfg.imageModels || []);
  $('#cfg-status').textContent = cfg.updatedAt ? ('上次更新：' + new Date(cfg.updatedAt).toLocaleString('zh-CN')) : '';
}

function renderTextModels(list){
  var box = $('#text-models');
  box.innerHTML = '';
  list.forEach(function(m){ box.appendChild(textRow(m)); });
}
function textRow(m){
  var row = el('div', 'row-models t2');
  var id = el('input'); id.className = 'inp'; id.placeholder = '模型 ID，如 gpt-4o-mini'; id.value = m.id || '';
  var label = el('input'); label.className = 'inp'; label.placeholder = '显示名称'; label.value = m.label || '';
  var del = el('button', 'del', '删除');
  del.addEventListener('click', function(){ row.remove(); });
  row.appendChild(id); row.appendChild(label); row.appendChild(del);
  return row;
}

function renderImageModels(list){
  var box = $('#image-models');
  box.innerHTML = '';
  list.forEach(function(m){ box.appendChild(imageRow(m)); });
}
function imageRow(m){
  var row = el('div', 'row-models t4');
  var id = el('input'); id.className = 'inp'; id.placeholder = '模型 ID，如 gpt-image-2'; id.value = m.id || '';
  var label = el('input'); label.className = 'inp'; label.placeholder = '显示名称'; label.value = m.label || '';
  var sizes = el('input'); sizes.className = 'inp'; sizes.placeholder = '尺寸，逗号分隔'; sizes.value = (m.sizes || []).join(',');
  var quals = el('input'); quals.className = 'inp'; quals.placeholder = '质量，逗号分隔'; quals.value = (m.qualities || []).join(',');
  var del = el('button', 'del', '删除');
  del.addEventListener('click', function(){ row.remove(); });
  row.appendChild(id); row.appendChild(label); row.appendChild(sizes); row.appendChild(quals); row.appendChild(del);
  return row;
}

function collect(){
  var texts = [];
  $('#text-models').querySelectorAll('.row-models').forEach(function(r){
    var i = r.querySelectorAll('input');
    if (i[0].value.trim()) texts.push({ id: i[0].value.trim(), label: i[1].value.trim() || i[0].value.trim() });
  });
  var images = [];
  $('#image-models').querySelectorAll('.row-models').forEach(function(r){
    var i = r.querySelectorAll('input');
    if (!i[0].value.trim()) return;
    images.push({
      id: i[0].value.trim(),
      label: i[1].value.trim() || i[0].value.trim(),
      sizes: i[2].value.split(',').map(function(s){ return s.trim(); }).filter(Boolean),
      qualities: i[3].value.split(',').map(function(s){ return s.trim(); }).filter(Boolean)
    });
  });
  var out = {
    baseUrl: $('#base-url').value.trim(),
    textModels: texts,
    imageModels: images,
    quota: {
      dailyImagePoints: Number($('#q-daily').value) || 60,
      dailyChats: Number($('#q-chats').value) || 0,
      points: {
        low: Number($('#q-low').value) || 1,
        medium: Number($('#q-med').value) || 2,
        high: Number($('#q-high').value) || 5
      }
    }
  };
  var key = $('#api-key').value.trim();
  if (key) out.apiKey = key;
  return out;
}

async function save(){
  showErr('#cfg-err', '');
  var body = collect();
  if (!body.baseUrl) { showErr('#cfg-err', '请填写 Base URL'); return; }
  if (!body.imageModels.length) { showErr('#cfg-err', '至少配置一个生图模型'); return; }
  var r = await fetch('/api/admin/config', {
    method:'PUT',
    headers:{ 'content-type':'application/json' },
    body: JSON.stringify(body)
  });
  var data = await r.json().catch(function(){ return {}; });
  if (!r.ok) { showErr('#cfg-err', data.error || ('保存失败（' + r.status + '）')); return; }
  cfg = data.config;
  showConfig();
  $('#cfg-status').textContent = '已保存 · ' + new Date().toLocaleTimeString('zh-CN');
}

async function test(){
  showErr('#cfg-err', '');
  $('#cfg-status').textContent = '测试中…';
  var r = await fetch('/api/admin/test', { method:'POST' });
  var data = await r.json().catch(function(){ return {}; });
  $('#cfg-status').textContent = r.ok ? data.detail : ('测试失败：' + (data.error || r.status));
}

async function login(){
  showErr('#login-err', '');
  var key = $('#key').value.trim();
  if (!key) { showErr('#login-err', '请输入管理密钥'); return; }
  var r = await fetch('/api/admin/login', {
    method:'POST',
    headers:{ 'content-type':'application/json' },
    body: JSON.stringify({ key: key })
  });
  var data = await r.json().catch(function(){ return {}; });
  if (!r.ok) { showErr('#login-err', data.error || '登录失败'); return; }
  $('#key').value = '';
  var c = await fetch('/api/admin/config', { cache:'no-store' });
  cfg = await c.json();
  showConfig();
}

async function logout(){
  await fetch('/api/admin/logout', { method:'POST' });
  cfg = null;
  showLogin();
}

$('#login-btn').addEventListener('click', login);
$('#key').addEventListener('keydown', function(e){ if (e.key === 'Enter') login(); });
$('#save-btn').addEventListener('click', save);
$('#save-btn2').addEventListener('click', save);
$('#test-btn').addEventListener('click', test);
$('#logout-btn').addEventListener('click', logout);
$('#add-text').addEventListener('click', function(){
  $('#text-models').appendChild(textRow({ id:'', label:'' }));
});
$('#add-image').addEventListener('click', function(){
  $('#image-models').appendChild(imageRow({ id:'', label:'', sizes:[], qualities:[] }));
});

boot();
`;

/* ============================ 组装页面 ============================ */

function buildPage(title, body, script, extraCss) {
  return '<!doctype html><html lang="zh-CN"><head>'
    + '<meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<meta name="theme-color" content="#08090c">'
    + '<meta name="apple-mobile-web-app-capable" content="yes">'
    + '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
    + '<title>' + title + '</title>'
    + '<style>' + APP_CSS + (extraCss || '') + '</style>'
    + '</head><body>' + body
    + '<script type="module">' + script + '</script>'
    + '</body></html>';
}

const APP_PAGE = buildPage('AI Studio', APP_BODY, APP_JS, '');
const ADMIN_PAGE = buildPage('AI Studio 管理', ADMIN_BODY, ADMIN_JS, ADMIN_CSS_EXTRA);

/* ============================ Worker 逻辑 ============================ */

const DEF_CONFIG = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  textModels: [{ id: 'gpt-4o-mini', label: 'GPT-4o mini' }],
  imageModels: [{
    id: 'gpt-image-2',
    label: 'GPT Image 2',
    sizes: ['1024x1024', '1536x1024', '1024x1536', 'auto'],
    qualities: ['low', 'medium', 'high', 'auto']
  }],
  quota: {
    dailyImagePoints: 60,
    dailyChats: 100,
    points: { low: 1, medium: 2, high: 5 }
  },
  updatedAt: 0
};

const COOKIE = 'adm';
const SESSION_TTL = 24 * 60 * 60 * 1000;
const enc = new TextEncoder();

function json(data, status, extra) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (extra) Object.assign(headers, extra);
  return new Response(JSON.stringify(data), { status: status || 200, headers: headers });
}

function html(body) {
  return new Response(body, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer'
    }
  });
}

function kvOf(env) {
  return env.KV || env.AI_KV || env.CONFIG_KV || env.CONFIG || null;
}

function clampInt(v, min, max, dft) {
  const n = parseInt(v, 10);
  if (!isFinite(n)) return dft;
  return Math.min(max, Math.max(min, n));
}

function normalizeConfig(c) {
  if (!c || typeof c !== 'object') c = {};
  const out = {};
  out.baseUrl = typeof c.baseUrl === 'string' ? c.baseUrl.trim().replace(/\/+$/, '') : '';
  out.apiKey = typeof c.apiKey === 'string' ? c.apiKey.trim() : '';

  out.textModels = (Array.isArray(c.textModels) ? c.textModels : [])
    .map(function (m) {
      return { id: String((m && m.id) || '').trim(), label: String((m && m.label) || (m && m.id) || '').trim() };
    })
    .filter(function (m) { return m.id; })
    .slice(0, 30);

  out.imageModels = (Array.isArray(c.imageModels) ? c.imageModels : [])
    .map(function (m) {
      const sizes = (Array.isArray(m && m.sizes) ? m.sizes : []).map(String).filter(Boolean).slice(0, 12);
      const quals = (Array.isArray(m && m.qualities) ? m.qualities : []).map(String).filter(Boolean).slice(0, 8);
      return {
        id: String((m && m.id) || '').trim(),
        label: String((m && m.label) || (m && m.id) || '').trim(),
        sizes: sizes.length ? sizes : ['1024x1024'],
        qualities: quals.length ? quals : ['medium']
      };
    })
    .filter(function (m) { return m.id; })
    .slice(0, 12);

  const q = (c.quota && typeof c.quota === 'object') ? c.quota : {};
  const p = (q.points && typeof q.points === 'object') ? q.points : {};
  out.quota = {
    dailyImagePoints: clampInt(q.dailyImagePoints, 1, 100000, 60),
    dailyChats: clampInt(q.dailyChats, 0, 100000, 100),
    points: {
      low: clampInt(p.low, 1, 1000, 1),
      medium: clampInt(p.medium, 1, 1000, 2),
      high: clampInt(p.high, 1, 1000, 5)
    }
  };
  out.updatedAt = Number(c.updatedAt) || Date.now();
  return out;
}

async function getConfig(env) {
  const kv = kvOf(env);
  if (!kv) return normalizeConfig(DEF_CONFIG);
  const raw = await kv.get('config');
  if (!raw) return normalizeConfig(DEF_CONFIG);
  try { return normalizeConfig(JSON.parse(raw)); } catch (e) { return normalizeConfig(DEF_CONFIG); }
}

/* ---------------- 加解密与鉴权 ---------------- */

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return toHex(sig);
}

function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function cookieGet(req, name) {
  const raw = req.headers.get('cookie') || '';
  const parts = raw.split(';');
  for (const part of parts) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

async function isAdmin(req, env) {
  if (!env.ADMIN_KEY) return false;
  const v = cookieGet(req, COOKIE);
  if (!v) return false;
  const dot = v.indexOf('.');
  if (dot < 0) return false;
  const exp = v.slice(0, dot);
  const sig = v.slice(dot + 1);
  if (!/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  const expect = await hmac(env.ADMIN_KEY, 'adm:' + exp);
  return safeEq(sig, expect);
}

async function ipHash(req) {
  const ip = req.headers.get('cf-connecting-ip')
    || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'unknown';
  const d = await crypto.subtle.digest('SHA-256', enc.encode('ip:' + ip));
  return toHex(d).slice(0, 16);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function readQuota(env, hash) {
  const kv = kvOf(env);
  const key = 'q:' + today() + ':' + hash;
  const raw = await kv.get(key);
  if (!raw) return { key: key, data: { p: 0, c: 0 } };
  try { return { key: key, data: JSON.parse(raw) }; } catch (e) { return { key: key, data: { p: 0, c: 0 } }; }
}

async function writeQuota(env, key, data) {
  const kv = kvOf(env);
  await kv.put(key, JSON.stringify(data), { expirationTtl: 172800 });
}

function pointsFor(cfg, quality) {
  const p = cfg.quota.points;
  if (quality === 'low') return p.low;
  if (quality === 'high') return p.high;
  return p.medium;
}

/* ---------------- 上游请求 ---------------- */

function joinUrl(base, path) {
  return base.replace(/\/+$/, '') + path;
}

function safeBase(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '0.0.0.0' || h === '::1' || h === '[::1]') return false;
    if (h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
    return true;
  } catch (e) { return false; }
}

function sniffMime(b64) {
  if (b64.indexOf('iVBOR') === 0) return 'image/png';
  if (b64.indexOf('/9j/') === 0) return 'image/jpeg';
  if (b64.indexOf('UklGR') === 0) return 'image/webp';
  if (b64.indexOf('R0lGOD') === 0) return 'image/gif';
  return 'image/png';
}

function b64FromBuffer(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function toDataUrl(b64) {
  if (b64.indexOf('data:') === 0) return b64;
  return 'data:' + sniffMime(b64) + ';base64,' + b64;
}

async function extractImage(payload) {
  if (!payload || typeof payload !== 'object') return null;
  let item = null;
  if (Array.isArray(payload.data)) item = payload.data[0];
  else if (payload.data && typeof payload.data === 'object') item = payload.data;

  const b64 = item && (item.b64_json || item.b64 || item.image_base64);
  if (b64) return toDataUrl(String(b64));

  const url = (item && item.url) || payload.url;
  if (url) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) return null;
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 24 * 1024 * 1024) return null;
      const type = (r.headers.get('content-type') || 'image/png').split(';')[0];
      return 'data:' + type + ';base64,' + b64FromBuffer(buf);
    } catch (e) { return null; }
  }

  if (typeof payload.image === 'string') return toDataUrl(payload.image);
  return null;
}

function upstreamError(payload, status) {
  if (payload && payload.error) {
    if (typeof payload.error === 'string') return payload.error;
    if (payload.error.message) return payload.error.message;
  }
  if (payload && payload.message) return String(payload.message);
  return '上游返回 ' + status;
}

/* ---------------- 接口实现 ---------------- */

async function handleChat(req, env) {
  if (!kvOf(env)) return json({ error: '服务端未绑定 KV 命名空间（变量名需为 KV）' }, 500);
  const cfg = await getConfig(env);
  if (!cfg.apiKey) return json({ error: '管理员尚未配置 API Key' }, 503);

  const body = await req.json().catch(function () { return null; });
  if (!body || !Array.isArray(body.messages)) return json({ error: '请求格式错误' }, 400);

  const model = String(body.model || '');
  if (!cfg.textModels.some(function (m) { return m.id === model; })) {
    return json({ error: '该模型未被管理员启用' }, 400);
  }

  const messages = body.messages
    .filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'; })
    .slice(-30)
    .map(function (m) { return { role: m.role, content: m.content.slice(0, 8000) }; });
  if (!messages.length) return json({ error: '没有可发送的消息' }, 400);

  const hash = await ipHash(req);
  const q = await readQuota(env, hash);
  if (cfg.quota.dailyChats > 0 && q.data.c >= cfg.quota.dailyChats) {
    return json({ error: '今日对话条数已用完（' + q.data.c + '/' + cfg.quota.dailyChats + '）' }, 429);
  }
  q.data.c += 1;
  await writeQuota(env, q.key, q.data);

  let upstream;
  try {
    upstream = await fetch(joinUrl(cfg.baseUrl, '/chat/completions'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + cfg.apiKey
      },
      body: JSON.stringify({ model: model, messages: messages, stream: true })
    });
  } catch (e) {
    return json({ error: '无法连接上游：' + e.message }, 502);
  }

  if (!upstream.ok) {
    const text = await upstream.text();
    return json({ error: '上游错误：' + text.slice(0, 400) }, upstream.status);
  }

  const ct = upstream.headers.get('content-type') || '';
  if (ct.indexOf('text/event-stream') < 0) {
    const text = await upstream.text();
    return json({ error: '上游未返回流式响应：' + text.slice(0, 300) }, 502);
  }

  return new Response(upstream.body, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      'x-accel-buffering': 'no'
    }
  });
}

async function handleImage(req, env) {
  if (!kvOf(env)) return json({ error: '服务端未绑定 KV 命名空间（变量名需为 KV）' }, 500);
  const cfg = await getConfig(env);
  if (!cfg.apiKey) return json({ error: '管理员尚未配置 API Key' }, 503);

  const body = await req.json().catch(function () { return null; });
  if (!body) return json({ error: '请求格式错误' }, 400);

  const model = cfg.imageModels.find(function (m) { return m.id === body.model; });
  if (!model) return json({ error: '该生图模型未启用' }, 400);

  const prompt = String(body.prompt || '').trim().slice(0, 4000);
  if (!prompt) return json({ error: '提示词不能为空' }, 400);

  const size = model.sizes.indexOf(body.size) >= 0 ? body.size : model.sizes[0];
  const quality = model.qualities.indexOf(body.quality) >= 0 ? body.quality : model.qualities[0];

  const hash = await ipHash(req);
  const cost = pointsFor(cfg, quality);
  const q = await readQuota(env, hash);
  if (q.data.p + cost > cfg.quota.dailyImagePoints) {
    return json({ error: '今日生图额度不足（已用 ' + q.data.p + ' / ' + cfg.quota.dailyImagePoints + ' 点，本次需 ' + cost + ' 点）' }, 429);
  }
  q.data.p += cost;
  await writeQuota(env, q.key, q.data);

  const payload = { model: model.id, prompt: prompt, size: size, quality: quality, n: 1 };

  let image = null;
  let errText = '';
  try {
    const res = await fetch(joinUrl(cfg.baseUrl, '/images/generations'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + cfg.apiKey
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(240000)
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok) errText = upstreamError(data, res.status);
    else image = await extractImage(data);
    if (!res.ok) errText += ' (HTTP ' + res.status + ')';
  } catch (e) {
    errText = '请求上游失败：' + e.message;
  }

  if (!image) {
    q.data.p -= cost;
    await writeQuota(env, q.key, q.data);
    return json({ error: errText || '上游未返回图片' }, 502);
  }

  return json({ image: image, usage: { used: q.data.p, limit: cfg.quota.dailyImagePoints } });
}

async function handleEdit(req, env) {
  if (!kvOf(env)) return json({ error: '服务端未绑定 KV 命名空间（变量名需为 KV）' }, 500);
  const cfg = await getConfig(env);
  if (!cfg.apiKey) return json({ error: '管理员尚未配置 API Key' }, 503);

  let form;
  try { form = await req.formData(); } catch (e) { return json({ error: '上传数据解析失败' }, 400); }

  const model = cfg.imageModels.find(function (m) { return m.id === form.get('model'); });
  if (!model) return json({ error: '该生图模型未启用' }, 400);

  const prompt = String(form.get('prompt') || '').trim().slice(0, 4000);
  if (!prompt) return json({ error: '提示词不能为空' }, 400);

  const file = form.get('image');
  if (!file || typeof file === 'string') return json({ error: '缺少原图' }, 400);
  if (file.size > 20 * 1024 * 1024) return json({ error: '图片过大（上限 20MB）' }, 413);

  const size = model.sizes.indexOf(String(form.get('size') || '')) >= 0 ? String(form.get('size')) : model.sizes[0];
  const quality = model.qualities.indexOf(String(form.get('quality') || '')) >= 0 ? String(form.get('quality')) : model.qualities[0];

  const hash = await ipHash(req);
  const cost = pointsFor(cfg, quality);
  const q = await readQuota(env, hash);
  if (q.data.p + cost > cfg.quota.dailyImagePoints) {
    return json({ error: '今日生图额度不足（已用 ' + q.data.p + ' / ' + cfg.quota.dailyImagePoints + ' 点）' }, 429);
  }
  q.data.p += cost;
  await writeQuota(env, q.key, q.data);

  const fd = new FormData();
  fd.append('model', model.id);
  fd.append('prompt', prompt);
  fd.append('size', size);
  fd.append('quality', quality);
  fd.append('n', '1');
  const ext = (file.type || '').indexOf('jpeg') >= 0 ? 'jpg' : (file.type || '').indexOf('webp') >= 0 ? 'webp' : 'png';
  fd.append('image', file, 'source.' + ext);

  let image = null;
  let errText = '';
  try {
    const res = await fetch(joinUrl(cfg.baseUrl, '/images/edits'), {
      method: 'POST',
      headers: { authorization: 'Bearer ' + cfg.apiKey },
      body: fd,
      signal: AbortSignal.timeout(240000)
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok) errText = upstreamError(data, res.status) + ' (HTTP ' + res.status + ')';
    else image = await extractImage(data);
  } catch (e) {
    errText = '请求上游失败：' + e.message;
  }

  if (!image) {
    q.data.p -= cost;
    await writeQuota(env, q.key, q.data);
    return json({ error: errText || '上游未返回图片' }, 502);
  }

  return json({ image: image, usage: { used: q.data.p, limit: cfg.quota.dailyImagePoints } });
}

async function handleUsage(req, env) {
  const cfg = await getConfig(env);
  const kv = kvOf(env);
  if (!kv) return json({ points: { remaining: 0, limit: 0 }, chats: { remaining: 0, limit: 0 } });
  const hash = await ipHash(req);
  const q = await readQuota(env, hash);
  return json({
    points: {
      used: q.data.p,
      limit: cfg.quota.dailyImagePoints,
      remaining: Math.max(0, cfg.quota.dailyImagePoints - q.data.p)
    },
    chats: {
      used: q.data.c,
      limit: cfg.quota.dailyChats,
      remaining: cfg.quota.dailyChats > 0 ? Math.max(0, cfg.quota.dailyChats - q.data.c) : 9999
    }
  });
}

async function handlePublicConfig(env) {
  const cfg = await getConfig(env);
  return json({
    ready: !!cfg.apiKey,
    textModels: cfg.textModels,
    imageModels: cfg.imageModels,
    quota: { dailyImagePoints: cfg.quota.dailyImagePoints, points: cfg.quota.points }
  });
}

async function handleLogin(req, env) {
  if (!env.ADMIN_KEY) return json({ error: '服务端未配置 ADMIN_KEY 变量' }, 500);

  const kv = kvOf(env);
  const hash = await ipHash(req);
  const lockKey = 'lf:' + hash;
  let fails = 0;
  if (kv) {
    fails = parseInt(await kv.get(lockKey), 10) || 0;
    if (fails >= 8) return json({ error: '尝试次数过多，请 15 分钟后再试' }, 429);
  }

  const body = await req.json().catch(function () { return null; });
  const key = body && typeof body.key === 'string' ? body.key : '';

  if (!safeEq(key, env.ADMIN_KEY)) {
    if (kv) await kv.put(lockKey, String(fails + 1), { expirationTtl: 900 });
    return json({ error: '管理密钥错误' }, 401);
  }

  if (kv) await kv.delete(lockKey);

  const exp = Date.now() + SESSION_TTL;
  const sig = await hmac(env.ADMIN_KEY, 'adm:' + exp);
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  const cookie = COOKIE + '=' + encodeURIComponent(exp + '.' + sig)
    + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + Math.floor(SESSION_TTL / 1000) + secure;

  return json({ ok: true }, 200, { 'set-cookie': cookie });
}

async function handleLogout(req) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return json({ ok: true }, 200, { 'set-cookie': COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + secure });
}

async function handleAdminConfig(req, env) {
  const kv = kvOf(env);
  if (!kv) return json({ error: '服务端未绑定 KV 命名空间（变量名 KV）' }, 500);

  if (req.method === 'GET') {
    const cfg = await getConfig(env);
    const out = Object.assign({}, cfg, { apiKey: '', hasApiKey: !!cfg.apiKey });
    return json(out);
  }

  const body = await req.json().catch(function () { return null; });
  if (!body) return json({ error: '请求格式错误' }, 400);

  const old = await getConfig(env);
  const next = normalizeConfig(body);
  if (!next.baseUrl || !safeBase(next.baseUrl)) {
    return json({ error: 'Base URL 不合法（需为 http/https 公网地址）' }, 400);
  }
  if (!next.imageModels.length) return json({ error: '至少需要一个生图模型' }, 400);

  next.apiKey = (typeof body.apiKey === 'string' && body.apiKey.trim()) ? body.apiKey.trim() : old.apiKey;
  next.updatedAt = Date.now();

  await kv.put('config', JSON.stringify(next));

  const out = Object.assign({}, next, { apiKey: '', hasApiKey: !!next.apiKey });
  return json({ ok: true, config: out });
}

async function handleAdminTest(env) {
  const cfg = await getConfig(env);
  if (!cfg.apiKey) return json({ error: '尚未配置 API Key' }, 400);
  try {
    const res = await fetch(joinUrl(cfg.baseUrl, '/models'), {
      headers: { authorization: 'Bearer ' + cfg.apiKey },
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) {
      return json({ error: '上游返回 ' + res.status + '（部分网关不提供 /models，可忽略）' }, 200);
    }
    const data = await res.json().catch(function () { return null; });
    const list = (data && Array.isArray(data.data)) ? data.data.map(function (m) { return m.id; }) : [];
    return json({ ok: true, detail: '连通正常，可用模型 ' + list.length + ' 个：' + list.slice(0, 12).join('、') });
  } catch (e) {
    return json({ error: '连接失败：' + e.message }, 200);
  }
}

/* ---------------- 路由 ---------------- */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/' && request.method === 'GET') return html(APP_PAGE);
    if (path === '/admin' && request.method === 'GET') return html(ADMIN_PAGE);

    if (path === '/api/health') {
      const kv = kvOf(env);
      return json({ ok: true, kv: !!kv, adminKey: !!env.ADMIN_KEY });
    }

    if (path === '/api/config' && request.method === 'GET') return handlePublicConfig(env);
    if (path === '/api/usage' && request.method === 'GET') return handleUsage(request, env);
    if (path === '/api/chat' && request.method === 'POST') return handleChat(request, env);
    if (path === '/api/image' && request.method === 'POST') return handleImage(request, env);
    if (path === '/api/edit' && request.method === 'POST') return handleEdit(request, env);

    if (path === '/api/admin/login' && request.method === 'POST') return handleLogin(request, env);
    if (path === '/api/admin/logout' && request.method === 'POST') return handleLogout(request);

    if (path.startsWith('/api/admin/')) {
      if (!(await isAdmin(request, env))) return json({ error: '未登录或登录已过期' }, 401);
      if (path === '/api/admin/config') return handleAdminConfig(request, env);
      if (path === '/api/admin/test' && request.method === 'POST') return handleAdminTest(env);
    }

    if (path.startsWith('/api/')) return json({ error: '接口不存在' }, 404);

    return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
};
