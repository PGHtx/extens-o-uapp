
function status(t){
  const el=document.getElementById('status');
  if(el) el.textContent=t;
}

async function send(action){
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});

  if(!tab?.id){
    status('Aba não encontrada');
    return;
  }

  try{
    await chrome.tabs.sendMessage(tab.id,{action});
    status('Enviado: '+action);
  }catch(e){
    try{
      await chrome.scripting.insertCSS({
        target:{tabId:tab.id},
        files:['styles.css']
      });
    }catch(_){}

    try{
      await chrome.scripting.executeScript({
        target:{tabId:tab.id},
        files:['content.js']
      });

      await new Promise(r=>setTimeout(r,350));

      await chrome.tabs.sendMessage(tab.id,{action});
      status('Ativado: '+action);
    }catch(err){
      status('Falhou: '+err.message);
    }
  }
}

document.addEventListener('DOMContentLoaded',()=>{
  document.getElementById('open').onclick=()=>send('open');
  document.getElementById('start').onclick=()=>send('start');
  document.getElementById('stop').onclick=()=>send('stop');
});
