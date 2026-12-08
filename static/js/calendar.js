let editingEvent = null;
let monthExpanded = false;
const mobileCal = matchMedia('(max-width:768px)');
function shiftDay(day,n) {
    const d = new Date(day+'T12:00:00');
    d.setDate(d.getDate()+n);
    return d.toLocaleDateString('en-CA');
}
function showWeek() {
    const cells = [...document.querySelectorAll('#calendar-grid .day-cell')];
    const index = cells.findIndex(c=>c.id==='date-'+selectedDateStr);
    cells.forEach((c,i)=>c.classList.toggle('other-week', !monthExpanded && Math.floor(i/7)!==Math.floor(index/7)));
    const toggle = document.getElementById('week-toggle');
    toggle.textContent = monthExpanded ? '收合至該週' : '展開整月';
    toggle.setAttribute('aria-expanded',String(monthExpanded));
}
function stepCalendar(delta) {
    if (!mobileCal.matches || monthExpanded) return changeMonth(delta);
    selectDate(shiftDay(selectedDateStr, delta * 7));
}
let currentDate = new Date();
let currentMonthEvents = [];
let calendarRequest = 0;
let calendarLabels = null;
let labelRevision = 0;
let calendarBusy = false;
function eventLabel(e) {
    return calendarLabels?.labels.find(l => l.id === calendarLabels.assignments[e.label_key]);
}
// ★ 初始化預設選中今天 ★
let selectedDateStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

async function initCalendar() {
    // 確保回到今天時更新變數
    if (!selectedDateStr) selectedDateStr = new Date().toLocaleDateString('en-CA');
    renderCalendar();
    selectDate(selectedDateStr);
    await fetchEvents();
}

function renderCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const monthNames = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
    document.getElementById('cal-month-title').innerText = `${year}年 ${monthNames[month]}`;

    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toLocaleDateString('en-CA');

    const lastWeekday = new Date(year, month + 1, 0).getDay();
    for (let offset = 1 - firstDay; offset <= daysInMonth + 6 - lastWeekday; offset++) {
        const day = new Date(year, month, offset, 12);
        const dateStr = day.toLocaleDateString('en-CA');
        const adjacent = day.getMonth() !== month;
        const isToday = (dateStr === todayStr);
        const isSelected = (dateStr === selectedDateStr);

        // 渲染紅點
        const dayEvents = currentMonthEvents.filter(e => {
            const s = e.start.split('T')[0];
            const end = e.end.split('T')[0];
            // 判斷日期是否在行程範圍內
            if (e.is_all_day) return dateStr >= s && dateStr < end;
            return dateStr >= s && dateStr <= end;
        });

        let dotsHtml = '';
        if (dayEvents.length > 0) {
            const count = Math.min(dayEvents.length, 3);
            for (const item of dayEvents.slice(0, count)) {
                const dot = document.createElement('div');
                dot.className = 'event-dot';
                const label = eventLabel(item);
                if (label) {
                    dot.style.setProperty('background', label.hex_color, 'important');
                    dot.title = label.name;
                }
                dotsHtml += dot.outerHTML;
            }
        }

        grid.innerHTML += `
            <div class="day-cell ${adjacent ? 'adjacent-month' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}"
                 id="date-${dateStr}" onclick="selectDate('${dateStr}')">
                <div class="day-number">${day.getDate()}</div>
                <div class="event-dots">${dotsHtml}</div>${dayEvents.length ? `<span class="event-count">${dayEvents.length} 筆</span>` : ""}
            </div>`;
    }
}

const calendarSources = [
    {id:'calendar', name:'Google Calendar', endpoint:'/api/calendar/events'},
    {id:'icloud', name:'iCloud Calendar', endpoint:'/api/calendar/icloud/events'}
];

