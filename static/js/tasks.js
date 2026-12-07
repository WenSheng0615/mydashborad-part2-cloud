let googleTaskListId = "@default";
document.addEventListener('DOMContentLoaded', () => {
    const date = document.getElementById('task-date');
    if (!date) return;
    const time = document.getElementById('task-time');
    const dateButton = document.getElementById('task-date-button');
    const timeButton = document.getElementById('task-time-button');
    const datePanel = document.getElementById('task-date-panel');
    const timePanel = document.getElementById('task-time-panel');
    const clock = timePanel.querySelector('form');
    let month;
    const key = day => day.toLocaleDateString('en-CA');
    function refresh() {
        dateButton.textContent = date.value === key(new Date()) ? '今天' : date.value.replaceAll('-', '/') || '未排日期';
        timeButton.textContent = time.value || '＋ 時間';
        timeButton.disabled = !date.value;
    }
    function chooseDate(value) {
        date.value = value;
        if (!value) time.value = '';
        refresh();
        datePanel.hidePopover();
        dateButton.focus({preventScroll:true});
    }
    function chooseTime(value) {
        time.value = value;
        refresh();
        timePanel.hidePopover();
        timeButton.focus({preventScroll:true});
    }
    function drawMonth() {
        const year = month.getFullYear(), index = month.getMonth();
        datePanel.querySelector('strong').textContent = year + '年 ' + (index + 1) + '月';
        const grid = datePanel.querySelector('.task-dates');
        grid.replaceChildren();
        for (const weekday of '日一二三四五六') {
            const label = document.createElement('span');
            label.textContent = weekday;
            grid.append(label);
        }
        const count = new Date(year,index+1,0).getDate();
        for (let n = 1; n <= count; n++) {
            const button = document.createElement('button');
            const value = key(new Date(year,index,n,12));
            button.textContent = n;
            button.setAttribute('aria-label',value);
            button.setAttribute('aria-pressed',String(value === date.value));
            if (n === 1) button.style.gridColumnStart = month.getDay()+1;
            button.onclick = () => chooseDate(value);
            grid.append(button);
        }
    }
    datePanel.addEventListener('beforetoggle', e => {
        if (e.newState !== 'open') return;
        const selected = date.value ? new Date(date.value+'T12:00:00') : new Date();
        month = new Date(selected.getFullYear(), selected.getMonth(), 1);
        drawMonth();
    });
    for (const btn of datePanel.querySelectorAll('[data-step]')) btn.onclick = () => {
        month.setMonth(month.getMonth()+Number(btn.dataset.step));
        drawMonth();
    };
    for (const btn of datePanel.querySelectorAll('[data-day]')) btn.onclick = () => {
        const day = new Date();
        day.setDate(day.getDate()+Number(btn.dataset.day));
        chooseDate(btn.dataset.day === '' ? '' : key(day));
    };
    timePanel.addEventListener('beforetoggle', e => {
        if (e.newState !== 'open') return;
        const [hours, minutes] = time.value.split(':');
        clock.elements.hour.value = hours || '';
        clock.elements.minute.value = minutes || '';
    });
    for (const btn of timePanel.querySelectorAll('[data-time]')) btn.onclick = () => chooseTime(btn.dataset.time);
    clock.onsubmit = e => {
        e.preventDefault();
        chooseTime([clock.elements.hour.value, clock.elements.minute.value].map(v => v.padStart(2,'0')).join(':'));
    };
    date.value = key(new Date());
    refresh();
});

async function loadTasks() {
    try {
        const data = await FlowUI.request('/api/tasks/');
        googleTaskListId = data.list_id || '@default';

        renderColumn('col-todo', data.todo, 'todo');
        renderColumn('col-doing', data.doing, 'doing');
        renderColumn('col-done', data.done, 'done');
    } catch (e) { if(e.connectionRequired){for(const id of ['col-todo','col-doing','col-done'])document.getElementById(id).replaceChildren();FlowUI.connectionPrompt(document.getElementById('col-todo'),e);return;} FlowUI.error(e); }
}

