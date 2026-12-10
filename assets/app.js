(() => {
  const cfg = window.MULTIPROGS_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const state = { releases: [], products: [], platform: 'all', query: '', lang: localStorage.getItem('mp-lang') || 'ru' };
  const words = {
    ru:{eyebrow:'ПРОГРАММЫ И ИГРЫ',headline:'Всё нужное — <span>в одном месте</span>',subheadline:'Приложения, игры и инструменты от независимых разработчиков.',catalogEyebrow:'КАТАЛОГ',catalogTitle:'Приложения и игры',all:'Все',android:'Android',games:'Игры',windows:'Windows',browser:'Расширения',tools:'Инструменты',loading:'Загружаем каталог…',howTitle:'Приложения публикуются через GitHub',howText:'Новые версии появляются в каталоге автоматически после публикации релиза в GitHub.',footer:'Каталог приложений и игр',search:'Поиск приложений и игр…',new:'Сначала новые',name:'По названию',downloads:'По загрузкам',contact:'Связаться',download:'Скачать',description:'Описание',versions:'Другие версии',noProducts:'Пока нет опубликованных приложений. Как только вы создадите релиз с описанием MultiProgs, он появится здесь автоматически.',noResults:'Ничего не найдено. Попробуйте изменить запрос или категорию.',back:'← Назад в каталог',notConfigured:'Сначала укажите owner и repo в файле config.js.',loadError:'Не удалось загрузить каталог GitHub. Проверьте публичность репозитория и настройки config.js.',downloadsCount:'загрузок',version:'Версия',published:'Опубликовано',requirements:'Требования'},
    en:{eyebrow:'APPS & GAMES',headline:'Everything you need — <span>in one place</span>',subheadline:'Apps, games and tools from independent developers.',catalogEyebrow:'CATALOG',catalogTitle:'Apps and games',all:'All',android:'Android',games:'Games',windows:'Windows',browser:'Extensions',tools:'Tools',loading:'Loading catalog…',howTitle:'Apps are published through GitHub',howText:'New versions appear automatically after a GitHub release is published.',footer:'Apps and games catalog',search:'Search apps and games…',new:'Newest first',name:'Name',downloads:'Most downloaded',contact:'Contact',download:'Download',description:'Description',versions:'Other versions',noProducts:'No apps have been published yet. Create a GitHub release with MultiProgs metadata and it will appear here automatically.',noResults:'No results. Try changing your search or category.',back:'← Back to catalog',notConfigured:'Set owner and repo in config.js first.',loadError:'Could not load GitHub releases. Check that the repository is public and config.js is correct.',downloadsCount:'downloads',version:'Version',published:'Published',requirements:'Requirements'}
  };
  const t = (k) => words[state.lang][k] || k;
  const esc = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = (s) => s ? new Intl.DateTimeFormat(state.lang==='ru'?'ru-RU':'en-US',{year:'numeric',month:'short',day:'numeric'}).format(new Date(s)) : '';
  const fmt = (n) => new Intl.NumberFormat(state.lang==='ru'?'ru-RU':'en-US').format(n||0);
  function metadata(body='') {
    const m = body.match(/<!--\s*multiprogs\s*([\s\S]*?)\s*-->/i);
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch { return null; }
  }
  function normalize(release) {
    const m = metadata(release.body);
    if (!m || !m.slug || !m.name) return null;
    const assets = (release.assets||[]).map(a=>({name:a.name,url:a.browser_download_url,size:a.size,downloads:a.download_count}));
    return {...m, slug:String(m.slug).toLowerCase(), version:m.version||release.tag_name, releaseName:release.name, publishedAt:release.published_at, htmlUrl:release.html_url, assets, prerelease:release.prerelease, totalDownloads:assets.reduce((n,a)=>n+(a.downloads||0),0), releaseId:release.id};
  }
  async function loadReleases() {
    if (!cfg.owner || !cfg.repo || cfg.owner.includes('YOUR_')) throw new Error('config');
    const cacheKey = `mp-releases-${cfg.owner}-${cfg.repo}`;
    try { const cached=JSON.parse(localStorage.getItem(cacheKey)||'null'); if(cached && Date.now()-cached.at < (cfg.cacheMinutes||10)*60000) return cached.items; } catch {}
    const all=[];
    for(let page=1;page<=3;page++){
      const res=await fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/releases?per_page=100&page=${page}`,{headers:{Accept:'application/vnd.github+json'}});
      if(!res.ok) throw new Error('github');
      const batch=await res.json(); all.push(...batch); if(batch.length<100) break;
    }
    try{localStorage.setItem(cacheKey,JSON.stringify({at:Date.now(),items:all}));}catch{}
    return all;
  }
  function prepare(releases){
    const grouped=new Map();
    releases.filter(r=>!r.draft&&!r.prerelease).map(normalize).filter(Boolean).forEach(r=>{
      const arr=grouped.get(r.slug)||[];arr.push(r);grouped.set(r.slug,arr);
    });
    return [...grouped.values()].map(arr=>{arr.sort((a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt));const latest=arr[0];return {...latest,versions:arr};}).sort((a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt));
  }
  function platformName(p){return ({android:t('android'),game:t('games'),windows:t('windows'),browser:t('browser'),tool:t('tools')})[p]||p||'App';}
  function iconHtml(p){return p.icon?`<img class="product-icon" src="${esc(p.icon)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=\'product-icon\'>${esc((p.name||'M').slice(0,1).toUpperCase())}</span>'">`:`<span class="product-icon">${esc((p.name||'M').slice(0,1).toUpperCase())}</span>`;}
  function render(){
    const detail=new URLSearchParams(location.search).get('app');
    if(detail){$('#hero').hidden=true;$('#catalogSection').hidden=true;$('#howto').hidden=true;$('#detail').hidden=false;renderDetail(detail);return;}
    $('#hero').hidden=false;$('#catalogSection').hidden=false;$('#howto').hidden=false;$('#detail').hidden=true;
    let items=state.products.filter(p=>(state.platform==='all'||p.platform===state.platform)&&(`${p.name} ${p.short||''} ${p.category||''}`).toLowerCase().includes(state.query));
    const sort=$('#sortSelect').value;
    if(sort==='name')items.sort((a,b)=>a.name.localeCompare(b.name));else if(sort==='downloads')items.sort((a,b)=>b.totalDownloads-a.totalDownloads);else items.sort((a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt));
    $('#resultCount').textContent=fmt(items.length);
    $('#status').hidden=true;
    $('#productGrid').innerHTML=items.length?items.map(p=>`<a class="product-card" href="?app=${encodeURIComponent(p.slug)}">${iconHtml(p)}<div class="product-info"><h3>${esc(p.name)}</h3><p>${esc(p.short||'')}</p><div class="meta"><span class="tag">${esc(platformName(p.platform))}</span>${p.version?`<span>${esc(p.version)}</span>`:''}</div></div></a>`).join(''):`<div class="empty">${state.products.length?t('noResults'):t('noProducts')}</div>`;
  }
  function renderDetail(slug){
    const p=state.products.find(x=>x.slug===slug);
    if(!p){$('#detail').innerHTML=`<a class="back-link" href="./">${t('back')}</a><div class="empty">${t('noResults')}</div>`;return;}
    const assets=p.assets||[];
    const assetHtml=assets.length?assets.map(a=>`<a class="download-btn" href="${esc(a.url)}" target="_blank" rel="noopener"><span>↓ ${esc(a.name)}</span><small>${(a.size/1048576).toFixed(1)} MB</small></a>`).join(''):`<p class="muted">В этом релизе нет файлов для скачивания.</p>`;
    const versions=p.versions.map(v=>`<div class="version-row"><strong>${esc(v.version)}</strong> <span class="muted">· ${date(v.publishedAt)}</span> <a href="${esc(v.htmlUrl)}" target="_blank" rel="noopener" class="back-link">GitHub ↗</a></div>`).join('');
    $('#detail').innerHTML=`<a class="back-link" href="./">${t('back')}</a><div class="detail-head">${iconHtml(p)}<div><h1>${esc(p.name)}</h1><p class="detail-sub">${esc(platformName(p.platform))} ${p.version?'· '+esc(p.version):''} ${p.publishedAt?'· '+date(p.publishedAt):''}</p></div></div><section class="detail-panel"><h2>${t('download')}</h2><div class="download-list">${assetHtml}</div></section><section class="detail-panel"><h2>${t('description')}</h2><div class="detail-description">${esc(p.description||p.short||'')}</div>${p.requirements?`<p class="detail-sub"><strong>${t('requirements')}:</strong> ${esc(p.requirements)}</p>`:''}</section>${p.versions.length>1?`<section class="detail-panel"><h2>${t('versions')}</h2>${versions}</section>`:''}<p class="muted" style="font-size:12px;margin-top:14px">${t('downloadsCount')}: ${fmt(p.totalDownloads)} · <a class="back-link" href="${esc(p.htmlUrl)}" target="_blank" rel="noopener">GitHub release ↗</a></p>`;
  }
  function setLang(){document.documentElement.lang=state.lang;document.querySelectorAll('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(words[state.lang][k])el.innerHTML=words[state.lang][k];});$('#searchInput').placeholder=t('search');$('#sortSelect').options[0].text=t('new');$('#sortSelect').options[1].text=t('name');$('#sortSelect').options[2].text=t('downloads');$('#contactLink').textContent=t('contact');$('#langToggle').textContent=state.lang==='ru'?'EN':'RU';render();}
  function initTheme(){const saved=localStorage.getItem('mp-theme');if(saved==='dark'||(!saved&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark';$('#themeToggle').textContent=document.documentElement.dataset.theme==='dark'?'☀':'☾';}
  $('#themeToggle').addEventListener('click',()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('mp-theme',dark?'dark':'light');$('#themeToggle').textContent=dark?'☀':'☾';});
  $('#langToggle').addEventListener('click',()=>{state.lang=state.lang==='ru'?'en':'ru';localStorage.setItem('mp-lang',state.lang);setLang();});
  $('#searchInput').addEventListener('input',e=>{state.query=e.target.value.trim().toLowerCase();render();});
  $('#sortSelect').addEventListener('change',render);
  $('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-platform]');if(!b)return;state.platform=b.dataset.platform;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));render();});
  window.addEventListener('popstate',render);
  document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#searchInput').focus();}});
  initTheme();setLang();
  loadReleases().then(r=>{state.releases=r;state.products=prepare(r);render();}).catch(err=>{$('#status').innerHTML=`<span class="error">${err.message==='config'?t('notConfigured'):t('loadError')}</span>`;});
})();