function renderCalendarServices(results = []) {
    const list = document.getElementById('cal-services-list');
    list.replaceChildren();
    let connected = 0;
    calendarSources.forEach((source, index) => {
        const result = results[index];
        let status = '檢查中…';
        let action = null;
        if (result?.status === 'fulfilled') {
            if (result.value.status === 'not_configured') {
                status = '未連結';
                action = '連結';
            } else {
                status = '已連線';
                connected++;
            }
        } else if (result?.status === 'rejected') {
            const error = result.reason;
            if (error?.connectionRequired || error?.httpStatus === 401) {
                status = error.reauthRequired ? '授權已失效' : '未連結';
                action = error.reauthRequired ? '重新連結' : '連結';
            } else {
                status = '暫時無法載入';
                action = '重試';
            }
        }
        const row = document.createElement('div');
        row.className = 'cal-service-row';
        const name = document.createElement('strong');
        name.textContent = source.name;
        const detail = document.createElement('small');
        detail.textContent = status;
        row.append(name, detail);
        if (action) {
            const retry = action === '重試';
            const control = document.createElement(retry ? 'button' : 'a');
            control.textContent = action;
            control.setAttribute('aria-label', action + ' ' + source.name);
            if (retry) control.onclick = fetchEvents;
            else control.href = '/account?connect=' + source.id + '#connections';
            row.append(control);
        } else if (status === '已連線') {
            detail.className = 'cal-service-connected';
        }
        list.append(row);
    });
    document.getElementById('cal-services-count').textContent =
        results.length ? connected + '/' + calendarSources.length : '…';
}
async function fetchEvents() {
    const requestId = ++calendarRequest;
    renderCalendarServices();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth() + 1;
    try {
        const revision = labelRevision;
        const results = await Promise.allSettled([
            ...calendarSources.map(source => FlowUI.request(
                `${source.endpoint}?year=${year}&month=${month}&full_weeks=true`)),
            FlowUI.request("/api/calendar/labels")
        ]);
        if (requestId !== calendarRequest) return;
        const [google, icloud] = results;
        const labels = results.at(-1);
        if (revision === labelRevision) calendarLabels = labels.value || null;
        const data = {events: [
            ...(google.status === 'fulfilled' ? (google.value.events || []).map(e => ({...e, source: 'google'})) : []),
            ...(icloud.status === 'fulfilled' ? icloud.value.events || [] : [])
        ]};
        renderCalendarServices(results.slice(0,-1));
        if (requestId !== calendarRequest) return;
        // 移除 loading
        const title = document.getElementById('cal-month-title').innerText.split(' (')[0];
        document.getElementById('cal-month-title').innerText = title;

        if (data.error) return;
        currentMonthEvents = data.events || [];
        document.getElementById('cal-label-status').textContent = !calendarLabels && currentMonthEvents.length ? '標籤讀取失敗，請重新整理' : '';

        renderCalendar(); // 重繪紅點
        if (document.getElementById(`date-${selectedDateStr}`)) selectDate(selectedDateStr);

    } catch (e) { if (requestId === calendarRequest) { renderCalendar(); FlowUI.error(e); } }
}

function selectDate(dateStr) {
    selectedDateStr = dateStr;
    const selected = new Date(dateStr + 'T12:00:00');
    if (currentDate.getMonth() !== selected.getMonth() || currentDate.getFullYear() !== selected.getFullYear()) {
        currentDate = selected;
        return initCalendar();
    }
    showWeek();
    document.querySelectorAll('.day-cell').forEach(el => el.classList.remove('selected'));
    const cell = document.getElementById(`date-${dateStr}`);
    if (cell) cell.classList.add('selected');

    document.getElementById('selected-date-title').innerText = `${dateStr} 行程`;
    const list = document.getElementById('event-list');

    const events = currentMonthEvents.filter(e => {
        const s = e.start.split('T')[0];
        const end = e.end.split('T')[0];
        if (e.is_all_day) return dateStr >= s && dateStr < end;
        return dateStr >= s && dateStr <= end;
    });

    if (events.length === 0) {
        list.innerHTML = '<div style="text-align:center; color:var(--text-sub); margin-top:50px;">無行程</div>';
    } else {
        list.replaceChildren();
        events.forEach(e => {
            const card = FlowUI.node('div', null, 'event-card');
            const time = e.is_all_day ? '全天' : `${new Date(e.start).toLocaleTimeString('zh-TW')} – ${new Date(e.end).toLocaleTimeString('zh-TW')}`;
            card.append(FlowUI.node('div', `${e.source === 'icloud' ? (e.read_only ? 'iCloud · 唯讀' : 'iCloud') : 'Google'} · ${time}`, 'event-time'), FlowUI.node('div', e.summary, 'event-title'));
            if (e.location) card.append(FlowUI.node("div", e.location, "event-location"));
            attachEventActions(card, e);
            list.append(card);
        });
    }
}

