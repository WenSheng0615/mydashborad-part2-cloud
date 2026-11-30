let currentFolderId = 'root';
let layoutMode = matchMedia('(max-width:768px)').matches ? 'list' : 'grid';
let driveSort='name';
const driveFolderNames=new Map([['root','我的雲端硬碟']]);
document.addEventListener('DOMContentLoaded',()=>switchLayout(layoutMode));
let currentFilesData = [];
let folderStack = [];
let currentSelectedFileId = null;
let currentSelectedFileName = "";

// 點擊空白處清除預覽
function handleContainerClick(event) {
    if (event.target.classList.contains('grid-files') ||
        event.target.classList.contains('file-container-wrapper') ||
        event.target.classList.contains('list-files')) {
        document.querySelectorAll('.file-card').forEach(el => el.classList.remove('selected'));
        currentSelectedFileId = null;
        currentSelectedFileName = "";
        document.getElementById('preview-area').innerHTML = `
            <div class="preview-placeholder">
                <i class="fa-regular fa-file" style="font-size:4rem; opacity:0.3; margin-bottom:15px;"></i>
                <p>點選檔案以檢視預覽</p>
            </div>`;
    }
}

function switchLayout(mode) {
    layoutMode = mode;
    const c = document.getElementById('file-container');
    document.getElementById('btn-grid').classList.toggle('active', mode === 'grid');
    document.getElementById('btn-list').classList.toggle('active', mode === 'list');
    c.className = mode === 'grid' ? 'grid-files' : 'list-files';
    document.getElementById('btn-grid').setAttribute('aria-pressed',String(mode==='grid'));
    document.getElementById('btn-list').setAttribute('aria-pressed',String(mode==='list'));
    renderFiles(currentFilesData);
}

async function applyFilters() {
    const type = document.getElementById('filter-type').value;
    const q = document.getElementById('drive-search').value;
    return loadFiles(currentFolderId, q, type);
}

async function loadFiles(fid = 'root', q = '', type = '') {
    finishDriveTouchDrag();
    const c = document.getElementById('file-container');
    const btnBack = document.getElementById('btn-back');

    c.replaceChildren(FlowUI.skeleton());

    if (fid !== 'root') btnBack.disabled = false; else btnBack.disabled = true;
    currentFolderId = fid;
    
    // 更新路徑顯示
    const pathEl = document.getElementById('current-path');
    if (pathEl) {
        pathEl.textContent = [...folderStack.map(id=>driveFolderNames.get(id)||'資料夾'),driveFolderNames.get(fid)||'資料夾'].join(' / ');
        pathEl.style.cursor = "pointer";
        pathEl.onclick = () => {
            navigator.clipboard.writeText(fid);
            showAlert("通知", "資料夾 ID 已複製到剪貼簿");
        };
    }

    try {
        const params = new URLSearchParams({folder_id: fid, query: q, file_type: type});
        const data = await FlowUI.request(`/api/drive/files?${params}`);

        if (data.error && data.error.includes("Login")) {
            c.innerHTML = `<div style="text-align:center; padding:50px;"><p>請先登入 Google</p></div>`;
            return;
        }

        currentFilesData = data.files || [];
        document.getElementById('data-source').textContent=`${currentFilesData.length} 個項目`;
        currentSelectedFileId=null;currentSelectedFileName='';closeDrivePreview();
        if (!currentFilesData.length) {
            c.innerHTML = `<div style="text-align:center; padding:50px; color:#666;"><p>此資料夾為空</p></div>`;
            return;
        }
        renderFiles(currentFilesData);
    } catch (e) { if(FlowUI.connectionPrompt(c,e))return; c.innerHTML = '<p style="text-align:center; color:red;">連線錯誤</p>'; }
}

