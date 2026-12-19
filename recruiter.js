for (const walk of document.querySelectorAll('.walk')) {
  const diagram = walk.parentNode.querySelector('.diagram');
  walk.setAttribute('aria-live','polite');
  const notes = [...walk.querySelectorAll('p')];
  const steps = document.createElement('div');
  steps.className = 'steps';
  steps.setAttribute('role','group');
  steps.setAttribute('aria-label',walk.previousElementSibling.textContent);
  const controls = notes.map((note,i)=>{
    const button = document.createElement('button');
    button.textContent = (i+1) + '. ' + note.dataset.step;
    button.onclick = ()=>select(i);
    steps.append(button);
    return button;
  });
  function select(index){
    controls.forEach((button,i)=>{
      button.setAttribute('aria-pressed',i===index);
      notes[i].hidden = i!==index;
      diagram.children[i].classList.toggle('lit',i<=index);
    });
  }
  walk.prepend(steps);
  select(0);
}
const email = document.querySelector('a[href^="mailto:"]');
const copy = document.getElementById('copy');
const copyStatus = document.getElementById('copy-status');
let copyTimer;
copy.hidden = false;
copy.onclick=async()=>{
  try{
    await navigator.clipboard.writeText(email.textContent);
    copy.classList.add('copied');
    copyStatus.textContent='Copied!';
  } catch {
    const range=document.createRange();
    range.selectNodeContents(email.firstChild);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copy.classList.remove('copied');
    copyStatus.textContent='Email selected. Copy it manually.';
  }
  clearTimeout(copyTimer);
  copyTimer=setTimeout(()=>{
    copy.classList.remove('copied');
    copyStatus.textContent='';
  },2400);
};

const slider = document.querySelector('.compare input');
function reveal(){
  slider.parentNode.style.setProperty('--cut', (100-slider.value)+'%');
  slider.setAttribute('aria-valuetext',slider.value+'% desktop');
}
slider.oninput = reveal;
reveal();

const skillButtons = document.querySelectorAll('#skills dt button');
for (const button of skillButtons) {
  button.addEventListener('click', () => {
    for (const choice of skillButtons) {
      const selected = choice === button;
      choice.setAttribute('aria-pressed', selected);
      document.getElementById(choice.getAttribute('aria-controls')).hidden = !selected;
    }
    if (matchMedia('(max-width: 800px)').matches) {
      button.scrollIntoView({block: 'start'});
    }
  });
}

const contact = document.querySelector('#contact-form');
const subject = contact.elements.subject;
const message = contact.elements.message;
const topics = document.querySelectorAll('.topics button');
function syncTopic(){
  topics.forEach(t=>t.setAttribute('aria-pressed',t.textContent===subject.value));
  email.href='mailto:'+email.textContent+(subject.value?'?subject='+encodeURIComponent(subject.value):'');
}
topics.forEach(button=>button.onclick=()=>{
  subject.value = button.textContent;
  const suggestions = ['What caught your eye?', 'What’s the team working on?', 'Which project are you curious about?'];
  slips[1].textContent = suggestions[Array.from(topics).indexOf(button)];
  syncTopic();
  subject.focus();
  subject.select();
});
subject.addEventListener('input',syncTopic);

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const prompts = [
  ['Collaboration', 'Tell me what you’d like to build together…'],
  ['Internship', 'What’s the team working on?'],
  ['Just saying hi', 'What caught your eye?']
];
const slips = [subject, message].map(field=>{
  const slip = document.createElement('span');
  slip.className = 'prompt-slip';
  slip.setAttribute('aria-hidden','true');
  slip.textContent = field.placeholder;
  field.after(slip);
  field.classList.add('with-slip');
  return slip;
});
let promptIndex = 0;
let promptTimer;
let contactVisible = false;
function schedulePrompts(){
  clearInterval(promptTimer);
  if (!contactVisible || reduceMotion.matches || document.hidden ||
      contact.matches(':focus-within') || subject.value || message.value) return;
  promptTimer = setInterval(()=>{
    promptIndex=(promptIndex+1)%prompts.length;
    slips.forEach((slip,i)=>{
      slip.textContent=prompts[promptIndex][i];
      slip.animate([
        {opacity:0, transform:'translateY(-6px) rotate(-4deg)'},
        {opacity:1, transform:'translateY(1px) rotate(1deg)', offset:.72},
        {opacity:1, transform:'translateY(0) rotate(0deg)'}
      ],{duration:360, delay:i*100, fill:'backwards', easing:'ease-out'});
    });
  },5200);
}
new IntersectionObserver(([entry])=>{
  contactVisible=entry.isIntersecting;
  schedulePrompts();
}).observe(subject);
contact.addEventListener('focusin',schedulePrompts);
contact.addEventListener('focusout',()=>requestAnimationFrame(schedulePrompts));
contact.addEventListener('reset',()=>requestAnimationFrame(schedulePrompts));
document.addEventListener('visibilitychange',schedulePrompts);
reduceMotion.addEventListener('change',schedulePrompts);

