'use strict';

// Share the portfolio's theme preference and respect system settings by default.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'rj-portfolio-theme';
  let preference = null;
  try { preference = localStorage.getItem(key); } catch {}
  const header = document.querySelector('header');
  const github = header.querySelector(':scope > a:last-child');
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  header.append(actions);
  actions.append(github);
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'theme-toggle'; toggle.id = 'theme-toggle';
  actions.append(toggle);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  const apply = () => {
    const dark = preference === 'dark' || (preference !== 'light' && system.matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    toggle.textContent = dark ? '☀ Light' : '◐ Dark';
    toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    toggle.setAttribute('aria-pressed', String(dark));
    meta.content = dark ? '#0c1323' : '#f4f6fa';
  };
  toggle.onclick = () => {
    preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, preference); } catch {}
    apply();
  };
  system.addEventListener('change', apply);
  window.addEventListener('storage', e => { if (e.key === key) { preference = e.newValue; apply(); } });
  apply();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('theme-ready')));
})();
const $ = selector => document.querySelector(selector);
const form = $('form'), result = $('#result'), tools = $('#tools');
const orders = base === 'orders', routing = base === 'routing';
if (orders) {
  for (const input of form.querySelectorAll('input[type=number]')) input.inputMode = 'decimal';
  form.elements.order_id.autocapitalize = 'off';
  form.elements.order_id.spellcheck = false;
}
const endpoint = orders ? '/webhook/orders' : routing ? '/enquiries' : '/ask';
const money = paise => '₹' + (paise / 100).toFixed(2);
const uid = () => 'RJ-' + crypto.randomUUID().slice(0, 8).toUpperCase();
const pretty = s => s.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
const runs = [];
let busy = false;