function renderFiles(files) {
    const container = document.getElementById('file-container');
    container.replaceChildren();
    const ordered=[...files].sort((a,b)=>{const folderDiff=Number(b.mimeType.includes('folder'))-Number(a.mimeType.includes('folder'));return folderDiff || (driveSort==='modified' ? (Date.parse(b.modifiedTime)||0)-(Date.parse(a.modifiedTime)||0) : a.name.localeCompare(b.name,'zh-Hant',{numeric:true}));});
    ordered.forEach(file => {
        const index=files.indexOf(file);
        const card = FlowUI.node('div', null, 'file-card'); card.id = `file-${index}`;card.dataset.fileId=file.id;
        const open=()=>{if(matchMedia('(max-width:768px)').matches&&file.mimeType.includes('folder'))dblClick(index);else selectFile(index);};
        card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',`${file.mimeType.includes('folder')?'開啟資料夾':'預覽檔案'}：${file.name}`);card.onclick=open;card.onkeydown=event=>{if(event.target!==card)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}};card.ondblclick=()=>dblClick(index);
        const iconBox = FlowUI.node('div', null, 'file-icon-area');
        const icon = FlowUI.node('img', null, 'file-icon'); icon.src = getIconUrl(file.mimeType, file.name); icon.alt = '';
        iconBox.append(icon);
        const info = FlowUI.node('div', null, 'file-info');
        const name = FlowUI.node('div', file.name, 'file-name'); name.title = file.name;
        const meta=FlowUI.node('span',file.mimeType.includes('folder')?'資料夾':`修改：${file.modifiedTime?new Date(file.modifiedTime).toLocaleDateString():'—'}`,'file-meta');info.append(name,meta);
        const more=FlowUI.node('button','⋯','file-more');more.type='button';more.setAttribute('aria-label',`檔案操作：${file.name}`);more.onclick=event=>{event.stopPropagation();selectFile(index);};more.ondblclick=event=>event.stopPropagation();
        card.draggable=matchMedia('(hover:hover) and (pointer:fine)').matches;
        card.ondragstart=event=>{if(event.target.closest('button')){event.preventDefault();return;}driveDraggedId=file.id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-focusflow-file',file.id);};
        card.ondragend=()=>{driveDraggedId=null;document.querySelectorAll('.drive-drop-target').forEach(el=>el.classList.remove('drive-drop-target'));};
        if(file.mimeType.includes('folder')){
            card.ondragover=event=>{if(!driveDraggedId||driveDraggedId===file.id)return;event.preventDefault();event.dataTransfer.dropEffect='move';card.classList.add('drive-drop-target');};
            card.ondragleave=event=>{if(!card.contains(event.relatedTarget))card.classList.remove('drive-drop-target');};
            card.ondrop=event=>{event.preventDefault();event.stopPropagation();card.classList.remove('drive-drop-target');const source=currentFilesData.find(f=>f.id===driveDraggedId);driveDraggedId=null;if(!source||source.id===file.id)return;moveDriveFileDirect(source,file);};
        }
        card.append(iconBox, info,more); container.append(card);
    });
}

function selectFile(index, event) {
    if (event) event.stopPropagation();
    document.querySelectorAll('.file-card').forEach(el => el.classList.remove('selected'));
    document.getElementById(`file-${index}`).classList.add('selected');
    const file = currentFilesData[index];
    currentSelectedFileId = file.id; currentSelectedFileName = file.name;
    const content = FlowUI.node('div', null, 'preview-content');
    const box = FlowUI.node('div', null, 'preview-image-box');
    const image = FlowUI.node('img'); image.alt = file.name;
    image.src = FlowUI.url(file.thumbnailLink || getIconUrl(file.mimeType, file.name));
    image.referrerPolicy = 'no-referrer'; box.append(image);
    const buttons = FlowUI.node('div');
    const open = FlowUI.node('button', '開啟', 'btn-preview-action btn-primary');
    const url = FlowUI.url(file.webViewLink); open.disabled = !url;
    open.onclick = () => window.open(url, '_blank', 'noopener,noreferrer');
    const remove = FlowUI.node('button', '移至回收桶', 'btn-preview-action btn-secondary');
    remove.onclick = event => deleteFile(file.id, event); buttons.append(open, remove);
    content.append(box, FlowUI.node('div', file.name, 'preview-header'),
        FlowUI.node('div', `修改：${new Date(file.modifiedTime).toLocaleDateString()}`, 'preview-details'), buttons);
    document.getElementById('preview-area').replaceChildren(content);
    const move=FlowUI.node('button','移動檔案','btn-preview-action btn-secondary');move.onclick=()=>{closeDrivePreview();prepareMoveFile();};buttons.append(move);
    if(file.mimeType.includes('folder')){open.disabled=false;open.onclick=()=>{closeDrivePreview();dblClick(index);};}
    if(matchMedia('(max-width:768px)').matches){document.getElementById('drive-file-preview').classList.add('is-open');document.querySelector('.drive-preview-close').focus();}
}

function dblClick(idx) {
    const f = currentFilesData[idx];
    if (f.mimeType.includes('folder')) { driveFolderNames.set(f.id,f.name);folderStack.push(currentFolderId); loadFiles(f.id); }
    else { const url = FlowUI.url(f.webViewLink); if (url) window.open(url, '_blank', 'noopener,noreferrer'); }
}

function goUpFolder() { if (folderStack.length) loadFiles(folderStack.pop()); else loadFiles('root'); }

async function uploadFile() {
    const fileInput = document.getElementById('file-upload');
    const file = fileInput.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder_id', currentFolderId);
    try {
        await FlowUI.request('/api/drive/upload', { method: 'POST', body: fd });
        fileInput.value = ''; await loadFiles(currentFolderId);
    } catch (error) { FlowUI.error(error); }
}

async function deleteFile(fileId, event) {
    if (event) event.stopPropagation();
    showConfirmModal('移至回收桶', '檔案將移至 Google Drive 回收桶，可至 Google Drive 還原。是否繼續？', async () => {
        const c = document.getElementById('file-container');
        c.style.opacity = '0.5';
        const fd = new FormData();
        fd.append('file_id', fileId);
        try {
            await FlowUI.request('/api/drive/delete', { method: 'POST', body: fd });
            document.getElementById('preview-area').replaceChildren();
            currentSelectedFileId = null; currentSelectedFileName = '';
            await loadFiles(currentFolderId);
        } catch (error) { FlowUI.error(error); }
        finally { c.style.opacity = '1'; }
    });
}

// Destination browsing is isolated from the main file list and selection.
let driveMove=null;
let moveBrowseVersion=0;
let driveDraggedId=null;
function prepareMoveFile(destination=null) {
    const file=currentFilesData.find(file=>file.id===currentSelectedFileId);
    if(!file)return showAlert('提示','請先選取檔案');
    closeDrivePreview();closeDriveMenus();
    driveMove={file:{...file},source:(document.getElementById('drive-search').value.trim()?file.parents?.[0]:null)||currentFolderId,target:null,trail:[],busy:false,returnFocus:document.activeElement};
    document.getElementById('move-file-name').textContent=file.name;
    document.getElementById('move-source-name').textContent='來源：'+(driveFolderNames.get(driveMove.source)||'原資料夾');
    document.getElementById('move-modal').style.display='flex';
    document.getElementById('move-feedback').textContent='選擇資料夾後，按「移到這裡」確認。';
    const target=destination&&destination.id?destination:{id:'root',name:'我的雲端硬碟'};
    browseMoveFolder(target.id,target.name,destination?[{id:'root',name:'我的雲端硬碟'}]:[]);
    document.querySelector('#move-modal [aria-label="關閉移動視窗"]').focus();
}
async function browseMoveFolder(id,name,trail) {
    if(!driveMove||driveMove.busy)return;
    const state=driveMove,version=++moveBrowseVersion;
    state.target=null;state.trail=trail;
    const list=document.getElementById('move-folder-list');list.replaceChildren(FlowUI.node('p','載入資料夾…'));
    const confirm=document.getElementById('move-confirm');confirm.disabled=true;
    document.getElementById('move-folder-back').disabled=!trail.length;
    document.getElementById('move-folder-path').textContent=[...trail.map(f=>f.name),name].join(' / ');
    try {
        let token='',folders=[];
        do {
            const params=new URLSearchParams({folder_id:id,file_type:'folder'});if(token)params.set('page_token',token);
            const data=await FlowUI.request('/api/drive/files?'+params);
            if(driveMove!==state||version!==moveBrowseVersion)return;
            if(data.error)throw new Error(data.error);
            folders.push(...(data.files||[]));token=data.next_page_token||'';
        } while(token);
        state.target={id,name};list.replaceChildren();
        folders.filter(f=>f.mimeType.includes('folder')).sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant')).forEach(folder=>{
            const button=FlowUI.node('button',null,'move-folder-item');button.type='button';
            button.append(FlowUI.node('span','▰','move-folder-icon'),FlowUI.node('span',folder.name),FlowUI.node('span','›'));
            button.setAttribute('aria-label','進入目的地：'+folder.name);button.disabled=folder.id===state.file.id;
            if(button.disabled)button.title='不能移入自己或其子資料夾';
            button.onclick=()=>browseMoveFolder(folder.id,folder.name,[...trail,{id,name}]);list.append(button);
        });
        if(!list.children.length)list.append(FlowUI.node('p','此處沒有子資料夾，可直接移到這裡。'));
        const invalid=id===state.source||id===state.file.id;
        confirm.disabled=invalid;
        document.getElementById('move-feedback').textContent=invalid?'請選擇其他資料夾。':'目的地：'+name+'，確認後才會搬移。';
    } catch(error){
        if(driveMove!==state||version!==moveBrowseVersion)return;
        list.replaceChildren(FlowUI.node('p','無法載入資料夾，請重試。'));
        const retry=FlowUI.node('button','重試','move-folder-item');retry.type='button';retry.onclick=()=>browseMoveFolder(id,name,trail);list.append(retry);
    }
}
function moveFolderUp(){if(!driveMove||driveMove.busy||!driveMove.trail.length)return;const trail=[...driveMove.trail],parent=trail.pop();browseMoveFolder(parent.id,parent.name,trail);}
function closeMoveModal(){
    if(driveMove?.busy)return;
    const focus=driveMove?.returnFocus;driveMove=null;moveBrowseVersion++;
    document.getElementById('move-modal').style.display='none';if(focus?.isConnected)focus.focus({preventScroll:true});
}
async function submitMove(){
    const state=driveMove;if(!state||state.busy||!state.target||state.target.id===state.source||state.target.id===state.file.id)return;
    state.busy=true;const button=document.getElementById('move-confirm');button.disabled=true;button.textContent='搬移中…';
    const fd=new FormData();fd.append('file_id',state.file.id);fd.append('folder_id',state.target.id);
    try {
        const result=await FlowUI.request('/api/drive/move',{method:'POST',body:fd});
        if(result.status!=='success')throw new Error(result.error||'搬移未完成');
        state.busy=false;closeMoveModal();currentSelectedFileId=null;currentSelectedFileName='';
        await applyFilters();FlowUI.toast('已移動到 '+state.target.name);
    }catch(error){document.getElementById('move-feedback').textContent=error.message||'搬移失敗，請重試。';}
    finally{state.busy=false;button.disabled=false;button.textContent='移到這裡';}
}
document.addEventListener('keydown',event=>{
    if(!driveMove||!event.target.closest('#move-modal'))return;
    if(event.key==='Escape'){event.preventDefault();closeMoveModal();}
    if(event.key==='Tab'){
        const buttons=[...document.querySelectorAll('#move-modal button')].filter(el=>!el.disabled&&el.getClientRects().length);
        if(event.shiftKey&&event.target===buttons[0]){event.preventDefault();buttons.at(-1).focus();}
        else if(!event.shiftKey&&event.target===buttons.at(-1)){event.preventDefault();buttons[0].focus();}
    }
});