const send = contact.querySelector('[type=submit]');
const feedback = contact.querySelector('[role=status]');
// Keep the email route available even if the submission service is offline.
const draft=document.createElement('a');
draft.textContent='Open in email app ↗';
draft.href=email.href;
draft.style.cssText='font-size:14px;text-decoration:underline;color:var(--accent)';
send.after(draft);
function syncDraft(){
  const data=Object.fromEntries(new FormData(contact));
  const body=[data.message,data.name,data.email].filter(Boolean).join('\n\n');
  draft.href='mailto:'+email.textContent+'?subject='+encodeURIComponent(data.subject.trim() || 'Portfolio contact')+'&body='+encodeURIComponent(body);
}
contact.addEventListener('input',syncDraft);
contact.addEventListener('reset',()=>requestAnimationFrame(syncDraft));
topics.forEach(button=>button.addEventListener('click',syncDraft));
contact.addEventListener('input',event=>{
  event.target.setCustomValidity('');
  if(!send.disabled) feedback.textContent='';
});
contact.addEventListener('submit',async event=>{
  event.preventDefault();
  if(send.disabled) return;
  for(const field of [contact.elements.namedItem('name'),message]){
    if(!field.value.trim()){
      field.setCustomValidity('Please enter more than spaces.');
      field.reportValidity();
      return;
    }
  }
  const data=new FormData(contact);
  if(!data.get('access_key')?.trim()){
    feedback.textContent='Form setup is incomplete. Please use the email app link.';
    return;
  }
  data.set('subject',subject.value.trim() || 'Portfolio contact');
  const fields=contact.querySelectorAll('input:not([hidden]),textarea');
  fields.forEach(f=>f.readOnly=true);
  topics.forEach(b=>b.disabled=true);
  send.disabled=true;
  feedback.textContent='Sending…';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  let problem='Couldn’t confirm submission. Your message is still here.';
  try{
    const response=await fetch(contact.action,{
      method:'POST',
      headers:{Accept:'application/json'},
      body:new URLSearchParams(data),
      signal:controller.signal
    });
    if(response.status===429) problem='Too many requests. Please try again later.';
    const result=await response.json();
    if(!response.ok || result.success!==true) throw Error('Unconfirmed');
    contact.reset();
    syncTopic();
    feedback.textContent='Thanks for reaching out! Message submitted.';
  }catch{
    feedback.textContent=problem+' Try the email app link.';
  }finally{
    clearTimeout(timeout);
    fields.forEach(f=>f.readOnly=false);
    topics.forEach(b=>b.disabled=false);
    send.disabled=false;
  }
});

const links=[...document.querySelectorAll('nav a')];
const sections = links.map(link => document.querySelector(link.hash));
let activeLink;
function highlight(){
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
  const threshold = innerHeight * .38;
  let i = sections.length - 1;
  if (!atEnd) {
    while (i >= 0 && sections[i].getBoundingClientRect().top >= threshold) i--;
  }
  const next = links[i];
  if (next === activeLink) return;
  activeLink?.removeAttribute('aria-current');
  next?.setAttribute('aria-current','location');
  activeLink = next;
}
addEventListener('scroll',highlight,{passive:true});
addEventListener('resize',highlight);
highlight();

const observer=new IntersectionObserver(entries=>{
  for(const entry of entries) if(entry.isIntersecting){
    entry.target.classList.add('arrived');
    observer.unobserve(entry.target);
  }
});
// Observe each demo separately so stacked mobile layouts keep their timing.
document.querySelectorAll(`
  .about-copy > *, .notebook, .notebook .sketch,
  #projects > h2, .row > .icon, .row > .story, .row > .panel,
  #skills > h2, .tools dt, .tools .usage,
  .invitation, #contact-form, .signoff
`).forEach(item=>observer.observe(item));

document.querySelector('.tm').addEventListener('click', event => event.currentTarget.focus());

