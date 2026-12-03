let notesData = [];
let noteLayout = matchMedia('(max-width: 768px)').matches ? 'list' : 'grid';
let editingNoteId = null;
// Loaded on demand by openApp, after module preferences.
async function loadNotes() {
    try { notesData = (await FlowUI.request('/api/notes/')).notes || []; renderNotes(); }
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
        card.style.borderInlineStartColor = colors[note.color] || colors.yellow;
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
        open.append(FlowUI.node('span', note.created_at, 'note-time'));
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
    document.getElementById('modal-note-color').value = note?.color || 'yellow';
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
    form.append('color', document.getElementById('modal-note-color').value);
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
