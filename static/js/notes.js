let notesData = [];
let noteLabels = [];
let selectedLabel = '';
let legacyColor = 'yellow';
let noteLayout = matchMedia('(max-width: 768px)').matches ? 'list' : 'grid';
let editingNoteId = null;
// Loaded on demand by openApp, after module preferences.
async function loadNotes() {
    try {
        const result = await FlowUI.request('/api/notes/');
        notesData = result.notes || [];
        noteLabels = result.labels || [];
        renderNotes();
    }
    catch (error) { FlowUI.error(error); }
}
function switchNoteLayout(mode) {
    noteLayout = mode;
    renderNotes();
}

let closeNoteActions = null;
function openNoteActions(trigger, note) {
    const wasOpen = trigger.getAttribute("aria-expanded") === "true";
    closeNoteActions?.();
    if (wasOpen) return;
    const panel = document.getElementById('note-actions');
    panel.showPopover();
    trigger.setAttribute('aria-expanded', 'true');
    const rect = trigger.getBoundingClientRect();
    const top = rect.bottom + panel.offsetHeight + 6 <= window.innerHeight
        ? rect.bottom + 4 : rect.top - panel.offsetHeight - 4;
    panel.style.top = Math.max(4, top) + 'px';
    panel.style.left = Math.max(4, rect.right - panel.offsetWidth) + 'px';
    const remove = document.getElementById('note-remove');
    remove.onclick = () => {
        dismiss();
        trigger.focus({preventScroll: true});
        deleteNote(note.id, note.title);
    };
    const outside = event => {
        if (!panel.contains(event.target) && !trigger.contains(event.target)) dismiss();
    };
    const dismiss = () => {
        panel.hidePopover();
        cleanup();
        closeNoteActions = null;
    };
    const escape = event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            dismiss();
            trigger.focus({preventScroll: true});
        }
    };
    const cleanup = () => {
        trigger.setAttribute('aria-expanded', 'false');
        document.removeEventListener('scroll', dismiss, true);
        window.removeEventListener('resize', dismiss);
        panel.removeEventListener('keydown', escape);
        document.removeEventListener('pointerdown', outside);
        document.removeEventListener('focusin', outside);
    };
    closeNoteActions = dismiss;
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    panel.addEventListener('keydown', escape);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    remove.focus({preventScroll: true});
}