// Preserve the selected explanation level when switching examples.
const notebook = document.querySelector('.notebook');
// Settle the entrance immediately when a visitor starts using a control.
document.querySelector('#about').addEventListener('focusin', event => {
  const block = event.target.closest('.notebook,.about-copy > *');
  if (!block) return;
  observer.unobserve(block);
  block.classList.add('arrived');
  for (const motion of block.getAnimations({subtree:true})) {
    if (['name-in','enter','notebook-in','tab-up'].includes(motion.animationName)) motion.finish();
  }
});
const examplesAbout = [...notebook.querySelectorAll('article')];
function bindChoices(selector, onSelect) {
  const choices = [...notebook.querySelectorAll(selector)];
  choices.forEach((choice, index) => {
    choice.addEventListener('click', () => {
      choices.forEach(item => item.setAttribute('aria-pressed', item === choice));
      onSelect(index);
    });
  });
}
bindChoices('.subjects button', index => {
  examplesAbout.forEach((item, i) => item.hidden = i !== index);
});
bindChoices('.depth button', index => {
  for (const item of examplesAbout) {
    item.querySelectorAll('p').forEach((p, i) => p.hidden = i !== index);
  }
});

const education = document.querySelectorAll('.edu');
function dismissEducation(){
  for (const item of education) item.classList.add('dismissed');
}
for (const item of education) {
  const button = item.querySelector('button');
  const bubble = item.querySelector('.bubble');
  function positionBubble(){
    dismissEducation();
    item.classList.remove('dismissed');
    const rect = button.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const inset = bubble.offsetWidth / 2 + 12;
    const clamped = Math.max(inset, Math.min(center, document.documentElement.clientWidth - inset));
    bubble.style.setProperty('--shift', (clamped - center) + 'px');
  }
  item.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    item.classList.add('pointed');
    positionBubble();
  });
  item.addEventListener('pointerleave', () => item.classList.remove('pointed'));
  button.addEventListener('focus', positionBubble);
  button.addEventListener('click', () => {
    button.focus();
    positionBubble();
  });
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.edu')) dismissEducation();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') dismissEducation();
});

// Local examples only. No requests are sent to the project backends.
const run = document.querySelector('#cmnty .demo');
const racers = [...run.querySelectorAll('.runners span')];
const race = run.querySelector('button');
const seat = run.querySelector('.ticket span');
const say = (demo,text) => demo.querySelector('[role=status]').textContent = text;
race.onclick = () => {
  if (race.dataset.finished) {
    delete race.dataset.finished;
    seat.textContent = '1 spot left';
    racers.forEach((r,i) => r.textContent = ['Anu','Ravi'][i]);
    race.textContent = 'Race both requests';
    say(run,'Try another race. The order can change.');
    return;
  }
  const first = Math.floor(Math.random()*2);
  const winner = racers[first], other = racers[1-first];
  race.disabled = true;
  seat.textContent = 'Locked';
  say(run,winner.textContent+' locks the event row. '+other.textContent+' waits.');
  setTimeout(()=>{
    seat.textContent = 'Full';
    say(run,winner.textContent+' gets the spot. '+other.textContent+' checks again after the lock clears and sees a full event.');
    winner.textContent += ' ✓ Registered';
    other.textContent += ' · Event full';
    race.disabled = false;
    race.dataset.finished = 'yes';
    race.textContent = 'Reset race';
  },1050);
};