function add(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function action(parent, label, handler) {
  const button = add(parent, 'button', label);
  button.type = 'button';
  button.onclick = handler;
  return button;
}
function show(title, message) {
  result.replaceChildren();
  tools.replaceChildren();
  add(result, 'h2', title);
  add(result, 'p', message);
}
function metric(label, value) {
  const line = add(result, 'div', '');
  line.className = 'metric';
  add(line, 'span', label);
  add(line, 'strong', value);
}
function reset() {
  show('Try a sample', 'Choose a sample or edit the input, then run the check when Python is ready.');
}
const samples = orders ? {
  'Overcharge':[500,40], 'Correct fee':[499,40], 'Undercharge':[350,0], 'Cancelled':[250,40,'cancelled']
} : routing ? {
  Tracking:'Please track my order', Pricing:'What is the price of a scarf?',
  'Mixed request':'I want a refund and a bulk discount', Other:'Please update my email address'
} : {
  'Delivery fee':'What is the delivery fee?', 'Total price':'What is the total price of 1 indigo scarf and 1 canvas tote?',
  'Scarf care':'How do I wash my scarf?', Unsupported:'Is there a warranty?'
};
function selectSample(value) {
  if (orders) {
    const fields = form.elements;
    fields.order_id.value = uid();
    fields.subtotal.value = value[0];
    fields.delivery.value = value[1];
    fields.status.value = value[2] || 'paid';
  } else form.querySelector('textarea').value = value;
  reset();
}
for (const [label, value] of Object.entries(samples)) {
  action($('#examples'), label, () => {
    selectSample(value);
    if (state.dataset.ready) form.requestSubmit();
  });
}
selectSample(Object.values(samples)[0]);
if (orders) $('#fresh').onclick = () => { form.elements.order_id.value = uid(); reset(); };
form.oninput = reset;

function historyView() {
  const list = $('#history');
  list.replaceChildren();
  if (!runs.length) add(list, 'p', 'Your last 50 checks will appear here.');
  $('#clear').disabled = $('#export').disabled = !runs.length || busy;
  for (const run of runs) {
    const row = add(list,'div','');
    row.className = 'row';
    const {input, label} = run;
    add(row, 'span', input.order_id || input.message || input.question);
    add(row, 'strong', run.review || label);
    const view = action(row,'View', () => {
      render(run);
      result.scrollIntoView({block:'nearest'});
    });
    view.disabled = busy;
  }
}
$('#clear').onclick = () => {
  runs.length = 0;
  reset();
  panel.textContent = 'History cleared. Run a sample to inspect its response.';
  historyView();
};
$('#export').onclick = () => {
  const link = document.createElement('a');
  link.download = base + '-history.json';
  link.href = URL.createObjectURL(new Blob([JSON.stringify(runs,null,2)], {type:'application/json'}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),10000);
};
historyView();

function render(run) {
  const {input, output, code} = run;
  panel.textContent = 'POST ' + endpoint + ' · HTTP ' + code + '\n' + JSON.stringify({input,output},null,2);
  const subject = input.order_id || input.message || input.question;
  if (code >= 400) {
    run.label = code === 409 ? 'Conflicting order' : 'Request rejected';
    show(run.label, code === 409 ? 'This ID already has different details. Generate a new ID or restore the original amounts.' : 'Check your input and try again.');
  } else if (orders) {
    run.label = output.duplicate ? 'Duplicate ignored' : output.decision === 'review' ? 'Review required' : 'Verified';
    const diff = output.difference_paise;
    show(run.label, diff ? (diff > 0 ? 'Overcharged by ' : 'Undercharged by ') + money(Math.abs(diff)) : 'Correct delivery fee.');
    metric('Basket · ' + input.status, money(input.subtotal_paise));
    metric('Expected fee', money(output.expected_paise));
    metric('Charged fee', money(input.delivery_paise));
    add(result,'p',output.duplicate ? 'No new record was created.' : 'Submit unchanged details again to test duplicate detection.');
  } else if (routing) {
    run.label = pretty(output.queue);
    show(run.label, pretty(output.reason) + ' · Similarity scores are relative matches, not probabilities.');
    for (const [queue,score] of Object.entries(output.similarity).sort((a,b)=>b[1]-a[1])) {
      metric(pretty(queue),score.toFixed(3));
      const bar = add(result,'progress','');
      bar.value = score;
      bar.setAttribute('aria-label',queue + ' similarity');
    }
    const label = add(tools,'label','Reply for review');
    const draft = add(label,'textarea','');
    draft.rows = 3;
    draft.value = run.draft ?? output.draft ?? '';
    draft.placeholder = 'No automatic reply. Write a draft for review.';
    const note = add(tools,'p','');
    const decide = value => {
      run.review = value;
      run.draft = draft.value;
      note.textContent = value + ' · Nothing sent';
      historyView();
    };
    const approve = action(tools,'Approve draft',()=>decide('Approved'));
    action(tools,'Escalate',()=>decide('Escalated'));
    approve.disabled = !draft.value.trim();
    draft.oninput = () => { approve.disabled = !draft.value.trim(); decide('Edited'); };
    if (run.review) note.textContent = run.review + ' · Nothing sent';
  } else {
    const source = output.source;
    run.label = source ? source.title : 'Ask support';
    show(run.label,output.answer);
    if (source) {
      for (const line of output.breakdown || []) add(result, 'p', line);
      metric('Handbook reference',source.id);
      if (source.passage !== output.answer) add(result,'p',source.passage);
      for (const ref of source.ids || [source.id]) action(tools,source.ids ? 'View ' + ref : 'View source',()=> {
        $('#book').open = true;
        $('#search').value = ref;
        $('#search').dispatchEvent(new Event('input'));
        $('#book').scrollIntoView({block:'nearest'});
      });
    } else add(result,'p','No clear match. Browse the handbook or ask a more specific question.');
  }
  result.prepend(Object.assign(document.createElement('p'),{textContent:subject}));
}

function syncControls() {
  for (const control of form.elements) control.disabled = busy;
  $('#submit').disabled = busy || !state.dataset.ready;
  if (orders) $('#batch').disabled = $('#submit').disabled;
  historyView();
}
new MutationObserver(syncControls).observe(state,{attributes:true});
syncControls();
async function execute(inputs) {
  if (busy || !state.dataset.ready) return;
  busy = true;
  syncControls();
  const batch = [];
  try {
    for (const input of inputs) {
      show('Checking…', 'Request ' + (batch.length+1) + ' of ' + inputs.length);
      const response = await requestAPI(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
      const run = {time:new Date().toISOString(),input,code:response.status,output:await response.json()};
      render(run);
      runs.unshift(run);
      if (runs.length > 50) runs.pop();
      batch.push(run);
    }
    if (batch.length > 1) {
      const unique = batch.filter(r=>r.code < 400 && !r.output.duplicate);
      show('Batch audit', 'Six sample requests, including a repeat and a conflicting order. View individual checks below.');
      metric('Verified',unique.filter(r=>r.output.decision!=='review').length);
      metric('Need review',unique.filter(r=>r.output.decision==='review').length);
      metric('Duplicates',batch.filter(r=>r.output.duplicate).length);
      metric('Conflicts',batch.filter(r=>r.code===409).length);
      metric('Other errors',batch.filter(r=>r.code>=400 && r.code!==409).length);
      metric('Total absolute discrepancy',money(unique.reduce((sum,r)=>sum+Math.abs(r.output.difference_paise),0)));
    }
  } catch (error) {
    show('Check interrupted', 'Completed ' + batch.length + ' requests. Reload the demo and retry.');
    panel.textContent = 'No response for the interrupted request.';
  } finally {
    busy = false;
    syncControls();
    result.classList.remove('result-arrive');
    requestAnimationFrame(() => result.classList.add('result-arrive'));
    if (matchMedia('(max-width: 780px)').matches) {
      const bounds = result.getBoundingClientRect();
      if (bounds.top < 0 || bounds.top > innerHeight * .72) {
        result.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
    }
  }
}
form.onsubmit = event => {
  event.preventDefault();
  if (!orders) {
    const text = form.querySelector('textarea').value.trim();
    if (!text) return show('Enter some text','Choose a sample or type a message.');
    return execute([routing ? {message:text} : {question:text}]);
  }
  const v = Object.fromEntries(new FormData(form));
  execute([{order_id:v.order_id,status:v.status,subtotal_paise:Math.round(v.subtotal*100),delivery_paise:Math.round(v.delivery*100)}]);
};
if (orders) $('#batch').onclick = () => {
  const items = Object.values(samples).map(([total,fee,status='paid'])=>({
    order_id:uid(), status, subtotal_paise:total*100, delivery_paise:fee*100
  }));
  execute([...items,items[0],{...items[0],delivery_paise:0}]);
};

async function handbook() {
  const entries = $('#entries'), search = $('#search');
  add(entries,'p','Loading handbook…');
  try {
    const response = await fetch('shop.txt');
    if (!response.ok) throw Error();
    const docs = (await response.text()).split('## ').slice(1).map(section=>{
      const [title,keywords,...lines] = section.trim().split('\n');
      return {title,text:lines.join(' '),index:section.toLowerCase()};
    });
    search.oninput = () => {
      entries.replaceChildren();
      for (const doc of docs.filter(item=>item.index.includes(search.value.trim().toLowerCase()))) {
        add(entries,'h3',doc.title);
        add(entries,'p',doc.text);
      }
      if (!entries.childElementCount) add(entries,'p','No results. Try “delivery” or “returns”.');
    };
    search.oninput();
  } catch { entries.textContent = 'Could not load the handbook. Reload to retry.'; }
}
if (base === 'assistant') handbook();

// Approved business workspace upgrade; preserves original API routes and demo.
(() => {
'use strict';
const originalGrid=document.querySelector('main > .grid');if(!originalGrid)return;
const style=document.createElement('style');style.textContent="#business-workspace{--ink:#17243b;--muted:#5e6f87;--line:#dce3ee;--surface:#fff;--sub:#f5f7fb;--blue:#2f51df;--green:#16704a;--amber:#a26013;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:clamp(16px,3vw,30px);margin:22px 0 36px;box-shadow:0 14px 45px #13233a0a;font:14px/1.5 system-ui,sans-serif;min-width:0}\n#business-workspace *{box-sizing:border-box}\n#business-workspace h2{font-size:clamp(24px,4vw,35px);letter-spacing:-.05em;line-height:1.13;margin:4px 0 8px;color:var(--ink)}#business-workspace h3{font-size:15px;margin:0 0 12px;color:var(--ink)}#business-workspace p{margin:6px 0;color:var(--muted)}#business-workspace .rw-kicker{font-size:11px;text-transform:uppercase;letter-spacing:.13em;font-weight:800;color:var(--blue)}#business-workspace .rw-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px}#business-workspace .rw-pill{display:inline-block;color:var(--green);background:#e9f8ef;border-radius:99px;font-weight:700;font-size:11px;padding:5px 10px}#business-workspace .rw-metrics,#business-workspace .rw-workflow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:14px 0}\n#business-workspace .rw-metric,#business-workspace .rw-panel{background:var(--sub);border:1px solid var(--line);padding:15px;border-radius:13px;min-width:0}#business-workspace .rw-metric strong{font-size:28px;display:block;letter-spacing:-.05em;color:var(--ink)}#business-workspace .rw-metric span{font-size:12px;color:var(--muted)}#business-workspace .rw-cols{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px;margin:14px 0}\n#business-workspace button,#business-workspace .rw-link{font:600 13px/1.35 system-ui,sans-serif;cursor:pointer;border:1px solid var(--line);border-radius:8px;padding:9px 12px;background:var(--surface);color:var(--ink);text-decoration:none;white-space:normal;margin:0;min-height:38px;box-shadow:none;display:inline-block;width:auto;text-align:center}\n#business-workspace button:hover,#business-workspace .rw-link:hover{border-color:var(--blue);color:var(--blue)}#business-workspace button:focus-visible,#business-workspace input:focus-visible,#business-workspace textarea:focus-visible,#business-workspace select:focus-visible{outline:2px solid var(--blue);outline-offset:2px}#business-workspace .rw-primary{background:var(--blue);border-color:var(--blue);color:white}#business-workspace .rw-primary:hover{background:#193bc2;color:white}#business-workspace .rw-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0}\n#business-workspace input,#business-workspace textarea,#business-workspace select{color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:10px;font:inherit;width:100%;max-width:100%;min-width:0;margin:4px 0 10px}#business-workspace textarea{resize:vertical;min-height:76px}#business-workspace label{display:block;font-size:12px;font-weight:650;color:var(--muted);margin:0}#business-workspace .rw-flow{text-align:left;display:flex;flex-direction:column;gap:4px;min-height:65px}#business-workspace .rw-flow[data-active=\"true\"]{border-color:var(--blue);background:#edf1ff;color:#243fba}#business-workspace .rw-flow span{font-size:10px;color:var(--muted)}#business-workspace .rw-note{font-size:12px;color:var(--muted);min-height:20px}\n#business-workspace .rw-table{overflow:auto;margin-top:12px}#business-workspace table{border-collapse:collapse;width:100%;font-size:12px;min-width:620px;background:var(--surface)}#business-workspace th,#business-workspace td{text-align:left;padding:10px;border-bottom:1px solid var(--line);white-space:nowrap;color:var(--ink)}#business-workspace td select{margin:0;padding:6px;min-width:100px}#business-workspace .rw-good{color:var(--green);font-weight:700}#business-workspace .rw-warn{color:var(--amber);font-weight:700}\n#business-workspace details{border:1px solid var(--line);padding:12px;border-radius:10px;background:var(--sub);margin:12px 0}#business-workspace summary{cursor:pointer;font-weight:650}#business-workspace pre{overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;color:var(--ink);font-size:11px;background:var(--surface);padding:12px;border-radius:8px}\n#business-workspace .rw-ticket{background:var(--surface);border:1px solid var(--line);border-radius:10px;margin:10px 0;padding:12px;overflow-wrap:anywhere}#business-workspace .rw-ticket strong{color:var(--ink)}#business-workspace .rw-bar{height:7px;border-radius:9px;background:var(--line);margin:5px 0 12px;overflow:hidden}#business-workspace .rw-bar i{display:block;height:100%;background:var(--blue);border-radius:9px}#business-workspace .rw-chat{min-height:250px;max-height:530px;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:12px;scroll-behavior:smooth}#business-workspace .rw-msg{max-width:91%;padding:11px 14px;border-radius:13px;background:var(--surface);border:1px solid var(--line);white-space:pre-wrap;overflow-wrap:anywhere}#business-workspace .rw-msg.user{align-self:flex-end;background:var(--blue);color:#fff;border-color:var(--blue)}#business-workspace .rw-source{font-size:11px;color:var(--blue);margin-top:7px;font-weight:650}\nhtml[data-theme=\"dark\"] #business-workspace{--surface:#17243a;--sub:#111c2e;--ink:#eaf0ff;--muted:#a6b6d0;--line:#30415c;--blue:#7993ff;--green:#57d19b;--amber:#ffca75}html[data-theme=\"dark\"] #business-workspace .rw-primary{background:#3659dc;color:white}html[data-theme=\"dark\"] #business-workspace .rw-pill{background:#193f35}html[data-theme=\"dark\"] #business-workspace .rw-flow[data-active=\"true\"]{background:#202e53;color:#bdcaff}\n@media(max-width:700px){#business-workspace .rw-cols{grid-template-columns:1fr}#business-workspace .rw-metrics,#business-workspace .rw-workflow{grid-template-columns:repeat(2,minmax(0,1fr))}#business-workspace .rw-head{align-items:flex-start}#business-workspace .rw-metric strong{font-size:24px}}\n";document.head.append(style);
const root=document.createElement('section');root.id='business-workspace';root.dataset.mode="assistant";originalGrid.id='original-demo';originalGrid.before(root);
const mode=root.dataset.mode;
const el=(tag,txt,cl)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cl)n.className=cl;return n};
const $=id=>root.querySelector('#rw-'+id);
const add=(p,...children)=>{children.forEach(c=>p.append(c));return p};
const button=(text,fn,cl='')=>{const b=el('button',text,cl);b.type='button';b.addEventListener('click',fn);return b};
const field=(id)=>$(id).value.trim();
const note=(text)=>{$('note').textContent=text};
const inspect=(input,output)=>{$('inspect').textContent=JSON.stringify({engine:'Browser-local workspace',request:input,response:output},null,2)};
const money=n=>'₹'+(n/100).toFixed(2);
const metric=(items)=>{$('metrics').replaceChildren(...items.map(([label,value])=>add(el('div',undefined,'rw-metric'),el('strong',String(value)),el('span',label))))};
const download=(filename,text)=>{const a=el('a');a.download=filename;a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
const title={orders:'Order operations',routing:'Customer support inbox',assistant:'Product knowledge assistant'}[mode];
const desc={orders:'Verify a delivery-fee batch, investigate discrepancies and export a review trail.',routing:'Triage enquiries, split intents, prepare personalized replies and review before approval.',assistant:'Ask about the fictional shop, compare products and find answers with source references.'}[mode];
root.innerHTML='<div class="rw-head"><div><div class="rw-kicker">Automation Lab / Business workspace</div><h2>'+title+'</h2><p>'+desc+'</p></div><div><span class="rw-pill">Instant local tools</span> <a class="rw-link" href="#original-demo">Original Python demo ↓</a></div></div><div class="rw-metrics" id="rw-metrics"></div><div class="rw-workflow" id="rw-flow"></div><p class="rw-note" id="rw-step"></p><div id="rw-content"></div><p class="rw-note" role="status" id="rw-note"></p><details><summary>Inspect workspace request and result</summary><pre id="rw-inspect">Run a scenario to inspect the actual local input and result.</pre></details><p class="rw-note">Fictional examples only. Workspace changes stay in this tab; they do not send emails, change real orders or modify the original Python demo.</p>';
const flow={orders:[['Import','Read and validate CSV rows.'],['Verify','Compare actual fees with the selected policy.'],['Review','Check mismatches, duplicates and decisions.'],['Export','Download the local audit trail.']],routing:[['Receive','Enter a fictional customer message.'],['Classify','Detect queue keywords and priority signals.'],['Draft','Build a separate safe reply for each detected intent.'],['Review','Edit, approve or escalate without sending.']],assistant:[['Ask','Enter a question or contextual follow-up.'],['Retrieve','Match question terms to handbook sections.'],['Cite','Display exact handbook text and source IDs.'],['Review','Escalate when there is insufficient evidence.']]}[mode];
flow.forEach(([label,explanation],i)=>{const b=button(label,()=>{[...$('flow').children].forEach(x=>x.dataset.active='false');b.dataset.active='true';$('step').textContent=explanation},'rw-flow');b.prepend(el('span','STEP '+(i+1)));$('flow').append(b);if(i===0)b.click()});
if(mode==='orders'){
$('content').innerHTML='<div class="rw-cols"><div class="rw-panel"><h3>Batch verification</h3><label>Upload CSV (up to 200 rows)<input id="rw-csv" type="file" accept=".csv,text/csv"></label><p class="rw-note">Columns: order_id, status, subtotal, delivery (amounts in ₹).</p><div class="rw-actions" id="rw-order-actions"></div></div><div class="rw-panel"><h3>Delivery policy simulator</h3><label>Free delivery threshold (₹)<input id="rw-threshold" type="number" min="0" max="1000000" step=".01" value="500"></label><label>Standard fee (₹)<input id="rw-fee" type="number" min="0" max="1000000" step=".01" value="40"></label><div class="rw-actions" id="rw-policy-actions"></div><p class="rw-note">Cancelled orders always have zero expected fee. Changes apply only to this workspace simulation.</p></div></div><div class="rw-panel"><h3>Review queue &amp; audit trail</h3><label>Filter by order ID or result<input id="rw-filter" placeholder="Search orders…"></label><div class="rw-table"><table><thead><tr><th>Order</th><th>Subtotal</th><th>Actual</th><th>Expected</th><th>Result</th><th>Decision</th></tr></thead><tbody id="rw-rows"></tbody></table></div></div>';
let input=[],results=[];
const sample=[['RJ-101','paid','350','40'],['RJ-102','paid','500','40'],['RJ-103','paid','850','0'],['RJ-104','cancelled','250','40'],['RJ-101','paid','350','40'],['RJ-105','paid','499','0']];
function render(){
metric([['Rows audited',results.length],['Verified',results.filter(x=>x.result==='Verified').length],['Needs review',results.filter(x=>x.decision==='Pending').length],['Fee discrepancy',money(results.reduce((n,x)=>n+(x.result==='Mismatch'?Math.abs(x.actual-x.expected):0),0))]]);
$('rows').replaceChildren();let q=field('filter').toLowerCase();results.filter(x=>(x.id+' '+x.result).toLowerCase().includes(q)).forEach(r=>{let tr=el('tr');[r.id,money(r.subtotal),money(r.actual),money(r.expected),r.result].forEach((v,i)=>tr.append(el('td',v,i===4?(r.result==='Verified'?'rw-good':'rw-warn'):'')));const td=el('td'),s=el('select');s.setAttribute('aria-label','Decision for '+r.id);['Pending','Approved','Rejected'].forEach(v=>{let o=el('option',v);o.value=v;s.append(o)});s.value=r.decision;s.onchange=()=>{r.decision=s.value;render();inspect(input,results)};td.append(s);tr.append(td);$('rows').append(tr)});
}
function verify(rows){const threshold=Number(field('threshold')),fee=Number(field('fee'));if(!field('threshold')||!field('fee')||!Number.isFinite(threshold)||!Number.isFinite(fee)||threshold<0||fee<0||threshold>1000000||fee>1000000){note('Enter a valid non-negative threshold and fee.');return}const parsed=[];const seen=new Map();for(const row of rows){const [id,status,subtotal,delivery]=row.map(String);if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(id)||!['paid','cancelled'].includes(status)||![subtotal,delivery].every(v=>/^\d+(\.\d{1,2})?$/.test(v)&&Number(v)<=1000000)){note('Invalid row for '+(id||'missing order ID')+'. Use paid/cancelled and valid rupee amounts.');return}const v=Math.round(Number(subtotal)*100),actual=Math.round(Number(delivery)*100),expected=status==='cancelled'||v>=Math.round(threshold*100)?0:Math.round(fee*100);const sig=[status,v,actual].join('|');const result=seen.has(id)?(seen.get(id)===sig?'Duplicate':'Conflict'):actual===expected?'Verified':'Mismatch';if(!seen.has(id))seen.set(id,sig);parsed.push({id,status,subtotal:v,actual,expected,result,decision:result==='Verified'?'Approved':'Pending'})}input=rows;results=parsed;render();inspect({policy:{threshold,fee},rows},results);note('Audited '+rows.length+' rows with the selected policy. Review decisions reset on re-audit.')}
function csv(text){const rows=[];let row=[],s='',quoted=false;for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){s+='"';i++}else quoted=!quoted}else if(!quoted&&c===','){row.push(s);s=''}else if(!quoted&&c==='\n'){row.push(s);rows.push(row);row=[];s=''}else if(c!=='\r')s+=c}if(quoted)throw Error('Unclosed CSV quote.');if(s||row.length){row.push(s);rows.push(row)}return rows.filter(r=>r.some(v=>v.trim())).map(r=>r.map(v=>v.trim()))}
$('csv').onchange=async()=>{try{let f=$('csv').files[0];if(!f)return;if(f.size>1000000)throw Error('File is too large.');const rows=csv((await f.text()).replace(/^\uFEFF/,''));const h=rows.shift();if(!h||h.join(',').toLowerCase()!=='order_id,status,subtotal,delivery'||!rows.length||rows.length>200||rows.some(r=>r.length!==4))throw Error('Use the listed four columns and 1–200 rows.');verify(rows)}catch(e){note(e.message)}};
add($('order-actions'),button('Run 6 sample orders',()=>verify(sample),'rw-primary'),button('CSV template',()=>download('orders-template.csv','order_id,status,subtotal,delivery\n'+sample.map(r=>r.join(',')).join('\n'))),button('Export audit CSV',()=>{if(!results.length)return note('Run a batch before exporting.');download('order-audit.csv','order_id,status,subtotal_paise,actual_paise,expected_paise,result,decision\n'+results.map(r=>Object.values(r).join(',')).join('\n'))}));add($('policy-actions'),button('Apply policy',()=>input.length?verify(input):note('Run a batch first.'),'rw-primary'),button('Reset policy',()=>{$('threshold').value=500;$('fee').value=40;if(input.length)verify(input)}));$('filter').oninput=render;verify(sample);
}
if(mode==='routing'){
$('content').innerHTML='<div class="rw-cols"><div class="rw-panel"><h3>New enquiry</h3><label>Customer name (optional)<input id="rw-name" maxlength="60" placeholder="e.g. Aanya"></label><label>Message<textarea id="rw-message" maxlength="2000" placeholder="Where is my order?"></textarea></label><div class="rw-actions" id="rw-route-actions"></div><p class="rw-note">Try realistic scenarios:</p><div class="rw-actions" id="rw-route-samples"></div></div><div class="rw-panel"><h3>Support analytics</h3><div id="rw-chart"></div></div></div><div class="rw-panel"><h3>Conversation history &amp; inbox</h3><label>Filter tickets<select id="rw-ticket-filter"><option>All</option><option>Pending</option><option>Approved</option><option>Escalated</option></select></label><div id="rw-tickets"></div></div>';
let tickets=[];
const queues=[['Sales',/\b(price|cost|buy|stock|available|purchase|product|discount|size|colour|color)\b/i,'Thanks for your interest. Please share the product name so we can confirm the details.'],['Delivery',/\b(deliver\w*|shipping|dispatch\w*|track\w*|arriv\w*|late|delay\w*|where is|not received)\b/i,'Please share your order reference so the delivery team can check the shipment status.'],['Returns',/\b(return\w*|refund\w*|exchange\w*|damag\w*|broken|defective)\b/i,'Please share your order reference and the reason for your return or refund request so the team can review it.']];
function render(){
metric([['Total enquiries',tickets.length],['Awaiting review',tickets.filter(t=>t.status==='Pending').length],['High priority',tickets.filter(t=>t.priority==='High').length],['Approved drafts',tickets.filter(t=>t.status==='Approved').length]]);
$('chart').replaceChildren();for(const [q] of queues){let n=tickets.filter(t=>t.intents.includes(q)).length;const bar=el('div',undefined,'rw-bar');const fill=el('i');fill.style.width=(tickets.length?n/tickets.length*100:0)+'%';bar.append(fill);add($('chart'),el('div',q+' · '+n),bar)}
$('tickets').replaceChildren();let filter=field('ticket-filter');const list=tickets.filter(t=>filter==='All'||t.status===filter);if(!list.length)$('tickets').append(el('p','No enquiries in this view.'));
list.forEach(t=>{const c=el('article',undefined,'rw-ticket');add(c,el('strong',t.id+' · '+(t.name||'Customer')),el('p',t.message),el('p',t.priority+' priority · '+t.intents.join(' + ')+' · '+t.status,t.priority==='High'?'rw-warn':'rw-note'));t.drafts.forEach(d=>{const l=el('label',d.queue+' draft');const a=el('textarea');a.value=d.text;a.maxLength=3000;a.oninput=()=>{d.text=a.value;t.status='Pending';inspect(t.message,t)};a.onblur=()=>render();l.append(a);c.append(l)});const actions=el('div',undefined,'rw-actions');for(const status of ['Approved','Escalated','Pending'])actions.append(button(status==='Approved'?'Approve draft':status==='Escalated'?'Escalate':'Reopen',()=>{t.status=status;render();inspect(t.message,t);note('Ticket '+t.id+' marked '+status.toLowerCase()+'. Nothing was sent.')},status==='Approved'?'rw-primary':''));c.append(actions);$('tickets').append(c)});
}
function triage(){const message=field('message'),name=field('name');if(!message)return note('Enter a customer message first.');const matches=queues.filter(([,re])=>re.test(message));const priority=/\b(urgent|asap|immediately|damag\w*|broken|fraud|charged twice|not received|overdue)\b/i.test(message)?'High':/\b(refund|late|delay\w*)\b/i.test(message)?'Medium':'Normal';const intents=matches.length?matches.map(q=>q[0]):['Manual review'];const greeting=name?'Hi '+name+', ':'Hello, ';const drafts=matches.length?matches.map(([queue,,text])=>({queue,text:greeting+text})):[{queue:'Manual review',text:greeting+'Thanks for contacting us. Could you share a little more detail so we can route your request to the right team?'}];const t={id:'ENQ-'+String(tickets.length+1).padStart(3,'0'),name,message,intents,priority,drafts,status:'Pending'};tickets.unshift(t);render();inspect({name,message},t);note('Created '+t.id+' · '+intents.length+' intent(s). Review every draft before use.');}
add($('route-actions'),button('Analyse enquiry',triage,'rw-primary'),button('Export history',()=>download('support-history.json',JSON.stringify(tickets,null,2))));[['Late delivery','My order is overdue and has not arrived.'],['Mixed request','What is the scarf price, and can I return my damaged tote?'],['Unclear message','Can someone help me?']].forEach(([label,msg])=>$('route-samples').append(button(label,()=>{$('message').value=msg;$('name').value='Aanya';triage()})));$('ticket-filter').onchange=render;render();
}
if(mode==='assistant'){
$('content').innerHTML='<div class="rw-cols"><div class="rw-panel"><h3>Handbook conversation</h3><div id="rw-chat" class="rw-chat" role="log" aria-live="polite"></div><label for="rw-question">Ask a question</label><input id="rw-question" maxlength="500" placeholder="Ask about returns, shipping or products…"><div class="rw-actions" id="rw-chat-actions"></div><div class="rw-actions" id="rw-prompts"></div></div><div class="rw-panel"><h3>Knowledge base</h3><p class="rw-note">Edit or upload the fictional shop handbook. Each section requires ## ID | Title, a keyword line and a factual answer.</p><label>Upload TXT or Markdown<input type="file" id="rw-kb-file" accept=".txt,.md,text/plain,text/markdown"></label><label>Handbook editor<textarea id="rw-kb" rows="12" spellcheck="false"></textarea></label><div class="rw-actions" id="rw-kb-actions"></div><div id="rw-docs"></div></div></div>';
let docs=[],original='',history=[],last=[];
const norm=t=>t.toLowerCase().replace(/[^a-z0-9₹\s]/g,' ').replace(/\s+/g,' ').trim();
const distance=(a,b)=>{let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next}return row[b.length]};
const synonyms={money:'price',costs:'price',charges:'fee',shippin:'shipping',parcel:'delivery',bag:'tote',bags:'tote',refunds:'refund',returns:'return',scarves:'scarf',damaged:'damage',deliver:'delivery',delivered:'delivery',wash:'washing',howmuch:'price',wapas:'return',kitna:'price',kab:'time',bharat:'india'};
const stop=new Set('a an the it is are was i my we you your in of for to and or can could do does did will would what how when where about tell me please this that much have has with also on be then'.split(' '));
function tokens(q,vocab=[]){return norm(q).split(' ').filter(w=>w&&!stop.has(w)).map(w=>{w=synonyms[w]||w;if(w.length>=5&&!vocab.includes(w)){let near=vocab.find(v=>v.length>=5&&Math.abs(v.length-w.length)<=1&&distance(v,w)===1);if(near)return near}return w})}
function parse(text){const regex=/^##\s+([A-Z][A-Z0-9-]{0,15})\s*\|\s*(.+)\s*$/gm;let matches=[...text.matchAll(regex)];if(!matches.length||matches.length>60)throw Error('Use 1–60 sections in the indicated format.');const ids=new Set();return matches.map((m,i)=>{const body=text.slice(m.index+m[0].length,matches[i+1]?.index??text.length).trim().split('\n').map(x=>x.trim()).filter(Boolean);if(ids.has(m[1])||body.length<2)throw Error('Duplicate ID or missing keywords/answer in '+m[1]+'.');ids.add(m[1]);return {id:m[1],title:m[2].trim(),keywords:body[0],answer:body.slice(1).join('\n')}})}
function ui(){metric([['Knowledge sections',docs.length],['Questions asked',history.length],['Source-backed',history.filter(x=>x.sources.length).length],['Needs review',history.filter(x=>!x.sources.length).length]]);$('docs').replaceChildren(...docs.map(d=>el('p',d.id+' · '+d.title,'rw-note')))}
function msg(who,text,sources=[]){let node=el('div',text,'rw-msg '+who);if(sources.length)node.append(el('div','Sources: '+sources.map(d=>d.id+' · '+d.title).join(' | '),'rw-source'));$('chat').append(node);$('chat').scrollTop=$('chat').scrollHeight}
function ask(){let q=field('question');if(!q)return note('Ask a handbook question first.');if(!docs.length)return note('Load and validate a handbook first.');$('question').value='';msg('user',q);let vocab=[...new Set(docs.flatMap(d=>tokens(d.title+' '+d.keywords)))];let ts=tokens(q,vocab),qs=norm(q);let candidate=docs.map(d=>{let dt=tokens(d.title+' '+d.keywords,vocab),title=tokens(d.title,vocab);let hits=ts.filter(x=>dt.includes(x)),score=hits.reduce((n,x)=>n+1+(title.includes(x)?1:0)+(docs.filter(doc=>tokens(doc.title+' '+doc.keywords).includes(x)).length===1?1:0),0);return {d,score,hits}}).sort((a,b)=>b.score-a.score);let sources=[];let answer='';
const follow=/\b(it|that|those|them|its|same|they)\b/.test(qs)||/^(and|also|what about|how about)\b/.test(qs);
let productDocs=docs.filter(d=>/\b(scarf|tote)\b/i.test(d.title)&&! /care/i.test(d.title));
const budget=qs.match(/(?:under|below|within|budget|less than|max)\s*₹?\s*(\d+)/);
if(budget&&/\b(product|recommend|buy|bag|tote|scarf|option|budget|gift)\b/.test(qs)){sources=productDocs.filter(d=>{let p=d.answer.match(/₹\s*(\d+)/);return p&&Number(p[1])<=Number(budget[1])});answer=sources.length?'Within that item-price budget (delivery not included):\n'+sources.map(d=>d.answer).join('\n\n'):'No matching product price is documented within that budget. Ask the shop to confirm other options.'}
else if(/\b(compare|both|recommend)\b/.test(qs)&&productDocs.length&&/\b(scarf|tote|product|bag|gift|both|recommend)\b/.test(qs)){sources=productDocs;answer='Documented product options:\n'+sources.map(d=>d.answer).join('\n\n')}
else{let top=candidate[0];if(top&&top.score>=2){sources=[top.d];if(/\b(and|also|plus|both)\b|\?\s*\w/.test(qs))for(const c of candidate.slice(1)){if(c.score>=2&&c.hits.some(h=>!top.hits.includes(h))&&sources.length<3)sources.push(c.d)}if(follow&&last.length&&ts.some(t=>['price','material','washing','care','fabric','time'].includes(t))){const topic=last.map(d=>d.title.toLowerCase().match(/scarf|tote|delivery|return/)?.[0]).filter(Boolean);const related=candidate.filter(c=>topic.some(t=>c.d.title.toLowerCase().includes(t))&&c.score>=2);if(related.length)sources=[related[0].d]}answer=sources.map(d=>d.answer).join('\n\n')}else if(follow&&last.length&&/\b(it|that|those|same|them)\b/.test(qs)&&/\b(details|explain|again|more)\b/.test(qs)){sources=last;answer=sources.map(d=>d.answer).join('\n\n')}else if(/^(hi|hello|hey|thanks|thank you)$/.test(qs)){answer='Hello! I can help with documented shipping, returns, product details and comparisons.'}else answer='I couldn’t find a sufficiently clear answer in the current handbook. Please clarify your question or contact support. I won’t invent a policy.'}
msg('assistant',answer,sources);history.push({question:q,answer,sources:sources.map(d=>d.id)});if(sources.length)last=sources;ui();inspect({question:q,context:last.map(d=>d.id)},{answer,sources:sources.map(d=>d.id)});note(sources.length?'Answered using '+sources.length+' handbook source(s).':'No source-backed policy answer returned.')}
function apply(text){try{const newDocs=parse(text);docs=newDocs;last=[];history=[];$('chat').replaceChildren();msg('assistant','Hello! Ask me a question about the loaded shop handbook. I show the source of every policy answer.');ui();note('Loaded '+docs.length+' validated sections for this session.')}catch(e){note(e.message)}}
$('question').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ask()}});add($('chat-actions'),button('Ask',ask,'rw-primary'),button('Clear conversation',()=>{history=[];last=[];$('chat').replaceChildren();msg('assistant','Ready for a new conversation.');ui()}));['Compare the scarf and tote','What are delivery charges and returns?','Recommend a product under ₹500','How do I wash the scarf?'].forEach(q=>$('prompts').append(button(q,()=>{$('question').value=q;ask()})));
add($('kb-actions'),button('Validate & apply',()=>apply($('kb').value),'rw-primary'),button('Reset original',()=>{if(original){$('kb').value=original;apply(original)}}));$('kb-file').onchange=async()=>{try{let f=$('kb-file').files[0];if(!f)return;if(f.size>100000)throw Error('Handbook must be under 100 KB.');$('kb').value=await f.text();apply($('kb').value)}catch(e){note(e.message)}};fetch('shop.txt').then(r=>{if(!r.ok)throw Error('Could not load original handbook.');return r.text()}).catch(()=>"# Indigo Lane \u2022 fictional shop handbook\n\n## P01 | Delivery charges\nshipping delivery fee charge charges cost free shipping how much minimum\nDelivery in India costs \u20b940 for orders below \u20b9500. Delivery is free for orders of \u20b9500 or more.\n\n## P02 | Returns\nreturn returns return policy item unused days window refund eligibility\nUnused items with tags can be returned within 14 days of delivery. Include your order reference when requesting a return.\n\n## P03 | Damaged orders\ndamage damaged broken torn product item parcel defective report\nReport damage within 48 hours of delivery. Send a photograph and your order reference to support.\n\n## P04 | Shipping destinations\nship shipping deliver delivery overseas international abroad outside india\nThe shop ships only within India. International delivery is unavailable.\n\n## P05 | Delivery times\nestimated shipping time arrival arrive how long delivery take days\nStandard delivery takes 3 to 5 business days after dispatch.\n\n## S01 | Indigo scarf\nscarf scarves indigo cotton material price cost fabric buy how much\nThe indigo scarf costs \u20b9600. It is made of cotton.\n\n## S02 | Canvas tote\ntote canvas bag bags material price cost fabric buy how much\nThe canvas tote costs \u20b9450. It is made of cotton canvas.\n\n## S03 | Scarf care\nscarf scarves indigo washing wash care drying clean\nHand wash the indigo scarf separately in cold water. Dry it in the shade.").then(t=>{original=t;$('kb').value=t;apply(t)}).catch(e=>note(e.message+' Upload a handbook to continue.'));
}
if(!document.querySelector('#original-demo')){const g=root.nextElementSibling;if(g)g.id='original-demo'}
})();
