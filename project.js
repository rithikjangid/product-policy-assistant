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
  } else $('textarea').value = value;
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
    const text = $('textarea').value.trim();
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