const podcast = document.querySelector('#rag .demo');
const clips = [
  ['01:12','We started on soft tyres. The extra grip helped us through the first lap.'],
  ['08:45','When the rain hit turn four, we went straight into the pits for intermediates.'],
  ['17:30','I heard the engineer on the radio say we had one lap left to catch the leader.']
];
function showClip(index){
  podcast.querySelectorAll('.clips button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  say(podcast,index < 0 ? 'No matching words. Try tyres, rain or radio.' : clips[index][0]+'  “'+clips[index][1]+'”');
}
clips.forEach(([time],i)=>{
  const b=document.createElement('button');
  b.textContent=time;
  b.onclick=()=>showClip(i);
  podcast.querySelector('.clips').append(b);
});
podcast.querySelector('form').onsubmit=event=>{
  event.preventDefault();
  const terms=podcast.querySelector('input').value.toLowerCase().match(/[a-z0-9]+/g)||[];
  const scores=clips.map(([,line])=>terms.reduce((n,word)=>n+(word.length>2 && line.toLowerCase().includes(word) ? word.length : 0),0));
  const best=Math.max(...scores);
  showClip(best ? scores.indexOf(best) : -1);
};

const food=document.querySelector('#food .demo');
const [claim,release]=food.querySelectorAll('button');
function pickup(state){
  const active=state===1;
  release.hidden=!active;
  claim.textContent=['Claim donation','Confirm collection','Reset demo'][state];
  food.querySelector('.receipt span').textContent=['Pickup details hidden','Gate 2 · Ask for the kitchen team','Collected ✓'][state];
  say(food, ['Available again. Another volunteer can claim the meals.','Reserved for you. Others can’t claim this listing unless you release it.','Pickup complete. The listing is closed.'][state]);
  claim.onclick=()=>pickup((state+1)%3);
}
claim.onclick=()=>pickup(1);
release.onclick=()=>pickup(0);

const guard=document.querySelector('#phishguard .demo');
const urls=[
 ['https://','shop.example','/orders','The path starts after the slash. A familiar path alone tells you little about the site.'],
 ['https://','sh0p.example','/orders','A zero replaces the letter o. That small change creates a different domain.'],
 ['https://shop.example.','other.example','/login','The shop name is a subdomain here. The address belongs to other.example.']
];
const address=guard.querySelector('code');
const revealDomain=guard.querySelector('.go');
const samples=guard.querySelectorAll('.samples button');
function inspectExample(index){
  const [prefix,domain,path,explanation]=urls[index];
  samples.forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  address.textContent=prefix+domain+path;
  say(guard,'Spot the domain before revealing it. These examples illustrate URL structure, not model predictions.');
  revealDomain.textContent='Reveal the domain';
  revealDomain.onclick=()=>{
    const mark=document.createElement('mark');
    mark.textContent=domain;
    address.replaceChildren(prefix,mark,path);
    say(guard,explanation);
    revealDomain.textContent='Hide answer';
    revealDomain.onclick=()=>inspectExample(index);
  };
}
samples.forEach((b,i)=>b.onclick=()=>inspectExample(i));
inspectExample(0);

const translations = document.querySelectorAll('.translate');
function resetTranslation(button){
  button.setAttribute('aria-pressed','false');
  button.classList.remove('english');
}
for(const button of translations){
  button.addEventListener('click',()=>{
    const active=button.getAttribute('aria-pressed')==='true';
    button.setAttribute('aria-pressed',String(!active));
    button.classList.toggle('english',active);
  });
  button.addEventListener('pointerleave',event=>{
    if(event.pointerType==='mouse') resetTranslation(button);
  });
  button.addEventListener('blur',()=>resetTranslation(button));
  button.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      resetTranslation(button);
      button.classList.add('english');
    }
  });
}
document.addEventListener('pointerdown',event=>{
  for(const button of translations) if(!button.contains(event.target)) resetTranslation(button);
});

// Each absolute moveto in the hand-lettered Tamil artwork starts a pen stroke.
for (const svg of document.querySelectorAll('.translate svg')) {
  const original = svg.querySelector('path');
  const strokes = original.getAttribute('d').split(/(?=M)/).map(d => {
    const stroke = original.cloneNode(false);
    stroke.setAttribute('d',d);
    stroke.setAttribute('pathLength','1');
    stroke.classList.add('ink-stroke');
    return stroke;
  });
  original.replaceWith(...strokes);
  let start = 45;
  for (const stroke of strokes) {
    const duration = Math.max(22,stroke.getTotalLength() * .57);
    stroke.style.setProperty('--duration',duration+'ms');
    stroke.style.setProperty('--start',start+'ms');
    start += duration;
  }
}

if (document.documentElement.classList.contains('opening')) {
  function finishOpening(){
    document.documentElement.classList.remove('opening');
  }
  const hero = document.querySelector('.intro');
  hero.addEventListener('animationend', event=>{
    if(event.target.matches('.hint path')) finishOpening();
  });
  // Let visitors interact immediately, even during the entrance.
  hero.addEventListener('pointerdown',finishOpening,{once:true});
  hero.addEventListener('focusin',finishOpening,{once:true});
  setTimeout(finishOpening,1700);
}

// Keep the original Drive link for modified clicks and browsers without dialogs.
const resumeLink = document.querySelector('[aria-controls="resume"]');
const resumeDialog = document.getElementById('resume');
resumeDialog.querySelector('a').href = resumeLink.href;
resumeLink.addEventListener('click', event => {
  if (!resumeDialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const frame = resumeDialog.querySelector('iframe');
  if (!frame.hasAttribute('src')) frame.src = resumeLink.href.replace('/view', '/preview');
  resumeDialog.showModal();
});
resumeDialog.addEventListener('click', event => {
  if (event.target !== resumeDialog) return;
  const bounds = resumeDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) resumeDialog.close();
});
