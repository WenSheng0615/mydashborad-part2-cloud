let moneySection='transactions';
let moneyKind='expense';
function selectMoneySection(section) { moneySection=section;applyMoneyNavigation(); }
function selectMoneyKind(kind) { moneyKind=kind;applyMoneyNavigation(); }
function applyMoneyNavigation() {
    const mobile=matchMedia('(max-width:768px)').matches;
    document.getElementById('view-money').dataset.section=moneySection;
    document.getElementById('view-money').dataset.kind=moneyKind;
    document.querySelector('.money-category-tabs').hidden=moneySection!=='categories';
    for(const [prefix,values,selected] of [['money-tab-',['transactions','categories'],moneySection],['money-kind-',['expense','income'],moneyKind]]){
        for(const value of values){const button=document.getElementById(prefix+value);button.setAttribute('aria-selected',String(value===selected));button.tabIndex=value===selected?0:-1;}
    }
    for(const [id,label] of [['money-transactions-panel','money-tab-transactions'],['money-categories-panel','money-tab-categories'],['money-expense-panel','money-kind-expense'],['money-income-panel','money-kind-income']]){
        const panel=document.getElementById(id);
        if(mobile){panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',label);}
        else {panel.removeAttribute('role');panel.removeAttribute('aria-labelledby');}
    }
}
document.addEventListener('keydown',event=>{
    if(!event.target.closest('.money-navigation [role=tablist]'))return;
    const tabs=[...event.target.closest('[role=tablist]').querySelectorAll('[role=tab]')];
    let index=tabs.indexOf(event.target);
    if(event.key==='ArrowRight')index=(index+1)%tabs.length;
    else if(event.key==='ArrowLeft')index=(index+tabs.length-1)%tabs.length;
    else if(event.key==='Home')index=0;else if(event.key==='End')index=tabs.length-1;else return;
    event.preventDefault();tabs[index].click();tabs[index].focus();
});
let currentTransactions = [];
let currentCategories = [];

document.addEventListener('DOMContentLoaded', () => {
    chooseMoneyDate(moneyDateString(new Date()),false);
    const layout = matchMedia('(max-width: 768px)');
    const sync = () => {document.querySelectorAll('.money-categories').forEach(el => el.open = true);applyMoneyNavigation();};
    sync(); layout.addEventListener('change', sync);
});

async function loadMoney() {
    try {
        const data = await FlowUI.request('/api/money/');
        currentTransactions = data.transactions || [];
        currentCategories = data.categories || [];
        document.getElementById('disp-income').innerText = `$ ${data.total_income}`;
        document.getElementById('disp-expense').innerText = `$ ${data.total_expense}`;
        document.getElementById('disp-balance').innerText = `$ ${data.balance}`;
        renderCategories(currentCategories);
        renderTransactions(currentTransactions);
        updateCategoryOptions();
    } catch (e) { console.error(e); }
}

function moneyCell(text, width, flex) {
    const cell=FlowUI.node('div',text,'nt-cell');
    if(width)cell.style.width=width+'px';if(flex)cell.style.flex=flex;
    return cell;
}
function moneyAction(label, action) {
    const button=FlowUI.node('button',label,'action-icon');button.type='button';button.onclick=action;return button;
}
function renderCategories(cats) {
    const expense=document.getElementById('category-expense-list'), income=document.getElementById('category-income-list');
    expense.replaceChildren();income.replaceChildren();
    for(const category of cats){
        const row=FlowUI.node('div',null,'nt-row');
        row.append(moneyCell(category.name,null,'1'),moneyCell(`$ ${category.spent}`,category.type==='income'?120:100));
        if(category.type!=='income') {
            const status=['warning','over'].includes(category.status)?category.status:'normal';
            const cell=moneyCell(null,100);cell.append(FlowUI.node('span',{normal:'正常',warning:'預警',over:'超支'}[status],'status-badge '+status));
            row.append(moneyCell(`$ ${category.budget}`,100),cell);
        }
        const actions=moneyCell(null,70);actions.append(moneyAction('編輯',()=>openEditCategoryModal(encodeURIComponent(JSON.stringify(category)))),moneyAction('刪除',()=>deleteCategory(category.name)));
        row.append(actions);(category.type==='income'?income:expense).append(row);
        const mobile=FlowUI.node('div',null,'money-mobile-row money-category-row');
        const info=FlowUI.node('div',null,'money-category-info');
        info.append(FlowUI.node('strong',category.name),FlowUI.node('span',category.type==='income'?`收入 $ ${category.spent}`:`已用 $ ${category.spent} ／ 預算 $ ${category.budget}`));
        if(category.type!=='income') info.append(FlowUI.node('span',{normal:'正常',warning:'預警',over:'超支'}[category.status]||'正常','status-badge '+(['warning','over'].includes(category.status)?category.status:'normal')));
        const menu=FlowUI.node('details',null,'money-category-menu');
        const trigger=FlowUI.node('summary','⋯');trigger.setAttribute('aria-label',`管理分類：${category.name}`);
        menu.append(trigger,moneyAction('編輯',()=>openEditCategoryModal(encodeURIComponent(JSON.stringify(category)))),moneyAction('刪除',()=>deleteCategory(category.name)));
        mobile.append(info,menu);(category.type==='income'?income:expense).append(mobile);
    }
    if(!expense.childElementCount)expense.append(FlowUI.node('p','無支出類別'));
    if(!income.childElementCount)income.append(FlowUI.node('p','無收入類別'));
}
function renderTransactions(txs) {
    const list=document.getElementById('transaction-list');list.replaceChildren();
    if(!txs.length){const empty=FlowUI.node('div',null,'money-empty');empty.append(FlowUI.node('p','尚無交易'),moneyAction('＋ 記下第一筆',openMoneyModal));list.append(empty);return;}
    for(const tx of txs){
        const row=FlowUI.node('div',null,'nt-row');const expense=tx.type==='expense';
        const type=moneyCell(null,80);type.append(FlowUI.node('span',expense?'支':'收','tag '+(expense?'expense':'income')));
        const actions=moneyCell(null,50);actions.append(moneyAction('刪除',()=>deleteTx(tx.id)));
        row.append(moneyCell(tx.date,120),type,moneyCell(tx.category,100),moneyCell(tx.item,null,'1.5'),moneyCell(`${expense?'-':'+'} $${tx.amount}`,120),moneyCell(tx.note,null,'1'),actions);
        list.append(row);
        const mobile=FlowUI.node('details',null,'money-mobile-row money-transaction-row');
        const summary=FlowUI.node('summary');
        const heading=FlowUI.node('div',null,'money-transaction-heading');
        heading.append(FlowUI.node('strong',tx.item),FlowUI.node('strong',`${expense?'−':'＋'} $ ${tx.amount}`,expense?'money-out':'money-in'));
        summary.append(heading,FlowUI.node('span',`${tx.date} · ${expense?'支出':'收入'} · ${tx.category}`,'money-transaction-meta'));
        mobile.append(summary,FlowUI.node('p',tx.note||'無備註'),moneyAction('刪除此筆',()=>deleteTx(tx.id)));
        list.append(mobile);
    }
}

let addingCategoryType='expense';
let categoryReturnFocus=null;
function openAddCategoryModal(type) {
    addingCategoryType=type;categoryReturnFocus=document.activeElement;
    document.getElementById('add-category-name').value='';
    document.getElementById('add-category-budget').value='';
    document.getElementById('add-category-budget-group').hidden=type!=='expense';
    document.getElementById('add-category-title').textContent=type==='expense'?'新增支出類別':'新增收入類別';
    document.getElementById('add-category-modal').style.display='flex';
    document.getElementById('add-category-name').focus();
}
function closeAddCategoryModal() {document.getElementById('add-category-modal').style.display='none';categoryReturnFocus?.focus();}
async function submitAddCategory() {
    const name=document.getElementById('add-category-name').value.trim();
    const budget=document.getElementById('add-category-budget').value;
    if(!name || (addingCategoryType==='expense' && (!budget || Number(budget)<0))) {FlowUI.toast('請填寫名稱與有效預算');return;}
    const fd=new FormData();fd.append('name',name);fd.append('budget',addingCategoryType==='expense'?budget:0);fd.append('type',addingCategoryType);
    await FlowUI.request('/api/money/category/add',{method:'POST',body:fd});
    closeAddCategoryModal();await loadMoney();FlowUI.toast('已新增類別');
}
document.addEventListener('keydown',event=>{
    const modal=document.getElementById('add-category-modal');
    if(!modal || modal.style.display!=='flex')return;
    if(event.key==='Escape')closeAddCategoryModal();
    if(event.key==='Tab'){
        const fields=[...modal.querySelectorAll('input,button')].filter(el=>el.getClientRects().length);
        const first=fields[0],last=fields[fields.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
});

// Category & Transaction CRUD
async function addCategory(type) {
    const nameInput = document.getElementById(type === 'expense' ? 'new-exp-name' : 'new-inc-name');
    const budgetInput = document.getElementById(type === 'expense' ? 'new-exp-budget' : 'new-inc-budget');
    const name = nameInput.value; let budget = 0;
    if (type === 'expense') { budget = budgetInput.value; if (!budget) return alert("請輸入預算"); }
    if (!name) return alert("請輸入名稱");
    const fd = new FormData(); fd.append('name', name); fd.append('budget', budget); fd.append('type', type);
    await FlowUI.request('/api/money/category/add', { method: 'POST', body: fd });
    nameInput.value = ''; if (budgetInput) budgetInput.value = '';
    loadMoney();
}
async function deleteCategory(name) { showConfirmModal('刪除類別', `確定刪除 "${name}"？`, async () => { const fd = new FormData(); fd.append('name', name); await FlowUI.request('/api/money/category/delete', { method: 'POST', body: fd }); loadMoney(); }); }
function openMoneyModal() { updateCategoryOptions(); document.getElementById('money-modal').style.display = 'flex'; }
function closeMoneyModal() { closeMoneyPickers();document.getElementById('money-modal').style.display = 'none'; }
function updateCategoryOptions() {
    const input=document.getElementById('m-category');
    const cats=currentCategories.filter(c=>c.type===document.getElementById('m-type').value);
    if(!cats.some(c=>c.name===input.value))input.value=cats[0]?.name||'未分類';
    document.getElementById('money-category-value').textContent=input.value;
    renderMoneyCategoryChoices();
}
async function submitTransaction() {
    const fd = new FormData();
    fd.append('item', document.getElementById('m-item').value);
    fd.append('amount', document.getElementById('m-amount').value);
    fd.append('date', document.getElementById('m-date').value);
    fd.append('type', document.getElementById('m-type').value);
    fd.append('category', document.getElementById('m-category').value);
    fd.append('note', document.getElementById('m-note').value);
    if (!fd.get('item') || !fd.get('amount')) return alert("請輸入完整資訊");
    await FlowUI.request('/api/money/add', { method: 'POST', body: fd });
    closeMoneyModal(); document.getElementById('m-item').value = ''; document.getElementById('m-amount').value = ''; loadMoney();
}
async function deleteTx(id) { showConfirmModal('刪除紀錄', '確定刪除?', async () => { const fd = new FormData(); fd.append('id', id); await FlowUI.request('/api/money/delete', { method: 'POST', body: fd }); loadMoney(); }); }
async function resetMoney() { showConfirmModal('清空', '確定清空所有交易?', async () => { await FlowUI.request('/api/money/reset', { method: 'POST' }); loadMoney(); }); }
function openEditCategoryModal(dataStr) {
    const c = JSON.parse(decodeURIComponent(dataStr));
    document.getElementById('edit-cat-old-name').value = c.name;
    document.getElementById('edit-cat-type').value = c.type;
    document.getElementById('edit-cat-name').value = c.name;
    document.getElementById('edit-cat-budget').value = c.budget || 0;
    document.getElementById('edit-cat-budget-group').style.display = c.type === 'expense' ? 'block' : 'none';
    document.getElementById('edit-category-modal').style.display = 'flex';
}
function closeEditCategoryModal() { document.getElementById('edit-category-modal').style.display = 'none'; }
async function submitEditCategory() {
    const fd = new FormData();
    fd.append('old_name', document.getElementById('edit-cat-old-name').value);
    fd.append('new_name', document.getElementById('edit-cat-name').value);
    fd.append('budget', document.getElementById('edit-cat-budget').value);
    fd.append('type', document.getElementById('edit-cat-type').value);
    await FlowUI.request('/api/money/category/update', { method: 'POST', body: fd });
    closeEditCategoryModal(); loadMoney();
}
function exportExcel() {
    if (!currentTransactions || currentTransactions.length === 0) return alert("無資料");
    let csv = "\uFEFF日期,類型,類別,項目,金額,備註\n";
    currentTransactions.forEach(tx => {
        const type = tx.type === 'expense' ? '支出' : '收入';
        csv += `${tx.date},${type},${tx.category},${tx.item},${tx.amount},${tx.note}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `記帳_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
const moneyWrites = new Set();
function guardedMoneyWrite(key, fn) {
    return async (...args) => {
        if(moneyWrites.has(key))return;
        moneyWrites.add(key);
        try {return await fn(...args);} catch(error){FlowUI.error(error);}
        finally{moneyWrites.delete(key);}
    };
}
addCategory=guardedMoneyWrite('category',addCategory);
submitTransaction=guardedMoneyWrite('transaction',submitTransaction);
submitEditCategory=guardedMoneyWrite('edit-category',submitEditCategory);
submitAddCategory=guardedMoneyWrite('add-category',submitAddCategory);

// The visual viewport shrinks when the iPhone keyboard opens; the layout viewport may not.
function syncMoneyViewport() {
    const viewport=window.visualViewport;
    const root=document.getElementById('view-money');
    root.style.setProperty('--money-viewport-height',`${viewport?.height||innerHeight}px`);
    root.style.setProperty('--money-viewport-top',`${viewport?.offsetTop||0}px`);
}
document.addEventListener('DOMContentLoaded',()=>{
    syncMoneyViewport();
    window.visualViewport?.addEventListener('resize',syncMoneyViewport);
    window.visualViewport?.addEventListener('scroll',syncMoneyViewport);
    window.addEventListener('resize',syncMoneyViewport);
});

let moneyCalendarMonth=null;
function moneyDateString(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
function setMoneyType(type){
    document.getElementById('m-type').value=type;
    document.querySelectorAll('[data-money-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.moneyType===type)));
    document.getElementById('money-category-search').value='';closeMoneyPickers();updateCategoryOptions();
}
function dismissMoneyPicker(){const kind=['category','date'].find(k=>!document.getElementById(`money-${k}-picker`).hidden);closeMoneyPickers();if(kind)document.getElementById(`money-${kind}-trigger`).focus({preventScroll:true});}
function closeMoneyPickers(){document.getElementById('money-picker-backdrop')?.remove();for(const kind of ['category','date']){document.getElementById(`money-${kind}-picker`).hidden=true;document.getElementById(`money-${kind}-trigger`).setAttribute('aria-expanded','false');}}
function toggleMoneyPicker(kind){
    const panel=document.getElementById(`money-${kind}-picker`),opening=panel.hidden;
    closeMoneyPickers();if(!opening)return;
    const backdrop=FlowUI.node('div',null,'money-picker-backdrop');backdrop.id='money-picker-backdrop';backdrop.setAttribute('aria-hidden','true');backdrop.onclick=dismissMoneyPicker;document.getElementById('money-modal').append(backdrop);
    panel.hidden=false;document.getElementById(`money-${kind}-trigger`).setAttribute('aria-expanded','true');
    if(kind==='date'){
        const [y,m]=document.getElementById('m-date').value.split('-').map(Number);moneyCalendarMonth=new Date(y,m-1,1);renderMoneyCalendar();
        panel.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    } else {document.getElementById('money-category-search').value='';renderMoneyCategoryChoices();panel.querySelector('button')?.focus({preventScroll:true});}
}
function renderMoneyCategoryChoices(){
    const list=document.getElementById('money-category-choices');list.replaceChildren();
    const query=document.getElementById('money-category-search').value.trim().toLocaleLowerCase();
    const cats=currentCategories.filter(c=>c.type===document.getElementById('m-type').value);
    for(const name of ['未分類',...new Set(cats.map(c=>c.name))].filter(n=>n.toLocaleLowerCase().includes(query))){
        const button=FlowUI.node('button',name);button.type='button';button.setAttribute('aria-pressed',String(name===document.getElementById('m-category').value));
        button.onclick=()=>{document.getElementById('m-category').value=name;document.getElementById('money-category-value').textContent=name;closeMoneyPickers();document.getElementById('money-category-trigger').focus();};list.append(button);
    }
    if(!list.children.length)list.append(FlowUI.node('p','找不到符合的類別'));
}
function chooseMoneyDate(value,returnFocus=true){
    document.getElementById('m-date').value=value;
    const [y,m,d]=value.split('-');document.getElementById('money-date-value').textContent=`${y}年${Number(m)}月${Number(d)}日`;
    closeMoneyPickers();if(returnFocus)document.getElementById('money-date-trigger').focus();
}
function moveMoneyMonth(offset){moneyCalendarMonth.setMonth(moneyCalendarMonth.getMonth()+offset);renderMoneyCalendar();}
function renderMoneyCalendar(){
    const year=moneyCalendarMonth.getFullYear(),month=moneyCalendarMonth.getMonth();
    document.getElementById('money-calendar-month').textContent=`${year}年 ${month+1}月`;
    const grid=document.getElementById('money-calendar-days');grid.replaceChildren();
    for(let i=0;i<new Date(year,month,1).getDay();i++)grid.append(FlowUI.node('span'));
    for(let day=1;day<=new Date(year,month+1,0).getDate();day++){
        const value=moneyDateString(new Date(year,month,day)),button=FlowUI.node('button',day);button.type='button';button.dataset.date=value;
        button.setAttribute('aria-label',`${year}年${month+1}月${day}日`);button.setAttribute('aria-pressed',String(value===document.getElementById('m-date').value));
        if(value===moneyDateString(new Date()))button.setAttribute('aria-current','date');button.onclick=()=>chooseMoneyDate(value);grid.append(button);
    }
}
document.addEventListener('keydown',event=>{
    if(!event.target.closest('#money-modal'))return;
    if(event.key==='Escape'){
        const open=['category','date'].find(k=>!document.getElementById(`money-${k}-picker`).hidden);
        if(open){event.preventDefault();closeMoneyPickers();document.getElementById(`money-${open}-trigger`).focus();}else closeMoneyModal();
    }
    if(event.key==='Tab'){
        const scope=[...document.querySelectorAll('#money-modal .money-picker')].find(el=>!el.hidden)||document.getElementById('money-modal');
        const elements=[...scope.querySelectorAll('button,input')].filter(el=>el.getClientRects().length&&!el.disabled);
        if(event.shiftKey&&event.target===elements[0]){event.preventDefault();elements.at(-1).focus();}
        else if(!event.shiftKey&&event.target===elements.at(-1)){event.preventDefault();elements[0].focus();}
    }
});