function renderNotes() {
    closeNoteActions?.();
    const box = document.getElementById('notes-view-container');
    for (const mode of ['list', 'grid']) {
        const button = document.getElementById('btn-note-' + mode);
        button.classList.toggle('active', mode === noteLayout);
        button.setAttribute('aria-pressed', String(mode === noteLayout));
    }
    box.className = 'notes-' + noteLayout;
    box.replaceChildren();
    if (!notesData.length) { box.append(FlowUI.node('p', '還沒有筆記，點「新增筆記」開始記錄。')); return; }
    const colors = {yellow: '#e6c229', blue: '#5dade2', green: '#58d68d', pink: '#ec7063'};
    for (const note of notesData) {
        const card = FlowUI.node('article', null, 'note-card');
        const label = noteLabels.find(item => item.id === note.label_id);
        card.style.borderInlineStartColor = label?.hex_color || colors[note.color] || colors.yellow;
        const open = FlowUI.node('button', null, 'note-open');
        open.onclick = () => openNoteModal(note);
        open.append(FlowUI.node('span', note.title, 'note-title'));
        if (note.description?.trim()) open.append(FlowUI.node('span', note.description, 'note-desc'));
        if (note.image_url && FlowUI.url(note.image_url)) {
            const image = FlowUI.node('img');
            image.src = FlowUI.url(note.image_url);
            image.alt = '筆記附件';
            open.append(image);
        }
        const meta = FlowUI.node('span', null, 'note-meta');
        meta.append(FlowUI.node('span', note.created_at, 'note-time'));
        if (label) meta.append(labelChip(label));
        open.append(meta);
        const more = FlowUI.node('button', '⋯', 'note-more');
        more.setAttribute('aria-label', note.title + '的操作');
        more.setAttribute('aria-controls', 'note-actions');
        more.setAttribute('aria-expanded', 'false');
        more.onclick = () => openNoteActions(more, note);
        card.append(open, more);
        box.append(card);
    }
}
function openNoteModal(note = null) {
    editingNoteId = note && note.id || null;
    document.getElementById('note-modal').style.display = 'flex';
    document.querySelector('#note-modal .modal-title').textContent = note ? '編輯筆記' : '新增筆記';
    document.getElementById('modal-note-image').value = '';
    document.getElementById('modal-note-title').value = note?.title || '';
    document.getElementById('modal-note-desc').value = note?.description || '';
    legacyColor = note?.color || 'yellow';
    selectNoteLabel(note?.label_id || '');
    document.getElementById('modal-note-image').disabled = !!note;
    document.getElementById('modal-note-title').focus();
}
function closeNoteModal() { document.getElementById('note-modal').style.display = 'none'; }
async function submitNote() {
    const title = document.getElementById('modal-note-title').value;
    if (!title.trim()) return showAlert('請填寫標題', '內容仍保留在編輯視窗。');
    const button = document.getElementById('note-save-btn');
    if (button.disabled) return;
    const form = new FormData();
    form.append('title', title); form.append('description', document.getElementById('modal-note-desc').value);
    form.append('color', legacyColor);
    if (selectedLabel || editingNoteId) form.append('label_id', selectedLabel || 'none');
    if (editingNoteId) form.append('note_id', editingNoteId);
    else if (document.getElementById('modal-note-image').files[0]) form.append('image', document.getElementById('modal-note-image').files[0]);
    button.disabled = true; button.textContent = '儲存中…';
    try {
        await FlowUI.request(editingNoteId ? '/api/notes/edit' : '/api/notes/add', {method: 'POST', body: form});
        for (const id of ['modal-note-title','modal-note-desc','modal-note-image']) document.getElementById(id).value = '';
        editingNoteId = null; closeNoteModal(); await loadNotes();
    } catch (error) { FlowUI.error(error); }
    finally { button.disabled = false; button.textContent = '儲存'; }
}
async function deleteNote(id, title) {
    showConfirmModal('刪除筆記', '確定移除「' + title + '」？', async () => {
        try { const form = new FormData(); form.append('note_id', id); await FlowUI.request('/api/notes/delete', {method:'POST',body:form}); await loadNotes(); }
        catch (error) { FlowUI.error(error); }
    });
}
const labelEl = id => document.getElementById(id);
const labelTrigger = labelEl('label-trigger');
const labelOptions = labelEl('label-options');
const labelDialog = labelEl('label-editor');
let labelEditingId = '';
let saturation = 0, brightness = 1;

