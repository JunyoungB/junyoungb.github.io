'use strict';
const one = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const byYear = (a,b) => b.year - a.year;
let publications=[], manuscripts=[], catalogue=[];
let loadingState='loading';
let ko = false, filter = 'recent', topic = '', activePaper, shown = [];
const ui = (en,kr) => ko ? kr : en;
const text = value => String(value).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const href = p => p.doi ? 'https://doi.org/' + p.doi : p.openreview ? 'https://openreview.net/forum?id='+p.openreview : p.url;
const link = (url,label) => url && url.startsWith('https://') ? '<a href="'+text(url)+'">'+text(label)+'</a>' : text(label);
const topicLinks = all('#research [data-topic]');
const researchAreas = new Map(topicLinks.map(a => [a.dataset.topic, a.closest('article').querySelector('h2,h3').textContent]));
// Federated and split learning now appear in the transportation example.
// Keep their publication filter and existing links to this subsection.
researchAreas.set('distributed','Federated & Split Learning');
// Classify only records that the sheet has already cleared for display.
// A method and an application can both point to the same paper.
function indexPaper(p) {
  const areas=new Set(p.topics);
  const name=p.title;
  const tags=[];
  const add=(area,...words)=>{areas.add(area); tags.push(...words)};
  if(/homomorphic|\bHE[- ]|encrypted|ciphertext|multiparty|multi-party|\bMPC\b/i.test(name))add('secure','암호','secure computation');
  if(/homomorphic|\bHE[- ]/i.test(name))tags.push('HE','동형암호');
  if(/portfolio|robo.advis|bank failure|central bank|financial|finance/i.test(name))add('finance','금융');
  if(/federated|split learning/i.test(name))add('distributed','분산학습');
  if(/federated/i.test(name))tags.push('FL','연합학습');
  if(/split learning/i.test(name))tags.push('SL','분할학습');
  if(/traffic|origin.destination|urban mobility/i.test(name))add('mobility','교통');
  if(/\bfair(ness)?\b/i.test(name))add('fairness','공정성');
  if(/differential(ly)? priv|privacy calibration|private prototypes/i.test(name))add('privacy','DP','차분 프라이버시');
  if(/multi-?party|\bMPC\b/i.test(name))tags.push('MPC','다자간 계산');
  switch(p.doi?.toLowerCase()){
    case '10.1016/j.eswa.2024.124830':
    case '10.1016/j.future.2025.107901': add('secure','MPC','다자간 계산','동형암호','HE');break;
    case '10.1016/j.intfin.2023.101873':
    case '10.1016/j.frl.2023.103794':
    case '10.1049/ell2.12047': add('secure','동형암호','HE');break;
    case '10.1109/tits.2026.3705379': tags.push('HierSplit');break;
  }
  if(areas.has('secure')&&!tags.includes('DP')&&!/model extraction/i.test(name))areas.delete('privacy');
  if(areas.has('secure'))tags.push('Security','보안');
  if(areas.has('privacy'))tags.push('프라이버시');
  if(areas.has('mobility'))tags.push('Transportation','교통');
  return {...p,topics:[...areas],terms:tags.join(' ')};
}
function paper(p,compact=false) {
  const inReview = p.type === 'manuscript';
  const status = p.accepted ? ui('Accepted','채택') : '';
  const state = inReview ? ui(p.stage==='Under re-review'?'Revised, under review':p.stage, p.stage==='In revision'?'수정 중':p.stage==='Under review'?'심사 중':p.stage==='Under re-review'?'재심사 중':'투고 완료') : p.short+' '+p.year;
  const sub = p.track==='AI for Social Impact' ? 'AISI' : p.track==='Evaluations and Datasets' ? 'E&D' : p.track;
  const tag = [sub, status].filter(Boolean).join(' · ');
  const who = p.authors.split(', ').map(a=>a==='Junyoung Byun'?'<strong>'+a+'</strong>':text(a)).join(', ');
  const fields = [p.volume && (p.volume+(p.number?'('+p.number+')':'')),p.pages||p.article].filter(Boolean).join(', ');
  const summary = p.type==='journal' ? [p.short===p.venue&&!fields?'':p.venue,fields].filter(Boolean).join(' '):'';
  const pdf = p.pdf || (p.openreview && 'https://openreview.net/pdf?id='+p.openreview);
  const links = [pdf && link(pdf,'PDF'),p.doi && link(href(p),'DOI'),p.project && link(p.project,ui('Project','프로젝트')),
    !p.doi && !pdf && p.url && link(p.url,ui('Paper','논문')),
    !inReview && '<button type="button" data-bib="'+text(p.id)+'" aria-label="BibTeX · '+text(p.title)+'">BibTeX</button>'
  ].filter(Boolean).join('');
  return '<article class="paper" id="'+(compact?'latest-':'')+text(p.id)+'"><div class="venue" title="'+text(p.venue||state)+'">'+text(state)+(tag?'<span>'+text(tag)+'</span>':'')+'</div>'+
    '<div><h3>'+link(href(p),p.title)+'</h3><p class="authors">'+who+'</p>'+
    (summary?'<p class="details">'+text(summary)+'</p>':'')+'</div>'+
    (links?'<div class="resources">'+links+'</div>':'')+'</article>';
}
function normalize(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[-–—:.,/()]/g,' ').trim();
}
function render() {
  const q = normalize(one('#find').value);
  const inReview = filter === 'manuscript';
  const set = inReview ? manuscripts : filter==='recent' ? publications.slice(0,6) : catalogue.filter(p=>filter==='all'||p.type===filter);
  shown = set.filter(p => {
    const content = normalize([p.title,p.authors,p.venue,p.year,p.short,p.track,p.doi,p.stage,p.terms,p.accepted?'accepted':'',p.topics?.join(' '),p.short==='AAAI'?'AISI':''].join(' '));
    return (!topic || p.topics?.includes(topic)) && q.split(/\s+/).every(term=>/^(dp|he|fl|sl|mpc)$/.test(term)?content.split(/\s+/).includes(term):content.includes(term));
  });
  renderHome();
  one('#papers').innerHTML=shown.map(p=>paper(p)).join('')||(loadingState==='ok'?'<p class="empty">'+ui('No matching papers.','검색 결과가 없습니다.')+'</p>':'');
  one('#results').textContent=ui(shown.length+(shown.length===1?' paper':' papers'),shown.length+'편');
  all('[data-filter]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.filter===filter&&!topic)); b.hidden=b.dataset.filter==='manuscript'&&!manuscripts.length;});
  one('#listFoot').hidden=loadingState!=='ok'||(!catalogue.length&&!shown.length);
  one('#more').textContent=filter==='all'&&!q&&!topic ? ui('Show recent papers','최근 논문 보기') : ui('View all '+catalogue.length+' publications','전체 논문 '+catalogue.length+'편 보기');
  one('#exportBib').textContent=ui('Download BibTeX','BibTeX 다운로드');
  one('#exportBib').hidden=inReview||!shown.length;
  one('#topicBar').hidden=!topic;
  if(topic)one('#topicLabel').textContent=researchAreas.get(topic);
}
function setPath(next){
  const value = '#publications'+(next==='all'?'':'/'+next);
  if(location.hash!==value)try{history.replaceState(null,'',value)}catch{}
}
function pick(next,subject=''){
  filter=next;topic=subject;
  if(one('#searchRow').hidden)one('#find').value='';
  render();
}
function search(on){
  one('#searchRow').hidden=!on;
  one('#searchBtn').setAttribute('aria-expanded',String(on));
  one('#find').value='';
  if(on){if(filter==='recent')pick('all');one('#find').focus()}
  else{one('#searchBtn').focus();render()}
}
all('[data-filter]').forEach(b=>b.onclick=()=>{
  if(!one('#searchRow').hidden && (b.dataset.filter==='recent'||b.dataset.filter==='manuscript'||filter==='manuscript'||location.hash.startsWith('#publications/news/')))search(false);
  setPath(b.dataset.filter);pick(b.dataset.filter);
});
one('#searchBtn').onclick=()=>{const opening=one('#searchRow').hidden;search(opening);if(!topic)setPath(filter)};
one('#clear').onclick=()=>{if(!topic)setPath(filter);search(false)};
one('#find').oninput=render;
one('#find').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();search(false);if(!topic)setPath(filter)}};
function topList(){window.scrollTo(0,0)}
one('#more').onclick=()=>{
  const next=filter==='all'&&!one('#find').value&&!topic?'recent':'all';
  if(!one('#searchRow').hidden)search(false);
  setPath(next);pick(next);topList();
};
one('#clearTopic').onclick=()=>{setPath('all');pick('all')};
function bibtex(p) {
  const journal=p.type==='journal';
  const esc=x=>String(x).replace(/([&%_$#])/g,'\\$1').replace(/[–—]/g,'--');
  const fields = {title:'{'+p.title+'}', author:p.authors.split(', ').join(' and '), [journal?'journal':'booktitle']:p.venue,
    year:p.year,volume:p.volume,number:p.number,pages:p.pages||p.article,doi:p.doi,url:href(p),note:[p.accepted?'Accepted':'',p.track&&p.track!=='Findings'?p.track+' Track':''].filter(Boolean).join(', ')};
  return '@'+(journal?'article':'inproceedings')+'{'+p.id+',\n'+Object.entries(fields).filter(([,v])=>v)
    .map(([k,v])=>'  '+k+' = {'+(k==='url'?v:esc(v))+'}').join(',\n')+'\n}';
}
function download(items,name) {
  const data=new Blob([items.map(bibtex).join('\n\n')+'\n'],{type:'application/x-bibtex;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=name+'.bib';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const dlg=one('#citation');
one('#main').addEventListener('click',e=>{
  const id=e.target.closest('[data-bib]')?.dataset.bib;
  if(!id)return;
  activePaper=publications.find(p=>p.id===id);
  if(!activePaper)return;
  one('#status').textContent='';
  one('#bibtext').textContent=bibtex(activePaper);dlg.showModal();
});
one('#dismiss').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});
one('#save').onclick=()=>download([activePaper],activePaper.id);
one('#exportBib').onclick=()=>download(shown,'byun-'+(topic||filter));
one('#copy').onclick=async()=>{
  try {await navigator.clipboard.writeText(one('#bibtext').textContent);one('#status').textContent=ui('Copied','복사했습니다.')}
  catch {window.getSelection().selectAllChildren(one('#bibtext'));one('#status').textContent=ui('Press Ctrl+C or ⌘C','Ctrl+C 또는 ⌘C로 복사하세요.')}
};
function menu(open){
  one('#menu').setAttribute('aria-expanded',String(open));one('#nav').classList.toggle('open',open);
}
one('#menu').onclick=()=>menu(!one('#nav').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const nav=all('nav a');
const translated=all('[data-en]').map(e=>[e,e.textContent]);
const params=new URLSearchParams(location.search);
const pages=all('main>section');
const homeTitle=document.title;
function updateTitle(active) {
  const title=ui('Ethical AI Lab | Prof. Junyoung Byun, Chung-Ang University',homeTitle);
  document.title=(!active || active===nav[0]) ? title : active.textContent+' | '+title;
}
function language(korean) {
  ko=korean;
  document.documentElement.lang=ui('en','ko');
  updateTitle(one('nav a[aria-current="page"]'));
  one('#language').textContent=ui('KO','EN');
  one('#language').lang=ui('ko','en');
  one('#language').setAttribute('aria-label',ui('한국어','English'));
  translated.forEach(([e,kr])=>{if(ko)e.textContent=kr;else e.innerHTML=e.dataset.en});
  one('#find').placeholder=ui('Search by title, author, venue or year','논문 제목, 저자, 학회·저널명, 연도 검색');
  for(const button of ['#find','#searchBtn'])one(button).setAttribute('aria-label',ui('Search publications','논문 검색'));
  one('#menu').setAttribute('aria-label',ui('Menu','메뉴'));
  render();
}
one('#language').onclick=()=>language(!ko);
// The last day of each participation period is inclusive in Korea.
function groupProjects(now=Date.now()){
  const today=new Date(now+9*60*60*1000).toISOString().slice(0,10);
  const ongoing=one('#ongoing .grants'), completed=one('#completed .grants');
  const end=article=>article.querySelector('time:last-of-type').dateTime;
  const grants=all('#projects .grant');
  const current=grants.filter(g=>end(g)>=today);
  const past=grants.filter(g=>end(g)<today).sort((a,b)=>end(b).localeCompare(end(a)));
  ongoing.replaceChildren(...current);
  completed.replaceChildren(...past);
  one('#ongoing').hidden=!current.length;
  one('#completed').hidden=!past.length;
}
function route(){
  menu(false);
  const parts=location.hash.slice(1).split('/');
  const page=pages.find(p=>p.id===parts[0])||pages[0];
  const detail=parts[1]==='security'?'secure':parts[1]==='transportation'?'mobility':parts[1];
  const active=nav.find(n=>n.hash==='#'+page.id);
  nav.forEach(n=>{if(n===active)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')});
  for (const section of pages)section.hidden=section!==page;
  if(dlg.open)dlg.close();
  updateTitle(active);
  if(page.id==='projects')groupProjects();
  if(page.id==='publications'){
    one('#searchRow').hidden=true;
    one('#searchBtn').setAttribute('aria-expanded','false');
    one('#find').value='';
    if (researchAreas.has(detail))pick('all',detail);
    else if(detail==='news'){
      one('#searchRow').hidden=false;
      one('#searchBtn').setAttribute('aria-expanded','true');
      try{one('#find').value=decodeURIComponent(parts[2]||'')}catch{one('#find').value=''}
      pick('all');
    } else pick(['manuscript','recent','journal','conference'].includes(detail)?detail:'all');
  }
  if (location.hash)one('#main').focus({preventScroll:true});
  const inResearch=page.id==='research';
  for(const article of all('.principles article')){
    article.toggleAttribute('data-current',inResearch && article.id===detail);
  }
  if(inResearch && (researchAreas.has(detail)||detail==='applications')){
    const target=document.getElementById(detail==='distributed'?'mobility':detail);
    if(target.closest('.principles') && matchMedia('(min-width:891px)').matches)topList();
    else target.scrollIntoView({block:'start'});
  }else topList();
}
if(params.get('style')==='personal')document.body.classList.add('personal-page');
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
  if(a.hash==='#main'){e.preventDefault();one('#main').focus();return}
  e.preventDefault();
  if(location.hash===a.hash) route();else location.hash=a.hash;
});
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('hashchange',route);
language(params.get('lang')!=='en');
route();

function newsHtml(){
  const groups=[];
  for(const p of publications.filter(p=>p.month)){
    const key=[p.month,p.venue,p.year,p.accepted].join('|');
    let group=groups.find(g=>g.key===key);
    if(!group){group={key,p,count:0};groups.push(group)}
    group.count++;
  }
  if(!groups.length)return '<li class="quiet">'+text(stateMessage()||ui('No recent news.','등록된 소식이 없습니다.'))+'</li>';
  return groups.slice(0,5).map(({p,count})=>{
    const channel=p.short+' '+p.year;
    const venue='<strong>'+text(p.type==='journal'?p.short:channel)+'</strong>';
    const story=p.news?.[ko?0:1];
    const track=p.track==='AI for Social Impact'?' AISI':'';
    let label;
    if(count>1){
      const quantity=count===2?'두':String(count);
      const about=story&&p.news[0]==='차분 프라이버시 논문'?'차분 프라이버시 ':'';
      label=ui(count+' papers '+(p.accepted?'accepted at ':'published in ')+venue+'.',venue+'에 '+about+'논문 '+quantity+' 편이 '+(p.accepted?'채택':'게재')+'되었습니다.');
    }else if(p.accepted){
      label=ui('Our paper '+(story?text(story)+' ':'')+'was accepted at '+venue+track+'.',story?text(story)+'이 '+venue+track+'에 채택되었습니다.':venue+track+'에 논문 한 편이 채택되었습니다.');
    }else if(story && p.type==='conference') label=ui(venue+' · '+text(story),venue+'에서 '+text(story));
    else if(p.type==='journal'&&Number(p.month.slice(0,4))<p.year)label=ui(text(story||p.title)+' appeared online in '+venue+' ('+p.year+' issue).',text(story||p.title)+(story?.endsWith('연구')?'가 ':'이 ')+venue+' '+p.year+'년 권호에 앞서 온라인으로 공개되었습니다.');
    else if(story)label=ui(text(story)+' was published in '+venue+'.',text(story)+(story.endsWith('연구')?'가 ':'이 ')+venue+'에 실렸습니다.');
    else label=ui('New publication in '+venue+' — '+text(p.title),venue+'에 논문 한 편이 게재되었습니다.');
    return '<li><time>'+text(p.month.replace('-','. '))+'</time><a href="#publications/news/'+encodeURIComponent(channel)+'">'+label+'</a></li>';
  }).join('');
}
function stateMessage(){
  if(loadingState==='ok')return '';
  if(loadingState==='loading')return ui('Loading publications…','논문 목록을 불러오고 있습니다.');
  if(loadingState==='setup')return ui('For publication records, see Google Scholar or OpenReview.','논문 목록은 Google Scholar와 OpenReview에서 확인하실 수 있습니다.');
  return ui('Publications are temporarily unavailable.','지금은 논문 목록을 불러올 수 없습니다.');
}
function renderHome(){
  one('#latest').innerHTML=publications.slice(0,4).map(p=>paper(p,true)).join('');
  const setup=loadingState==='setup';
  one('.selected').hidden=(loadingState==='ok'&&!publications.length)||(setup&&!document.body.classList.contains('personal-page'));
  one('.tools').hidden=setup;
  one('.news h2').textContent=setup?'Publications':'News';
  const profiles=()=>Array.from(one('#professor .networks').querySelectorAll('a[href^="https://"]'),a=>a.cloneNode(true));
  if(setup){
    one('#newsList').replaceChildren(...profiles().map(a=>{
      const li=document.createElement('li');li.className='quiet';li.append(a);return li;
    }));
  }else one('#newsList').innerHTML=newsHtml();
  all('.updateState').forEach(el=>{
    el.textContent=stateMessage();
    if(setup||loadingState==='error'){
      const nav=document.createElement('span');nav.className='networks';nav.append(...profiles());el.append(nav);
    }
    if(loadingState==='error'){
      const retry=document.createElement('button');retry.type='button';retry.textContent=ui('Try again','다시 시도');retry.onclick=refresh;el.append(retry);
    }
  });
  const p=publications.find(item=>item.project==='https://muuty.github.io/SeoulMMOD/' && item.topics.includes('mobility'));
  for(const a of topicLinks){
    const key=a.dataset.topic;
    const count=catalogue.filter(item=>item.topics.includes(key)).length;
    const label=ui('Related papers','관련 논문');
    a.textContent=count?ui(label+' ('+count+')',label+' '+count+'편'):label;
    a.setAttribute('aria-label',researchAreas.get(key)+' · '+a.textContent);
  }
  one('#mobilityData').hidden=!p;
  one('#benchmark').innerHTML=p?link(href(p),'SeoulMMOD')+' · '+text(p.short)+' '+p.year:'';
  one('#mobilityLinks').innerHTML=p?[link(p.project,ui('Project','프로젝트')),link('https://github.com/muuty/SeoulMMOD','GitHub'),link('https://www.kaggle.com/datasets/muutyy/seoulmmod',ui('Dataset','데이터')),link('https://arxiv.org/abs/2610.13730','arXiv')].join(''):'';
  const figure=one('#mobilityFigure');
  figure.hidden=!p;
  if(!p){figure.replaceChildren();delete figure.dataset.locale;return}
  const figureKey=[document.documentElement.lang,p.year,p.project,p.short].join('|');
  if(figure.dataset.locale===figureKey)return;
  figure.dataset.locale=figureKey;
  const caption=ui('Trips from the same origin in 2024, aggregated by district and neighborhood. Colors indicate the most common mode of travel to each destination.','2024년 통행 자료를 기준으로 한 출발지에서 각 구와 동으로 이동한 통행량을 그렸습니다. 선의 색은 목적지별로 가장 많이 이용한 교통수단을 나타냅니다.');
  const img='<img loading="lazy" src="assets/flows.png" width="2887" height="1119" alt="'+text(caption)+'">';
  figure.innerHTML='<a href="'+text(p.project)+'">'+img+'</a><figcaption>'+link(p.pdf||p.project,'SeoulMMOD · '+p.short+' '+p.year+' · '+ui('Figure 1','그림 1'))+'<br>'+text(caption)+'</figcaption>';
}
let running=false, lastCheck=0, lastResponse='';
function applyFeed(data,state) {
  if(state==='ok'){
    if(!data||data.schema!==1||!Array.isArray(data.publications)||!Array.isArray(data.manuscripts))throw Error('Unexpected feed');
    if(!data.publications.every(p=>['journal','conference'].includes(p.type)&&Array.isArray(p.topics)&&p.short&&p.venue&&p.year&&(!p.project||p.project.startsWith('https://muuty.github.io/'))) ||
       !data.manuscripts.every(p=>p.type==='manuscript' && ['In revision','Under review','Under re-review','Submitted'].includes(p.stage)) ||
       ![...data.publications,...data.manuscripts].every(p=>p.title && p.authors && /^([a-z]+-)?[a-z0-9]+$/i.test(p.id)))throw Error('Invalid row');
  }
  const fingerprint=JSON.stringify(data);
  if(loadingState===state&&fingerprint===lastResponse)return;
  if(dlg.open)dlg.close();
  one('#bibtext').textContent='';activePaper=undefined;
  publications=(data?.publications||[]).map(indexPaper);
  manuscripts=data?.manuscripts||[];
  catalogue=publications.slice().sort(byYear);
  loadingState=state;lastResponse=fingerprint;
  if(filter==='manuscript' && manuscripts.length===0 && state==='ok'){filter='all';setPath('all')}
  render();
}
async function refresh() {
  if(running)return;
  if(!PUBLICATIONS_ENDPOINT){applyFeed(null,'setup');return}
  running=true;
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),16000);
  try{
    const response=await fetch(PUBLICATIONS_ENDPOINT,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow',signal:controller.signal});
    if(!response.ok)throw Error('Publication service unavailable');
    applyFeed(await response.json(),'ok');
  }catch{applyFeed(null,'error')}
  finally{lastCheck=Date.now();running=false;clearTimeout(timer)}
}
refresh();
setInterval(()=>{if(!document.hidden)refresh()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()-lastCheck>=30000)refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