// === Modal & CRUD ===
function openEventModal(mode, dataStr = null) {
    const modal = document.getElementById('event-modal');
    editingEvent = dataStr ? JSON.parse(decodeURIComponent(dataStr)) : null;
    document.getElementById('evt-location').value = editingEvent?.location || '';
    document.getElementById('evt-error').textContent='';
    document.getElementById('evt-source').textContent = editingEvent?.source==='icloud' ? '儲存至 iCloud' : '儲存至 Google';
    const title = document.getElementById('event-modal-title');

    document.getElementById('evt-id').value = "";
    document.getElementById('evt-summary').value = "";
    document.getElementById('evt-desc').value = "";

    if (mode === 'add') {
        title.innerText = "新增行程";
        // ★ 關鍵：預設日期為當前選取的日期 ★
        document.getElementById('evt-start-date').value = selectedDateStr;
        document.getElementById('evt-end-date').value = selectedDateStr;
        document.getElementById('evt-start-time').value = "09:00";
        document.getElementById('evt-end-time').value = "10:00";
        document.getElementById('evt-all-day').checked = false;
    } else if (mode === 'edit' && dataStr) {
        title.innerText = "編輯行程";
        const evt = editingEvent;
        document.getElementById('evt-id').value = evt.id;
        document.getElementById('evt-summary').value = evt.summary;
        document.getElementById('evt-desc').value = evt.description || "";

        if (evt.is_all_day) {
            document.getElementById('evt-all-day').checked = true;
            document.getElementById('evt-start-date').value = evt.start;
            document.getElementById('evt-end-date').value = shiftDay(evt.end,-1);
        } else {
            document.getElementById('evt-all-day').checked = false;
            document.getElementById('evt-start-date').value = evt.start.split('T')[0];
            document.getElementById('evt-start-time').value = evt.start.split('T')[1].substring(0, 5);
            document.getElementById('evt-end-date').value = evt.end.split('T')[0];
            document.getElementById('evt-end-time').value = evt.end.split('T')[1].substring(0, 5);
        }
    }
    toggleTimeInputs();
    modal.style.display = 'flex';
}

function closeEventModal() { document.getElementById('event-modal').style.display = 'none'; }

function toggleTimeInputs() {
    const isAllDay = document.getElementById('evt-all-day').checked;
    const timeInputs = [document.getElementById('evt-start-time'), document.getElementById('evt-end-time')];
    timeInputs.forEach(el => el.disabled = isAllDay);
    timeInputs.forEach(el => el.style.opacity = isAllDay ? '0.3' : '1');
}

async function submitEvent() {
    const id = document.getElementById('evt-id').value;
    const summary = document.getElementById('evt-summary').value;
    const desc = document.getElementById('evt-desc').value;
    const sDate = document.getElementById('evt-start-date').value;
    const sTime = document.getElementById('evt-start-time').value;
    const eDate = document.getElementById('evt-end-date').value;
    const eTime = document.getElementById('evt-end-time').value;
    const allDay = document.getElementById('evt-all-day').checked;

    if (!summary) return alert("請輸入標題");

    const fd = new FormData();
    fd.append('summary', summary);
    fd.append('description', desc);
    fd.append('start_date', sDate);
    fd.append('end_date', allDay && eDate ? shiftDay(eDate,1) : eDate);
    fd.append('location',document.getElementById('evt-location').value);
    fd.append('include_location','true');
    fd.append('start_time', sTime);
    fd.append('end_time', eTime);
    fd.append('is_all_day', allDay);

    let url = '/api/calendar/add';
    if (id) {
        url = '/api/calendar/update';
        if (editingEvent?.source==='icloud') {
            url='/api/calendar/icloud/update';
            fd.append('version',editingEvent.version);
            fd.append('event_key',editingEvent.label_key);
        }
        fd.append('event_id', id);
    }

    const btn = document.querySelector('#event-modal .btn-confirm');
    const oldText = btn.innerText;
    btn.innerText = "處理中...";
    btn.disabled = true;

    try {
        await FlowUI.request(url, { method: 'POST', body: fd });
        closeEventModal();
        selectedDateStr=sDate;
        currentDate=new Date(sDate+'T12:00:00');
        currentMonthEvents = [];
        await initCalendar();
    } catch (e) { document.getElementById('evt-error').textContent=e.message; }
    finally { btn.innerText = oldText; btn.disabled = false; }
}

async function deleteEvent(id) {
    showConfirmModal('刪除行程', '確定要從 Google 日曆刪除此項目嗎？', async () => {
        const fd = new FormData();
        fd.append('event_id', id);
        try { await FlowUI.request('/api/calendar/delete', { method: 'POST', body: fd }); await fetchEvents(); }
        catch (error) { FlowUI.error(error); }
    });
}