function labelChip(label) {
    const chip = FlowUI.node('span', null, 'note-label-chip');
    const dot = FlowUI.node('i');
    dot.style.background = label.hex_color;
    chip.append(dot, document.createTextNode(label.name));
    return chip;
}
function closeLabelOptions() {
    labelOptions.hidden = true;
    labelTrigger.setAttribute('aria-expanded', 'false');
}
function selectNoteLabel(id) {
    selectedLabel = id;
    const label = noteLabels.find(row => row.id === id);
    labelTrigger.replaceChildren(label ? labelChip(label) : '選擇標籤');
    closeLabelOptions();
}
labelTrigger.onclick = () => {
    if (!labelOptions.hidden) return closeLabelOptions();
    labelOptions.replaceChildren();
    const option = (name, action) => {
        const btn = FlowUI.node('button', name);
        btn.type = 'button';
        btn.onclick = () => { action(); if (!labelDialog.open) labelTrigger.focus(); };
        return btn;
    };
    labelOptions.append(option('無標籤', () => selectNoteLabel('')));
    for (const label of noteLabels) {
        const row = FlowUI.node('div', null, 'label-row');
        const choose = option('', () => selectNoteLabel(label.id));
        choose.append(labelChip(label));
        const edit = option('編輯', () => editLabel(label));
        edit.setAttribute('aria-label', '編輯標籤：' + label.name);
        row.append(choose, edit);
        labelOptions.append(row);
    }
    labelOptions.append(option('＋ 新增標籤', () => editLabel(null)));
    labelOptions.hidden = false;
    labelTrigger.setAttribute('aria-expanded', 'true');
    labelOptions.querySelector('button').focus();
};
document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.note-label-picker')) closeLabelOptions();
});
labelOptions.onkeydown = event => {
    if (event.key === 'Escape') { closeLabelOptions(); labelTrigger.focus(); }
};
let labelWriter;
let labelFocus;
function editLabel(label, writer = saveNoteLabel, focus = () => labelTrigger.focus()) {
    labelWriter = writer;
    labelFocus = focus;
    labelEl("label-error").textContent = "";
    closeLabelOptions();
    labelEditingId = label?.id || '';
    labelEl('label-heading').textContent = label ? '編輯共用標籤' : '新增標籤';
    labelEl('label-name').value = label?.name || '';
    labelEl('label-hex').value = label?.hex_color || '#F3F3F3';
    labelEl('label-hue').value = 0;
    readHex();
    labelDialog.showModal();
    labelEl('label-name').focus();
}
function paintPicker() {
    const plane = labelEl('label-plane');
    plane.style.backgroundColor = 'hsl(' + labelEl('label-hue').value + ' 100% 50%)';
    plane.firstElementChild.style.left = saturation * 100 + '%';
    plane.firstElementChild.style.top = (1 - brightness) * 100 + '%';
    const sample = labelEl('label-sample');
    sample.replaceChildren(labelChip({name:labelEl('label-name').value || '標籤預覽', hex_color:labelEl('label-hex').value}));
}
function readHex() {
    const value = labelEl('label-hex').value;
    if (!/^#[\da-f]{6}$/i.test(value)) return;
    const [r,g,b] = value.slice(1).match(/../g).map(pair => parseInt(pair,16) / 255);
    brightness = Math.max(r,g,b);
    const delta = brightness - Math.min(r,g,b);
    saturation = brightness ? delta / brightness : 0;
    if (delta) {
        const sector = brightness === r ? (g-b)/delta : brightness === g ? 2+(b-r)/delta : 4+(r-g)/delta;
        labelEl('label-hue').value = Math.round((sector * 60 + 360) % 360);
    }
    paintPicker();
}
function writeHex() {
    const hue = Number(labelEl('label-hue').value) / 60;
    const channel = offset => {
        const k = (offset + hue) % 6;
        const value = brightness * (1 - saturation * Math.max(0, Math.min(k, 4-k, 1)));
        return Math.round(value * 255).toString(16).padStart(2,'0');
    };
    labelEl('label-hex').value = ('#' + [5,3,1].map(channel).join('')).toUpperCase();
    paintPicker();
}
const plane = labelEl('label-plane');
function pickPoint(event) {
    const rect = plane.getBoundingClientRect();
    const clamp = value => Math.max(0,Math.min(1,value));
    saturation = clamp((event.clientX - rect.left)/rect.width);
    brightness = 1 - clamp((event.clientY - rect.top)/rect.height);
    writeHex();
}
plane.onpointerdown = event => { plane.setPointerCapture(event.pointerId); pickPoint(event); };
plane.onpointermove = event => { if (plane.hasPointerCapture(event.pointerId)) pickPoint(event); };
labelEl('label-name').oninput = paintPicker;
labelEl('label-hex').oninput = readHex;
labelEl('label-hue').oninput = writeHex;
labelEl('label-cancel').onclick = () => labelDialog.close();
async function saveNoteLabel(form) {
    const saved = await FlowUI.request('/api/notes/labels', {method:'POST',body:form});
    noteLabels = [...noteLabels.filter(row => row.id !== saved.id), saved];
    selectNoteLabel(saved.id);
    renderNotes();
}
labelDialog.onclose = () => labelFocus?.();
labelDialog.oncancel = event => { if (labelEl("label-save").disabled) event.preventDefault(); };
labelEl('label-form').onsubmit = async event => {
    event.preventDefault();
    const button = labelEl('label-save');
    if (button.disabled) return;
    const form = new FormData();
    form.append('name', labelEl('label-name').value.trim());
    form.append('hex_color', labelEl('label-hex').value);
    if (labelEditingId) form.append('label_id', labelEditingId);
    labelEl("label-cancel").disabled = button.disabled = true;
    try {
        await labelWriter(form);
        labelDialog.close();
    } catch (error) { labelEl("label-error").textContent = error.message; }
    finally { labelEl("label-cancel").disabled = button.disabled = false; }
};
