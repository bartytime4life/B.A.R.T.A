// The window of the local AI assistant. Same file in every app that has it: see assistant.cjs.
// The app passes the facts. The person sees them, may change them, and decides what to do with the answer.
const host = document.createElement('suite-assistant');
const root = host.attachShadow({ mode: 'open' });
root.innerHTML = `
  <link rel="stylesheet" href="/assistant.css">
  <dialog aria-labelledby="title">
    <header><h2 id="title"></h2><button type="button" class="plain" id="close">Close</button></header>
    <p id="ready" role="status"></p>
    <button type="button" class="plain" id="again" hidden>Check again</button>
    <div class="row" id="prompts"></div>
    <label for="question">Question</label>
    <textarea id="question" rows="4" maxlength="800"></textarea>
    <label for="facts">What it will read</label>
    <textarea id="facts" rows="6" maxlength="12000" spellcheck="false"></textarea>
    <p id="note"></p>
    <div class="row"><button type="button" id="send">Ask</button><button type="button" class="plain" id="stop" hidden>Stop</button></div>
    <p id="progress" role="status"></p>
    <article tabindex="0" aria-label="Answer" hidden></article>
    <div class="row" id="after" hidden><button type="button" id="use"></button><button type="button" class="plain" id="copy">Copy answer</button></div>
  </dialog>`;
const parts = Object.fromEntries([...root.querySelectorAll('[id]')].map(element => [element.id, element]));
const get = id => parts[id];
const dialog = root.querySelector('dialog'), answer = root.querySelector('article');
let request, use, ready = false;

function controls() {
  get('send').disabled = !ready || !!request;
  get('stop').hidden = !request;
}
async function check() {
  ready = false;
  get('again').hidden = true;
  get('ready').textContent = 'Checking the local model…';
  controls();
  let state;
  try {
    const res = await fetch('/api/assistant');
    state = await res.json();
    if (!res.ok) state = { message: state.error };
  } catch { state = { message: 'The app is not answering. Check that it is still running.' }; }
  ready = state.state === 'ready';
  get('ready').textContent = ready ? 'Ready. ' + state.model + ' runs on the computer that runs this app. Nothing goes to the internet.' : state.message;
  get('again').hidden = ready;
  controls();
}
async function* read(res) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    for (const line of lines) if (line) yield JSON.parse(line);
  }
}
async function send() {
  const question = get('question').value.trim();
  if (!ready || request) return;
  if (!question) { get('progress').textContent = 'Enter a question first.'; get('question').focus(); return; }
  const mine = request = new AbortController();
  const say = text => { if (mine === request) get('progress').textContent = text; };
  answer.textContent = '';
  answer.hidden = get('after').hidden = true;
  controls();
  say('Working on it. The first answer can take a few minutes.');
  try {
    const res = await fetch('/api/assistant', { method: 'POST', redirect: 'error', signal: mine.signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, facts: get('facts').value }) });
    if (!res.ok) throw Error((await res.json()).error);
    let end;
    for await (const part of read(res)) {
      if (mine !== request) return;
      if (part.error) throw Error(part.error);
      if (part.text) { answer.hidden = false; answer.textContent += part.text; }
      if (part.done) end = part;
    }
    if (!end) throw Error('The answer stopped early. Try again.');
    answer.textContent = answer.textContent.trim();
    get('after').hidden = false;
    say(end.shortened ? 'The answer was cut short. Check it against the records.' : 'Check it against the records before you use it.');
  } catch (error) {
    // Part of an answer can read like a whole one, so it is not kept.
    if (mine === request) { answer.textContent = ''; answer.hidden = true; }
    say(error.name === 'AbortError' ? 'Stopped.' : error instanceof TypeError ? 'The app is not answering. Try again.' : error.message);
  } finally {
    if (mine === request) { request = null; controls(); }
  }
}
get('send').onclick = send;
get('stop').onclick = () => request?.abort();
get('again').onclick = check;
get('close').onclick = () => dialog.close();
get('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(answer.textContent); get('progress').textContent = 'Copied.'; }
  catch {
    getSelection().selectAllChildren(answer);
    get('progress').textContent = 'Press Ctrl+C to copy the selected answer.';
  }
};
get('use').onclick = () => { const text = answer.textContent, run = use; dialog.close(); run(text); };
dialog.addEventListener('keydown', event => {
  event.stopPropagation();
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') send();
});
dialog.onclose = () => {
  const old = request;
  request = null;
  old?.abort();
  get('question').value = get('facts').value = answer.textContent = '';
  dialog.remove();
};
// Out of the page while closed, so that the app's own windows are the only ones it finds.
dialog.remove();
document.body.append(host);

export const isOpen = () => dialog.open;
// facts: text. prompts: [[label, question]]. note: what was left out. use: [label, function that takes the answer].
export function openAssistant({ title, facts, prompts, note = '', use: after }) {
  if (dialog.open) return;
  get('title').textContent = title;
  get('facts').value = facts;
  get('note').textContent = [note, 'You can remove anything it should not see.'].filter(Boolean).join(' ');
  get('prompts').replaceChildren(...prompts.map(([label, question]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plain';
    button.textContent = label;
    button.onclick = () => { get('question').value = question; get('question').focus(); };
    return button;
  }));
  use = after?.[1];
  get('use').textContent = after?.[0] ?? '';
  get('use').hidden = !after;
  answer.hidden = get('after').hidden = true;
  get('progress').textContent = '';
  root.append(dialog);
  dialog.showModal();
  get('question').focus();
  check();
}
