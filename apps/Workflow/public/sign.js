const link = location.hash.slice(1);
history.replaceState(null,'','/sign');
const form = document.querySelector('form'), message = document.querySelector('#message');
async function call(action) {
  const response = await fetch('/api/sign',{method:'POST',credentials:'omit',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({link,action,
      signature:form.elements.signature.value,consent:form.elements.consent.checked})});
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
call('view').then(doc => {
  document.querySelector('h1').textContent = doc.name;
  document.querySelector('#document').textContent = doc.text;
  message.textContent = 'Document #'+doc.paper+' · Your name, invited email address and signing time will be recorded.';
  form.hidden = false;
}).catch(error => { message.textContent = error.message; });
form.onsubmit = async e => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await call('sign');
    form.hidden = true;
    message.textContent = 'Signed. You can print this page for your records.';
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
  }
};