function renderColumn(divId, tasks, stage) {
    const div = document.getElementById(divId); div.replaceChildren();
    if (!tasks?.length) { div.append(FlowUI.node('p','空')); return; }
    for (const task of tasks) {
        const card = FlowUI.node('div',null,'task-card'); card.draggable=true;
        card.dataset.id=task.id; card.dataset.stage=stage; card.ondragstart=drag;
        const date = (task.due_date || '').slice(0,10);
        const meta=FlowUI.node('div',null,'task-meta'), actions=FlowUI.node('div',null,'task-actions');
        const edit=FlowUI.node('button','編輯','task-btn');
        edit.onclick=()=>openEditTaskModal(task.id,encodeURIComponent(task.content),stage,date,'');
        const remove=FlowUI.node('button','刪除','task-btn del');remove.onclick=()=>deleteTask(task.id,stage);
        actions.append(edit,remove);meta.append(FlowUI.node('span',date ? `到期：${date}` : '未排日期','due-date-tag'),actions);
        card.append(FlowUI.node('div',task.content,'task-content'),meta);div.append(card);
    }
}

// 拖曳邏輯
function allowDrop(ev) { ev.preventDefault(); }
function drag(ev) {
    ev.dataTransfer.setData("taskId", ev.target.dataset.id);
    ev.dataTransfer.setData("fromStage", ev.target.dataset.stage);
    ev.target.classList.add('dragging');
}
function drop(ev, toStage) {
    ev.preventDefault();
    const taskId = ev.dataTransfer.getData("taskId");
    const fromStage = ev.dataTransfer.getData("fromStage");
    if (fromStage && toStage && fromStage !== toStage) {
        moveTask(taskId, fromStage, toStage);
    }
    document.querySelectorAll('.task-card').forEach(el => el.classList.remove('dragging'));
}

// CRUD
async function addTask() {
    const input = document.getElementById('task-input');
    const dateInput = document.getElementById('task-date');

    if (!input.value.trim()) return;

    const fd = new FormData(); fd.append("list_id", googleTaskListId);
    fd.append('content', input.value);
    
    // Google Tasks 截止日期處理
    if (dateInput.value) {
        fd.append('due_date', dateInput.value); // 後端會處理成 RFC3339
    }

    await FlowUI.request('/api/tasks/add', { method: 'POST', body: fd });
    input.value = '';
    loadTasks();
}

async function moveTask(id, from, to) {
    const fd = new FormData(); fd.append("list_id", googleTaskListId);
    fd.append('task_id', id); fd.append('from_stage', from); fd.append('to_stage', to);
    await FlowUI.request('/api/tasks/move', { method: 'POST', body: fd });
    loadTasks();
}

async function deleteTask(id, stage) {
    showConfirmModal('刪除任務', '確定要刪除此任務？', async () => {
        const fd = new FormData(); fd.append("list_id", googleTaskListId);
        fd.append('task_id', id); fd.append('stage', stage);
        try { await FlowUI.request('/api/tasks/delete', { method: 'POST', body: fd }); await loadTasks(); }
        catch (error) { FlowUI.error(error); }
    });
}

// Edit Modal
function openEditTaskModal(id, contentEnc, stage, dateVal, timeVal) {
    document.getElementById('edit-task-id').value = id;
    document.getElementById('edit-task-stage').value = stage;
    document.getElementById('edit-task-content').value = decodeURIComponent(contentEnc);
    document.getElementById('edit-task-date').value = dateVal || "";
    document.getElementById('edit-task-time').value = timeVal || "";

    document.getElementById('edit-task-modal').style.display = 'flex';
}

function closeEditTaskModal() { document.getElementById('edit-task-modal').style.display = 'none'; }

async function submitEditTask() {
    const id = document.getElementById('edit-task-id').value;
    const stage = document.getElementById('edit-task-stage').value;
    const content = document.getElementById('edit-task-content').value;
    const dateVal = document.getElementById('edit-task-date').value;
    const timeVal = document.getElementById('edit-task-time').value;

    if (!content.trim()) return alert("內容不能為空");

    let due = "";
    if (dateVal) {
        due = dateVal;
        if (timeVal) due += " " + timeVal;
    }

    const fd = new FormData(); fd.append("list_id", googleTaskListId);
    fd.append('task_id', id);
    fd.append('content', content);
    fd.append('stage', stage);
    fd.append('due_date', due);

    await FlowUI.request('/api/tasks/update', { method: 'POST', body: fd });
    closeEditTaskModal();
    loadTasks();
}
const taskWrites = new Set();
function guardedTaskWrite(key, fn) {
    return async (...args) => {
        if (taskWrites.has(key)) return;
        taskWrites.add(key);
        try { return await fn(...args); }
        catch (error) { FlowUI.error(error); }
        finally { taskWrites.delete(key); }
    };
}
addTask = guardedTaskWrite('add', addTask);
moveTask = guardedTaskWrite('move', moveTask);
submitEditTask = guardedTaskWrite('edit', submitEditTask);