function getIconUrl(mime, name) {
    const base = 'https://cdn.jsdelivr.net/gh/vscode-icons/vscode-icons/icons/';
    if (mime.includes('folder')) return `${base}default_folder.svg`;
    const ext = name.split('.').pop().toLowerCase();
    const map = { 'pdf': 'file_type_pdf.svg', 'doc': 'file_type_word.svg', 'docx': 'file_type_word.svg', 'xls': 'file_type_excel.svg', 'xlsx': 'file_type_excel.svg', 'ppt': 'file_type_powerpoint.svg', 'txt': 'file_type_text.svg', 'zip': 'file_type_zip.svg', 'jpg': 'file_type_image.svg', 'png': 'file_type_image.svg', 'mp3': 'file_type_audio.svg', 'mp4': 'file_type_video.svg', 'py': 'file_type_python.svg', 'js': 'file_type_js.svg', 'html': 'file_type_html.svg', 'css': 'file_type_css.svg' };
    return map[ext] ? `${base}${map[ext]}` : `${base}default_file.svg`;
}

function closeDrivePreview(){
 const panel=document.getElementById('drive-file-preview');panel.classList.remove('is-open');
 if(matchMedia('(max-width:768px)').matches&&panel.contains(document.activeElement))document.querySelector('.file-card.selected .file-more')?.focus();
}
function closeDriveMenus(){document.querySelectorAll('#view-drive .drive-menu').forEach(menu=>{menu.querySelector('.drive-menu-panel').hidden=true;menu.querySelector('.drive-menu-trigger').setAttribute('aria-expanded','false');});}
function toggleDriveMenu(id,focusFirst=false){
 const menu=document.getElementById(id),panel=menu.querySelector('.drive-menu-panel'),opening=panel.hidden;
 closeDriveMenus();if(!opening)return;
 panel.hidden=false;menu.querySelector('.drive-menu-trigger').setAttribute('aria-expanded','true');
 panel.style.left='';panel.style.right='';
 const box=panel.getBoundingClientRect();
 if(box.right>innerWidth-12){panel.style.left='auto';panel.style.right='0';}
 if(focusFirst)panel.querySelector('button')?.focus();
}
function setDriveFilter(value,label){
 document.getElementById('filter-type').value=value;document.getElementById('drive-filter-label').textContent=label+' ⌄';
 document.querySelectorAll('[data-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.filter===value)));
 closeDriveMenus();document.getElementById('drive-filter-label').focus({preventScroll:true});applyFilters();
}
function setDriveSort(value){
 driveSort=value;document.getElementById('drive-sort-label').textContent=(value==='modified'?'最近修改':'名稱排序')+' ⌄';
 document.querySelectorAll('[data-sort]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.sort===value)));
 closeDriveMenus();document.getElementById('drive-sort-label').focus({preventScroll:true});renderFiles(currentFilesData);
}
document.addEventListener('keydown',event=>{
 const menu=event.target.closest('#view-drive .drive-menu');if(!menu)return;
 const trigger=menu.querySelector('.drive-menu-trigger'),panel=menu.querySelector('.drive-menu-panel');
 if(event.key==='Escape'){event.preventDefault();closeDriveMenus();trigger.focus();return;}
 if(event.target===trigger&&event.key==='ArrowDown'){event.preventDefault();if(panel.hidden)toggleDriveMenu(menu.id,true);else panel.querySelector('button')?.focus();return;}
 if(!panel.hidden&&panel.contains(event.target)){
  const buttons=[...panel.querySelectorAll('button')];let i=buttons.indexOf(event.target);
  if(event.key==='ArrowDown')i=(i+1)%buttons.length;else if(event.key==='ArrowUp')i=(i+buttons.length-1)%buttons.length;else if(event.key==='Home')i=0;else if(event.key==='End')i=buttons.length-1;else return;
  event.preventDefault();buttons[i].focus();
 }
});
document.addEventListener('focusin',event=>{if(!event.target.closest('#view-drive .drive-menu'))closeDriveMenus();});
document.addEventListener('click',event=>{if(!event.target.closest('#view-drive .drive-menu'))closeDriveMenus();});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){closeDriveMenus();closeDrivePreview();}
 const panel=document.getElementById('drive-file-preview');
 if(event.key==='Tab'&&panel.classList.contains('is-open')&&matchMedia('(max-width:768px)').matches){
  const buttons=[...panel.querySelectorAll('button')].filter(el=>!el.disabled&&el.getClientRects().length);
  if(event.shiftKey&&event.target===buttons[0]){event.preventDefault();buttons.at(-1).focus();}
  else if(!event.shiftKey&&event.target===buttons.at(-1)){event.preventDefault();buttons[0].focus();}
 }
});

