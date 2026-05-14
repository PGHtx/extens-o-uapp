
(() => {
  if (window.__UAPPI_MASTER_GOOGLE_V120__) return;
  window.__UAPPI_MASTER_GOOGLE_V120__ = true;

  const STORE = 'uappi_master_google_v120';

  const DEFAULT_STATE = {
    running:false,
    mode:'audit_fix',
    source:'list',
    listUrl:null,
    listPage:1,
    expectedPage:1,
    sessionStarted:false,
    pageQueue:[],
    queueIndex:0,
    txtQueue:[],
    txtIndex:0,
    done:[],
    fixed:[],
    issues:[],
    warnings:[],
    failed:[],
    targetId:null,
    logs:[],
    lastTxt:''
  };

  let state = {...DEFAULT_STATE};

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const root = () => location.origin + '/wapstore/produto/gerenciamento/';
  const googleUrl = id => root() + 'editar-google/' + id;

  function save(){ try{ sessionStorage.setItem(STORE, JSON.stringify(state)); }catch(e){} }
  function load(){ try{ const r=sessionStorage.getItem(STORE); if(r) state={...DEFAULT_STATE,...JSON.parse(r)}; }catch(e){} }

  function norm(s){
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'')
      .replace(/\s+/g,' ')
      .trim()
      .toLowerCase();
  }

  function log(msg){
    const t = new Date().toLocaleTimeString('pt-BR');
    state.logs.unshift('['+t+'] '+msg);
    state.logs = state.logs.slice(0,120);
    save();
    render();
  }

  function currentId(){
    const m = location.pathname.match(/\/(?:editar|editar-google|editar-seo|editar-caracteristica|editar-dimensao)\/(\d+)/);
    return m ? m[1] : null;
  }

  function isList(){
    const p = location.pathname;
    return p.includes('/wapstore/produto/gerenciamento') && !p.includes('/editar');
  }

  function pageAtualDaLista(){
    const p = location.pathname.match(/\/wapstore\/produto\/gerenciamento\/(\d+)(?:\/|$|\?)/);
    if(p) return Number(p[1]);
    const q = location.href.match(/[?&](?:page|pagina|p)=([0-9]+)/i);
    if(q) return Number(q[1]);
    return 1;
  }

  function listUrlByPage(page){
    return root() + Math.max(1, Number(page || 1));
  }

  function visible(el){
    if(!el || el.closest('#uappiMasterGoogle')) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return !!(r.width || r.height) && cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  async function waitFor(fn, timeout=7000, interval=180){
    const start = Date.now();
    while(Date.now() - start < timeout){
      try{
        const r = fn();
        if(r) return r;
      }catch(e){}
      await sleep(interval);
    }
    try{ return fn() || null; }catch(e){ return null; }
  }

  function addUnique(listName, item, key='id'){
    const list = state[listName] || [];
    const value = String(item[key] || '');
    if(!list.some(x => String(x[key] || '') === value)){
      list.unshift(item);
      state[listName] = list.slice(0,10000);
      save();
    }
  }

  function parseIdsFromTxt(txt){
    const found = [];
    const seen = new Set();
    const re = /ID:\s*([0-9]+)/gi;
    let m;
    while((m = re.exec(txt || ''))){
      const id = String(m[1]).trim();
      if(id && !seen.has(id)){
        seen.add(id);
        found.push(id);
      }
    }

    if(!found.length){
      const nums = String(txt || '').match(/\b[0-9]{3,8}\b/g) || [];
      for(const id of nums){
        if(!seen.has(id)){
          seen.add(id);
          found.push(id);
        }
      }
    }
    return found;
  }

  function captureIds(){
    const ids = [];
    const seen = new Set();

    for(const a of [...document.querySelectorAll('a[href]')]){
      const href = a.href || '';
      if(!href.includes('/wapstore/produto/gerenciamento/')) continue;
      const m = href.match(/\/editar\/(\d+)/);
      if(!m) continue;
      const id = m[1];
      if(!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }

    return ids;
  }

  async function captureListQueue(){
    for(let i=1;i<=6;i++){
      const ids = captureIds().filter(id => !state.done.includes(String(id)));

      if(ids.length){
        const actual = pageAtualDaLista();

        if(!state.sessionStarted){
          state.listPage = actual;
          state.expectedPage = actual;
          state.sessionStarted = true;
        }

        state.listUrl = listUrlByPage(state.expectedPage || state.listPage || actual);
        state.pageQueue = ids;
        state.queueIndex = 0;
        save();

        log('Página '+(state.expectedPage || state.listPage)+' capturada com '+ids.length+' produtos.');
        return ids;
      }

      await sleep(350);
      log('Aguardando produtos da lista '+i+'/6.');
    }

    state.pageQueue = [];
    state.queueIndex = 0;
    save();
    return [];
  }

  function nextListId(){
    while(state.queueIndex < state.pageQueue.length){
      const id = state.pageQueue[state.queueIndex++];
      save();
      if(id && !state.done.includes(String(id))) return id;
    }
    return null;
  }

  function nextTxtId(){
    while(state.txtIndex < state.txtQueue.length){
      const id = state.txtQueue[state.txtIndex++];
      save();
      if(id && !state.done.includes(String(id))) return id;
    }
    return null;
  }

  function markDone(id){
    if(id && !state.done.includes(String(id))){
      state.done.push(String(id));
      state.done = state.done.slice(-10000);
      save();
    }
  }

  function markFailed(id, reason){
    addUnique('failed', {
      id:String(id || '-'),
      reason:reason || 'Erro não especificado',
      date:new Date().toLocaleString('pt-BR')
    });
  }

  function goProduct(id){
    state.running = true;
    state.targetId = String(id);
    save();
    log('Abrindo produto '+id+'.');
    window.location.assign(googleUrl(id));
    return 'nav';
  }

  async function goNext(){
    if(state.source === 'txt'){
      const id = nextTxtId();
      if(id) return goProduct(id);

      state.running = false;
      state.targetId = null;
      save();
      log('Fila TXT finalizada. Feitos: '+state.done.length+'/'+state.txtQueue.length+'.');
      return 'done';
    }

    const id = nextListId();
    if(id) return goProduct(id);

    const atual = Math.max(1, Number(state.expectedPage || state.listPage || 1));
    const prox = atual + 1;

    log('Fila da página '+atual+' terminou. Indo para gerenciamento/'+prox+'.');

    state.pageQueue = [];
    state.queueIndex = 0;
    state.targetId = null;
    state.listPage = prox;
    state.expectedPage = prox;
    state.listUrl = listUrlByPage(prox);
    save();

    window.location.assign(listUrlByPage(prox));
    return 'nav';
  }

  // ========================
  // CAMPOS TRAVADOS
  // ========================

  function isField(el){
    return !!el && el.matches?.('input:not([type=hidden]),textarea,select');
  }

  function inputCandidates(){
    return [...document.querySelectorAll('input:not([type=hidden]), textarea, select')]
      .filter(el => !el.closest('#uappiMasterGoogle'));
  }

  function fieldAfterExactLabelStrict(labelText){
    const target = norm(labelText);
    const all = [...document.querySelectorAll('label,div,span,p,strong,b,td,th,input,textarea,select')]
      .filter(el => !el.closest('#uappiMasterGoogle'));

    for(let i=0;i<all.length;i++){
      const el = all[i];

      if(!el.matches('label,div,span,p,strong,b,td,th')) continue;

      const text = norm(el.innerText || el.textContent || '');
      if(text !== target) continue;

      const direct = el.querySelector?.('input:not([type=hidden]),textarea,select');
      if(isField(direct)) return direct;

      const parentDirect = el.parentElement?.querySelector?.('input:not([type=hidden]),textarea,select');
      if(isField(parentDirect)) return parentDirect;

      for(let j=i+1;j<Math.min(all.length,i+18);j++){
        const n = all[j];

        if(n.matches?.('label,div,span,p,strong,b,td,th')){
          const nt = norm(n.innerText || n.textContent || '');

          if(
            j > i+1 &&
            (nt === 'title' || nt === 'link canonical' || nt === 'google description' || nt === 'categoria google')
          ){
            break;
          }
        }

        if(isField(n)) return n;

        const inside = n.querySelector?.('input:not([type=hidden]),textarea,select');
        if(isField(inside)) return inside;
      }
    }
    return null;
  }

  function titleField(){ return fieldAfterExactLabelStrict('Title'); }
  function canonicalField(){ return fieldAfterExactLabelStrict('Link canonical'); }
  function descField(){ return fieldAfterExactLabelStrict('Google Description'); }

  function val(el){
    if(!el) return '';

    if(el.tagName === 'SELECT'){
      return (el.options[el.selectedIndex]?.text || el.value || '').trim();
    }

    const value = String(el.value ?? '').trim();
    if(value) return value;

    const attrValue = String(el.getAttribute('value') || '').trim();
    if(attrValue) return attrValue;

    return String(el.textContent || '').trim();
  }

  function setVal(el,value){
    if(!el) return false;

    el.scrollIntoView({block:'center'});
    el.focus();

    if(el.tagName === 'SELECT'){
      let ok = false;
      for(const opt of [...el.options]){
        if(norm(opt.text).includes(norm(value)) || norm(opt.value).includes(norm(value))){
          el.value = opt.value;
          ok = true;
          break;
        }
      }
      if(!ok) return false;
    }else{
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto,'value')?.set;
      if(setter) setter.call(el,value);
      else el.value = value;
    }

    ['input','change','keyup','blur'].forEach(ev => el.dispatchEvent(new Event(ev,{bubbles:true})));
    return true;
  }

  function cleanName(name){
    return String(name || '')
      .replace(/\s+/g,' ')
      .replace(/\b(original|produto novo|novo produto)\b/ig,'')
      .replace(/\s{2,}/g,' ')
      .trim();
  }

  function productName(){
    const txt = document.body.innerText || '';
    const m = txt.match(/Nome do Produto:\s*([^\n\r]+)/i);
    if(m && m[1]) return cleanName(m[1]);

    const heads = [...document.querySelectorAll('h1,h2,h3,strong,b')]
      .filter(el => !el.closest('#uappiMasterGoogle'))
      .map(el => (el.innerText || el.textContent || '').trim())
      .filter(t => {
        const n = norm(t);
        if(!t || t.length < 5 || t.length > 220) return false;
        if(n === 'title' || n === 'link canonical' || n === 'google description') return false;
        if(n.includes('categoria google')) return false;
        return true;
      });

    if(heads[0]) return cleanName(heads[0]);

    return cleanName((document.title || 'Produto').replace(/\s*-\s*Uappi.*/i,''));
  }

  function slugify(text){
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'')
      .toLowerCase()
      .replace(/&/g,' e ')
      .replace(/[^a-z0-9]+/g,'-')
      .replace(/^-+|-+$/g,'')
      .replace(/--+/g,'-');
  }

  function makeCanonical(name){
    return location.origin.replace(/\/+$/,'') + '/' + slugify(name);
  }

  function limit155(text){
    let txt = String(text || '').replace(/\s+/g,' ').trim();
    if(txt.length <= 155) return txt;

    const cut = txt.slice(0,156);
    const last = cut.lastIndexOf(' ');
    txt = cut.slice(0,last > 110 ? last : 155).replace(/[,.!?;:]$/,'').trim();

    return txt.endsWith('.') ? txt : txt + '.';
  }

  function benefitFor(name){
    const n = norm(name);

    if(n.includes('afiador') && n.includes('corrente')) return 'Afiação precisa, rápida e eficiente para maior desempenho e durabilidade da corrente.';
    if(n.includes('serra circular')) return 'Corte preciso, alto desempenho e praticidade para trabalhos profissionais e uso intenso.';
    if(n.includes('serra')) return 'Corte preciso, desempenho eficiente e praticidade para trabalhos profissionais.';
    if(n.includes('motosserra')) return 'Potência, segurança e desempenho para cortes rápidos, precisos e eficientes.';
    if(n.includes('furadeira') || n.includes('parafusadeira')) return 'Alta performance, praticidade e controle para perfurações e fixações com eficiência.';
    if(n.includes('chave de impacto')) return 'Alto torque, resistência e desempenho para apertos e remoções com eficiência.';
    if(n.includes('esmerilhadeira')) return 'Potência, resistência e praticidade para cortes, desbastes e acabamentos profissionais.';
    if(n.includes('climatizador')) return 'Conforto, eficiência e praticidade para ambientes mais frescos e agradáveis.';
    if(n.includes('carregador')) return 'Recarga eficiente, segurança e praticidade para manter seus equipamentos sempre prontos.';
    if(n.includes('broca')) return 'Perfuração precisa, resistência e ótimo acabamento em aplicações profissionais.';
    if(n.includes('disco')) return 'Corte eficiente, alta durabilidade e desempenho seguro em diferentes aplicações.';
    if(n.includes('talha') || n.includes('guincho')) return 'Elevação segura, resistência e desempenho para movimentação de cargas.';
    if(n.includes('lixadeira')) return 'Acabamento uniforme, praticidade e desempenho para trabalhos com mais precisão.';
    if(n.includes('compressor')) return 'Pressão estável, resistência e desempenho para aplicações profissionais e uso contínuo.';

    return 'Qualidade, resistência e ótimo desempenho para uso profissional e no dia a dia.';
  }

  function makeDescription(name){
    const clean = cleanName(name);
    return limit155(`${clean}. ${benefitFor(clean)}`);
  }

  // ========================
  // CATEGORIA FORCE
  // ========================

  function categoriaLabel(){
    return [...document.querySelectorAll('label,div,span,p,strong,b,td,th')]
      .filter(el => !el.closest('#uappiMasterGoogle'))
      .find(el => norm(el.innerText || el.textContent || '').includes('categoria google')) || null;
  }

  function categoriaRoot(){
    const label = categoriaLabel();
    if(!label) return null;

    let cur = label;
    let best = label;

    for(let i=0;i<10;i++){
      if(!cur.parentElement) break;
      cur = cur.parentElement;

      const txt = norm(cur.innerText || '');
      const count = cur.querySelectorAll('a,li,div,span,label').length;

      if(txt.includes('categoria google') && txt.includes('inicio') && count >= 3){
        best = cur;
      }
    }
    return best;
  }

  function linhasCategoria(){
    const root = categoriaRoot();
    if(!root) return [];
    return (root.innerText || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  }

  function breadcrumbLine(){
    const lines = linhasCategoria();
    const idx = lines.findIndex(x => norm(x).includes('categoria google'));
    if(idx >= 0 && lines[idx+1]) return lines[idx+1];

    return lines.find(x => norm(x).startsWith('inicio')) || '';
  }

  function categoryCasa(){
    const b = norm(breadcrumbLine());
    return b.includes('inicio') && b.includes('casa') && b.includes('jardim');
  }

  function categoryOtherReal(){
    const b = norm(breadcrumbLine());
    if(!b) return false;
    if(b === 'inicio') return false;
    if(b.includes('casa') && b.includes('jardim')) return false;
    return b.includes('inicio') && b.includes('/');
  }

  function categoriaStatus(){
    if(!categoriaLabel()) return 'Categoria Google não encontrada';
    if(categoryCasa()) return 'Casa e jardim selecionado';
    const b = breadcrumbLine();
    return b ? 'Categoria atual: '+b : 'Categoria sem breadcrumb detectado';
  }

  function isCasaJardimRow(el){
    const raw = (el.innerText || el.textContent || '').trim();
    const t = norm(raw);

    if(!raw || raw.length > 120) return false;

    return t === 'casa e jardim' || t === 'casa e jardim >' || t === 'casa e jardim ›';
  }

  function findCasaJardimRows(){
    const root = categoriaRoot();
    const scope = root
      ? [root, ...root.querySelectorAll('a,button,li,div,span,label')]
      : [...document.querySelectorAll('a,button,li,div,span,label')];

    return scope
      .filter(el => !el.closest('#uappiMasterGoogle'))
      .filter(el => {
        try{
          const r = el.getBoundingClientRect();
          if(!r.width || !r.height) return false;
        }catch(e){ return false; }
        return isCasaJardimRow(el);
      })
      .sort((a,b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (ra.width*ra.height) - (rb.width*rb.height);
      });
  }

  async function clickElementHard(el){
    if(!el) return false;

    const targets = [el, el.parentElement, el.closest('li'), el.closest('a'), el.closest('div')].filter(Boolean);
    const uniq = [...new Set(targets)];

    for(const target of uniq){
      try{
        target.scrollIntoView({block:'center'});
        await sleep(180);

        const r = target.getBoundingClientRect();
        const x = Math.floor(r.left + Math.min(Math.max(20, r.width * 0.15), r.width - 5));
        const y = Math.floor(r.top + r.height / 2);

        ['mouseover','mousedown','mouseup','click'].forEach(type => {
          target.dispatchEvent(new MouseEvent(type, {bubbles:true,cancelable:true,view:window,clientX:x,clientY:y}));
        });

        target.click?.();

        const atPoint = document.elementFromPoint(x,y);
        if(atPoint && atPoint !== target){
          atPoint.dispatchEvent(new MouseEvent('click', {bubbles:true,cancelable:true,view:window,clientX:x,clientY:y}));
          atPoint.click?.();
        }

        await sleep(450);
        if(categoryCasa()) return true;
      }catch(e){}
    }

    return categoryCasa();
  }

  async function clickCasaJardim(){
    if(categoryCasa()){
      log('Categoria Casa e jardim já está selecionada.');
      return false;
    }

    if(categoryOtherReal()){
      log('Categoria real diferente existe. Mantida.');
      return false;
    }

    const label = categoriaLabel();
    if(label){
      label.scrollIntoView({block:'center'});
      await sleep(300);
    }else{
      log('Label Categoria Google não encontrado.');
    }

    for(let tentativa=1; tentativa<=45; tentativa++){
      const rows = findCasaJardimRows();

      if(rows.length){
        log('Linha Casa e jardim encontrada. Tentando selecionar.');

        for(const row of rows.slice(0,4)){
          const ok = await clickElementHard(row);
          if(ok){
            log('Categoria Casa e jardim confirmada.');
            return true;
          }
        }

        log('Casa e jardim clicada, mas breadcrumb não confirmou ainda.');
        return true;
      }

      window.scrollBy(0,260);
      await sleep(180);
    }

    log('Casa e jardim não encontrada na lista.');
    return false;
  }

  function clickSave(){
    const buttons = [...document.querySelectorAll('a,button,[role="button"],input[type=submit],input[type=button]')]
      .filter(visible)
      .reverse();

    for(const b of buttons){
      const t = norm(b.innerText || b.textContent || b.value || b.title || b.getAttribute('aria-label') || '');
      if(t.includes('enviar') || t.includes('salvar') || t.includes('gravar')){
        b.scrollIntoView({block:'center'});
        b.click();
        return true;
      }
    }
    return false;
  }

  async function waitGoogle(){
    return await waitFor(() => {
      const txt = norm(document.body.innerText || '');
      return txt.includes('title') ||
        txt.includes('link canonical') ||
        txt.includes('google description') ||
        txt.includes('categoria google');
    },7000,200);
  }

  async function waitSuccess(){
    return await waitFor(() => {
      const txt = norm(document.body.innerText || '');
      return txt.includes('atualizado com sucesso') ||
        txt.includes('salvo com sucesso') ||
        txt.includes('sucesso');
    },6000,250);
  }

  function validateProduct(){
    const name = productName();

    const titleEl = titleField();
    const canonicalEl = canonicalField();
    const descEl = descField();

    const result = {
      id: currentId(),
      name,
      issues:[],
      warnings:[],
      values:{
        title:titleEl ? val(titleEl) : '',
        canonical:canonicalEl ? val(canonicalEl) : '',
        description:descEl ? val(descEl) : '',
        category:categoriaStatus()
      },
      fields:{
        title: !!titleEl,
        canonical: !!canonicalEl,
        description: !!descEl,
        category: !!categoriaLabel()
      }
    };

    if(!titleEl) result.issues.push('Title não encontrado');
    else if(!val(titleEl)) result.issues.push('Title vazio');

    if(!canonicalEl) result.issues.push('Link canonical não encontrado');
    else if(!val(canonicalEl)) result.issues.push('Canonical vazio');

    if(!descEl) result.issues.push('Google Description não encontrado');
    else if(!val(descEl)) result.issues.push('Google Description vazio');

    if(!categoriaLabel()) result.warnings.push('Categoria Google não encontrada');
    else if(!categoryCasa()) result.warnings.push('Casa e jardim não confirmado ('+categoriaStatus()+')');

    return result;
  }

  async function fixProduct(){
    const id = currentId();
    const name = productName();
    let changed = false;

    const titleEl = titleField();
    const canonicalEl = canonicalField();
    const descEl = descField();

    const cat = await clickCasaJardim();
    if(cat) changed = true;

    if(titleEl && !val(titleEl)){
      setVal(titleEl, name);
      changed = true;
      log('Title preenchido com nome do produto.');
    }else if(!titleEl){
      log('Title não encontrado. Não mexi.');
    }

    if(canonicalEl && !val(canonicalEl)){
      setVal(canonicalEl, makeCanonical(name));
      changed = true;
      log('Canonical preenchido com link gerado.');
    }else if(!canonicalEl){
      log('Link canonical não encontrado. Não mexi.');
    }

    if(descEl){
      const desc = makeDescription(name);
      if(val(descEl) !== desc){
        setVal(descEl, desc);
        changed = true;
        log('Google Description preenchida/substituída.');
      }
    }else{
      log('Google Description não encontrado. Não mexi.');
    }

    if(!changed){
      return {changed:false, saved:false};
    }

    if(!clickSave()){
      markFailed(id, 'Botão salvar não encontrado');
      return {changed:true, saved:false};
    }

    await waitSuccess();
    await sleep(500);
    return {changed:true, saved:true};
  }

  async function processProduct(){
    const id = currentId();

    if(state.targetId && String(id) !== String(state.targetId)){
      log('Produto diferente do esperado. Esperado '+state.targetId+' atual '+id+'.');
      return goProduct(state.targetId);
    }

    await waitGoogle();

    const before = validateProduct();

    if(state.mode === 'audit'){
      if(before.issues.length){
        addUnique('issues', {
          id:before.id || id,
          name:before.name,
          issues:before.issues,
          date:new Date().toLocaleString('pt-BR')
        });
        log('ERRO: '+before.name+' -> '+before.issues.join(' | '));
      }else{
        log('OK campos: '+before.name);
      }

      if(before.warnings.length){
        addUnique('warnings', {
          id:before.id || id,
          name:before.name,
          warnings:before.warnings,
          date:new Date().toLocaleString('pt-BR')
        });
        log('AVISO: '+before.name+' -> '+before.warnings.join(' | '));
      }

      markDone(id);
      state.targetId = null;
      save();
      return await goNext();
    }

    const fix = await fixProduct();

    const after = validateProduct();

    if(after.issues.length){
      addUnique('issues', {
        id:after.id || id,
        name:after.name,
        issues:after.issues,
        date:new Date().toLocaleString('pt-BR')
      });
    }

    if(after.warnings.length){
      addUnique('warnings', {
        id:after.id || id,
        name:after.name,
        warnings:after.warnings,
        date:new Date().toLocaleString('pt-BR')
      });
    }

    if(fix.saved || fix.changed){
      addUnique('fixed', {
        id:id || after.id,
        name:after.name,
        changed:fix.changed,
        saved:fix.saved,
        date:new Date().toLocaleString('pt-BR')
      });
      log('Processado/corrigido: '+after.name);
    }else{
      log('Sem alteração necessária: '+after.name);
    }

    markDone(id);
    state.targetId = null;
    save();

    return await goNext();
  }

  async function nextPage(){
    const atual = Math.max(1, Number(state.expectedPage || state.listPage || pageAtualDaLista() || 1));
    const prox = atual + 1;

    state.pageQueue = [];
    state.queueIndex = 0;
    state.targetId = null;
    state.listPage = prox;
    state.expectedPage = prox;
    state.listUrl = listUrlByPage(prox);
    save();

    log('Indo para próxima página por URL: gerenciamento/'+prox+'.');
    window.location.assign(listUrlByPage(prox));
    return 'nav';
  }

  async function startRun(){
    state.running = true;
    save();

    if(currentId()) return await processProduct();

    if(state.source === 'txt'){
      if(!state.txtQueue.length){
        log('Cole/carregue um TXT antes de iniciar em modo TXT.');
        return;
      }

      const id = nextTxtId();

      if(!id){
        state.running = false;
        save();
        log('Fila TXT finalizada.');
        return;
      }

      return goProduct(id);
    }

    if(isList()){
      const actual = pageAtualDaLista();

      if(!state.sessionStarted){
        state.listPage = actual;
        state.expectedPage = actual;
        state.sessionStarted = true;
        save();
      }

      const expected = Math.max(1, Number(state.expectedPage || state.listPage || actual));

      if(actual !== expected){
        log('ANTI-PULO: página atual '+actual+' diferente da esperada '+expected+'. Voltando.');
        window.location.assign(listUrlByPage(expected));
        return 'nav';
      }

      state.listPage = expected;
      state.listUrl = listUrlByPage(expected);
      save();

      if(!state.pageQueue.length || state.queueIndex >= state.pageQueue.length){
        const q = await captureListQueue();
        if(!q.length) return await nextPage();
      }

      const id = nextListId();
      if(!id) return await nextPage();

      return goProduct(id);
    }

    log('Abra a lista de produtos ou carregue um TXT.');
  }

  function loadTxtFromBox(){
    const box = document.getElementById('txtAuditBox');
    const txt = box ? box.value : state.lastTxt || '';
    const ids = parseIdsFromTxt(txt);

    state.lastTxt = txt;
    state.txtQueue = ids;
    state.txtIndex = 0;
    state.done = [];
    state.fixed = [];
    state.issues = [];
    state.warnings = [];
    state.failed = [];
    state.targetId = null;
    state.source = 'txt';
    state.running = false;
    save();

    log('TXT carregado: '+ids.length+' IDs encontrados.');
    render();
  }

  function resetAll(){
    const keepTxt = state.lastTxt || '';
    state = {...DEFAULT_STATE, lastTxt: keepTxt};
    const p = isList() ? pageAtualDaLista() : 1;
    state.listPage = p;
    state.expectedPage = p;
    state.sessionStarted = isList();
    save();
    log('Execução zerada.');
    render();
  }

  function exportReport(){
    const linhas = [
      'UAPPI MASTER GOOGLE v12.0',
      'Modo: '+state.mode,
      'Fonte: '+state.source,
      'Feitos: '+state.done.length,
      'Corrigidos: '+state.fixed.length,
      'Erros campo: '+state.issues.length,
      'Avisos categoria: '+state.warnings.length,
      'Falhas técnicas: '+state.failed.length,
      '',
      '=== CORRIGIDOS / PROCESSADOS ===',
      '',
      ...state.fixed.map((x,i)=>[
        (i+1)+'. '+x.name,
        'ID: '+x.id,
        'Alterou: '+x.changed,
        'Salvou: '+x.saved,
        'Data: '+x.date,
        '----------------------------------------'
      ].join('\n')),
      '',
      '=== ERROS DE CAMPO ===',
      '',
      ...state.issues.map((x,i)=>[
        (i+1)+'. '+x.name,
        'ID: '+x.id,
        'Erros: '+x.issues.join(' | '),
        'Data: '+x.date,
        '----------------------------------------'
      ].join('\n')),
      '',
      '=== AVISOS DE CATEGORIA ===',
      '',
      ...state.warnings.map((x,i)=>[
        (i+1)+'. '+x.name,
        'ID: '+x.id,
        'Avisos: '+x.warnings.join(' | '),
        'Data: '+x.date,
        '----------------------------------------'
      ].join('\n')),
      '',
      '=== FALHAS TÉCNICAS ===',
      '',
      ...state.failed.map((x,i)=>[
        (i+1)+'. ID '+x.id,
        'Erro: '+x.reason,
        'Data: '+x.date,
        '----------------------------------------'
      ].join('\n'))
    ];

    const blob = new Blob([linhas.join('\n')], {type:'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uappi_master_google_relatorio.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  function render(){
    let p = document.getElementById('uappiMasterGoogle');

    if(!p){
      p = document.createElement('div');
      p.id = 'uappiMasterGoogle';
      document.body.appendChild(p);
      drag(p);
    }

    p.innerHTML = `
      <h2>UAPPI MASTER Google v12.0</h2>
      <div class="card">
        <b>Modo:</b> ${state.mode}<br>
        <b>Fonte:</b> ${state.source}<br>
        <b>Fila lista:</b> ${state.queueIndex}/${state.pageQueue.length}<br>
        <b>Fila TXT:</b> ${state.txtIndex}/${state.txtQueue.length}<br>
        <b>Feitos:</b> ${state.done.length}<br>
        <b>Corrigidos:</b> ${state.fixed.length}<br>
        <b>Erros campo:</b> ${state.issues.length}<br>
        <b>Avisos cat.:</b> ${state.warnings.length}<br>
        <b>Falhas:</b> ${state.failed.length}<br>
        <b>Alvo:</b> ${state.targetId || '-'}<br>
        <b>Página esperada:</b> ${state.expectedPage || state.listPage || 1}
      </div>

      <select id="modeSelect">
        <option value="audit">Somente auditar</option>
        <option value="audit_fix">Auditar + corrigir</option>
      </select>

      <select id="sourceSelect">
        <option value="list">Varrer lista/páginas</option>
        <option value="txt">Corrigir por TXT</option>
      </select>

      <textarea id="txtAuditBox" placeholder="Cole aqui o TXT da auditoria para corrigir só os IDs...">${state.lastTxt || ''}</textarea>

      <button class="blue" id="btnLoadTxt">Carregar TXT</button>
      <button class="green" id="btnStart">Iniciar</button>
      <button class="green" id="btnStep">Próximo passo</button>
      <button class="gray" id="btnExport">Baixar relatório TXT</button>
      <button class="red" id="btnStop">Parar agora</button>
      <button class="gray" id="btnReset">Zerar execução</button>
      <button class="gray" id="btnClear">Limpar log</button>
      <button class="gray" id="btnClose">Fechar painel</button>

      <div id="logs">${state.logs.join('<br>')}</div>
    `;

    const modeSelect = document.getElementById('modeSelect');
    modeSelect.value = state.mode || 'audit_fix';
    modeSelect.onchange = () => {
      state.mode = modeSelect.value;
      save();
      render();
    };

    const sourceSelect = document.getElementById('sourceSelect');
    sourceSelect.value = state.source || 'list';
    sourceSelect.onchange = () => {
      state.source = sourceSelect.value;
      save();
      render();
    };

    document.getElementById('btnLoadTxt').onclick = () => loadTxtFromBox();

    document.getElementById('btnStart').onclick = () => {
      const box = document.getElementById('txtAuditBox');
      if(state.source === 'txt' && box && box.value && (!state.txtQueue.length || box.value !== state.lastTxt)){
        loadTxtFromBox();
      }
      state.running = true;
      save();
      startRun();
    };

    document.getElementById('btnStep').onclick = () => startRun();

    document.getElementById('btnExport').onclick = () => exportReport();

    document.getElementById('btnStop').onclick = () => {
      state.running = false;
      save();
      log('PARADO.');
    };

    document.getElementById('btnReset').onclick = () => resetAll();

    document.getElementById('btnClear').onclick = () => {
      state.logs = [];
      save();
      render();
    };

    document.getElementById('btnClose').onclick = () => {
      state.running = false;
      save();
      document.getElementById('uappiMasterGoogle')?.remove();
    };
  }

  function drag(panel){
    if(panel.dataset.dragReady) return;
    panel.dataset.dragReady = '1';

    let down = false, ox = 0, oy = 0;

    panel.addEventListener('mousedown', e => {
      if(['BUTTON','TEXTAREA','SELECT','OPTION'].includes(e.target.tagName)) return;
      down = true;
      ox = e.clientX - panel.offsetLeft;
      oy = e.clientY - panel.offsetTop;
    });

    document.addEventListener('mouseup', () => down = false);

    document.addEventListener('mousemove', e => {
      if(!down) return;
      panel.style.left = (e.clientX - ox) + 'px';
      panel.style.top = (e.clientY - oy) + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    });
  }

  chrome.runtime.onMessage.addListener((msg,sender,sendResponse) => {
    if(msg.action === 'open'){
      render();
      sendResponse?.({ok:true});
      return true;
    }

    if(msg.action === 'start'){
      render();
      state.running = true;
      save();
      startRun();
      sendResponse?.({ok:true});
      return true;
    }

    if(msg.action === 'stop'){
      state.running = false;
      save();
      log('PARADO.');
      sendResponse?.({ok:true});
      return true;
    }
  });

  load();

  if(state.running){
    render();
    if(currentId()) setTimeout(processProduct,900);
    else setTimeout(startRun,900);
  }
})();