function changeMonth(delta) { currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + delta, 1); selectedDateStr = currentDate.toLocaleDateString('en-CA'); currentMonthEvents = []; initCalendar(); }
function goToToday() {
    currentDate = new Date();
    selectedDateStr = currentDate.toLocaleDateString('en-CA');
    initCalendar();
}
function attachEventActions(card, event) {
    const key = event.label_key;
    const canLabel = key && calendarLabels;
    if (event.read_only && !canLabel) return;
    const label = eventLabel(event);
    const trigger = FlowUI.node('button', '⋯', 'event-more');
    trigger.dataset.key = key;
    trigger.setAttribute('aria-label', event.summary + '的操作');
    if (label) {
        card.append(labelChip(label));
        card.style.setProperty('border-left-color', label.hex_color, 'important');
    }
    const panel = FlowUI.node('div', null, 'calendar-label-menu');
    panel.popover = 'auto';
    trigger.popoverTargetElement = panel;
    card.append(trigger, panel);
    const focus = () => Array.from(document.querySelectorAll('.event-more'))
        .find(btn => btn.dataset.key === key)?.focus({preventScroll:true});
    async function write(endpoint, form) {
        if (calendarBusy) throw new Error('正在儲存，請稍後再試');
        calendarBusy = true;
        const state = calendarLabels;
        try {
            const result = await FlowUI.request('/api/calendar/'+endpoint, {method:'POST',body:form});
            const latest = calendarLabels || state;
            if (endpoint === 'labels') latest.labels = [...latest.labels.filter(l => l.id !== result.id),result];
            if (form.has('event_key')) latest.assignments[key] = result.id || form.get('label_id');
            calendarLabels = latest;
            labelRevision++;
            renderCalendar();
            selectDate(selectedDateStr);
        } finally { calendarBusy = false; }
    }
    function editor(row) {
        panel.hidePopover();
        editLabel(row, form => {
            if (!row) form.append('event_key',key);
            return write('labels',form);
        }, focus);
    }
    async function choose(id) {
        const form = new FormData();
        form.append('event_key',key);
        form.append('label_id',id);
        panel.hidePopover();
        try { await write('assignment',form); focus(); }
        catch(error) { FlowUI.error(error); }
    }
    function button(content, click) {
        const btn = document.createElement('button');
        btn.append(content);
        btn.onclick = click;
        return btn;
    }
    function showActions() {
        panel.replaceChildren();
        if (!event.read_only) panel.append(button('編輯行程', () => {
            panel.hidePopover();
            openEventModal('edit', encodeURIComponent(JSON.stringify(event)));
            document.getElementById('evt-summary').focus();
        }));
        if (canLabel) panel.append(button('設定標籤', showLabels));
        if (!event.read_only && event.source === 'google') {
            const remove = button('刪除行程', () => {
                panel.hidePopover();
                deleteEvent(event.id);
            });
            remove.className = 'calendar-remove';
            panel.append(remove);
        }
        if (panel.matches(':popover-open')) panel.firstChild.focus({preventScroll:true});
        else panel.firstChild.autofocus = true;
    }
    function showLabels() {
        panel.replaceChildren(button('‹ 返回操作', showActions), button('＋ 新增標籤', () => editor(null)));
        panel.firstChild.focus({preventScroll:true});
        for (const row of calendarLabels.labels) {
            const line = FlowUI.node('div',null,'label-row');
            const edit = button('編輯',()=>editor(row));
            edit.setAttribute('aria-label','編輯標籤：'+row.name);
            const option = button(labelChip(row),()=>choose(row.id));
            option.setAttribute('aria-pressed',String(row.id === label?.id));
            line.append(option,edit);
            panel.append(line);
        }
        if (label) panel.append(button('移除行程標籤',()=>choose('')));
    }
    function positionPanel() {
        const rect = trigger.getBoundingClientRect();
        const above = rect.top > innerHeight - rect.bottom && innerHeight - rect.bottom < 240;
        panel.style.left = Math.max(8,Math.min(rect.right-224,innerWidth-232))+'px';
        panel.style.top = above ? 'auto' : rect.bottom+4+'px';
        panel.style.bottom = above ? innerHeight-rect.top+4+'px' : 'auto';
    }
    panel.positionPanel = positionPanel;
    panel.onbeforetoggle = e => {
        if (e.newState === 'open') {
            showActions();
            positionPanel();
        }
    };
}

const servicesPanel = document.getElementById('cal-services-panel');
const servicesTrigger = document.getElementById('cal-services-trigger');
function placeServicesPanel() {
    const rect = servicesTrigger.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const top = rect.bottom + 6;
    const panelWidth = Math.min(320, width - 24);
    servicesPanel.style.top = top + 'px';
    servicesPanel.style.left = Math.max(12, Math.min(rect.left, width - panelWidth - 12)) + 'px';
    servicesPanel.style.setProperty('--services-space', Math.max(0, window.innerHeight - top - 12) + 'px');
}
servicesPanel.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') placeServicesPanel();
});
function repositionCalendarMenu() {
    if (servicesPanel.matches(':popover-open')) placeServicesPanel();
    document.querySelector('.calendar-label-menu:popover-open')?.positionPanel();
}
document.getElementById('view-calendar').addEventListener('scroll', repositionCalendarMenu, true);
window.addEventListener('resize', repositionCalendarMenu);