const driveDirectMoves=new Set();
async function moveDriveFileDirect(file,destination){
    if(file.id===destination.id||driveDirectMoves.has(file.id))return;
    driveDirectMoves.add(file.id);
    const card=[...document.querySelectorAll('#file-container .file-card')].find(el=>el.dataset.fileId===file.id);
    if(card){card.classList.add('drive-moving');card.setAttribute('aria-busy','true');card.draggable=false;}
    const fd=new FormData();fd.append('file_id',file.id);fd.append('folder_id',destination.id);
    try{
        const result=await FlowUI.request('/api/drive/move',{method:'POST',body:fd});
        if(result.status!=='success')throw new Error(result.error||'搬移未完成');
        if(currentSelectedFileId===file.id){currentSelectedFileId=null;currentSelectedFileName='';closeDrivePreview();document.getElementById('preview-area').replaceChildren();}
        await applyFilters();FlowUI.toast('已移動到 '+destination.name);
    }catch(error){FlowUI.error(error);}
    finally{driveDirectMoves.delete(file.id);if(card?.isConnected){card.classList.remove('drive-moving');card.removeAttribute('aria-busy');card.draggable=matchMedia('(hover:hover) and (pointer:fine)').matches;}}
}

// Touch dragging starts only after a stationary hold; an ordinary swipe keeps scrolling.
let driveTouchDrag=null;
let driveTouchClickUntil=0;
function finishDriveTouchDrag(){
    const state=driveTouchDrag;if(!state)return null;
    clearTimeout(state.timer);cancelAnimationFrame(state.frame);state.ghost?.remove();
    state.card.classList.remove('drive-touch-source');
    document.querySelectorAll('#view-drive .drive-drop-target').forEach(el=>el.classList.remove('drive-drop-target'));
    driveTouchDrag=null;return state;
}
function updateDriveTouchTarget(state){
    const card=document.elementFromPoint(state.x,state.y)?.closest('#file-container .file-card');
    const target=card&&currentFilesData.find(file=>file.id===card.dataset.fileId);
    state.target=target&&target.id!==state.file.id&&target.mimeType.includes('folder')?target:null;
    document.querySelectorAll('#view-drive .drive-drop-target').forEach(el=>el.classList.remove('drive-drop-target'));
    if(state.target)card.classList.add('drive-drop-target');
    state.ghost.classList.toggle('has-target',Boolean(state.target));
    const half=state.ghost.offsetWidth/2;
    state.ghost.style.left=Math.min(innerWidth-half-16,Math.max(half+16,state.x))+'px';
    state.ghost.style.top=Math.max(16,state.y-76)+'px';
}
function scrollDriveTouchDrag(){
    const state=driveTouchDrag;if(!state?.active)return;
    const area=document.querySelector('#view-drive .file-container-wrapper'),box=area.getBoundingClientRect();
    if(state.x>=box.left&&state.x<=box.right){
        const delta=state.y<box.top+48?-8:state.y>box.bottom-48?8:0;
        if(delta){area.scrollTop+=delta;updateDriveTouchTarget(state);}
    }
    state.frame=requestAnimationFrame(scrollDriveTouchDrag);
}
document.addEventListener('touchstart',event=>{
    if(driveTouchDrag){finishDriveTouchDrag();return;}
    if(event.touches.length!==1||event.target.closest('button'))return;
    const card=event.target.closest('#view-drive #file-container .file-card');
    if(!card)return;
    const file=currentFilesData.find(file=>file.id===card.dataset.fileId);
    if(!file||driveDirectMoves.has(file.id))return;
    const touch=event.touches[0];
    const state={card,file:{...file},id:touch.identifier,x:touch.clientX,y:touch.clientY,startX:touch.clientX,startY:touch.clientY,active:false,target:null};
    driveTouchDrag=state;
    state.timer=setTimeout(()=>{
        if(driveTouchDrag!==state)return;
        state.active=true;driveTouchClickUntil=Date.now()+800;
        state.ghost=FlowUI.node('div',null,'drive-touch-ghost');state.ghost.setAttribute('aria-hidden','true');
        const icon=card.querySelector('.file-icon')?.cloneNode(true);if(icon)state.ghost.append(icon);document.body.append(state.ghost);
        card.classList.add('drive-touch-source');updateDriveTouchTarget(state);scrollDriveTouchDrag();
    },450);
},{passive:true});
document.addEventListener('touchmove',event=>{
    const state=driveTouchDrag;if(!state)return;
    const touch=[...event.touches].find(t=>t.identifier===state.id);
    if(event.touches.length!==1||!touch){finishDriveTouchDrag();return;}
    state.x=touch.clientX;state.y=touch.clientY;
    if(!state.active){if(Math.hypot(state.x-state.startX,state.y-state.startY)>10)finishDriveTouchDrag();return;}
    if(!event.cancelable){finishDriveTouchDrag();return;}
    event.preventDefault();updateDriveTouchTarget(state);
},{passive:false});
document.addEventListener('touchend',event=>{
    const state=driveTouchDrag;if(!state||![...event.changedTouches].some(t=>t.identifier===state.id))return;
    if(!state.active){finishDriveTouchDrag();return;}
    if(event.cancelable)event.preventDefault();
    const touch=[...event.changedTouches].find(t=>t.identifier===state.id);state.x=touch.clientX;state.y=touch.clientY;
    updateDriveTouchTarget(state);finishDriveTouchDrag();driveTouchClickUntil=Date.now()+800;
    if(state.target)moveDriveFileDirect(state.file,state.target);else FlowUI.toast('已取消拖移');
},{passive:false});
document.addEventListener('touchcancel',()=>finishDriveTouchDrag(),{passive:true});
document.addEventListener('click',event=>{
    if(Date.now()<driveTouchClickUntil&&event.target.closest('#file-container')){event.preventDefault();event.stopImmediatePropagation();}
},true);
document.addEventListener('contextmenu',event=>{if(event.target.closest('#view-drive .file-card')&&(driveTouchDrag||matchMedia('(pointer:coarse)').matches))event.preventDefault();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishDriveTouchDrag();});
