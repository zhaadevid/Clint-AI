/* ==========================================
   NexusTask Pro — Modern JavaScript Application Logic
   ========================================== */

// Initial Demo Tasks State
const defaultTasks = [
    {
        id: 'task-1',
        title: 'Desain Sistem UI/UX Mobile App',
        description: 'Membuat wireframe dan high-fidelity prototype untuk aplikasi mobile klien.',
        category: 'Desain',
        priority: 'high',
        dueDate: '2026-12-25',
        status: 'in-progress'
    },
    {
        id: 'task-2',
        title: 'Integrasi API Autentikasi OAuth2',
        description: 'Menghubungkan layanan login Google & GitHub pada backend server.',
        category: 'Pengembangan',
        priority: 'high',
        dueDate: '2026-12-20',
        status: 'todo'
    },
    {
        id: 'task-3',
        title: 'Kampanye Pemasaran Q1 2027',
        description: 'Menyiapkan materi iklan banner dan copywriting untuk media sosial.',
        category: 'Pemasaran',
        priority: 'medium',
        dueDate: '2027-01-05',
        status: 'todo'
    },
    {
        id: 'task-4',
        title: 'Riset Tren Teknologi AI Terbaru',
        description: 'Menganalisis integrasi model bahasa besar untuk fitur asisten otomatis.',
        category: 'Riset',
        priority: 'low',
        dueDate: '2026-12-18',
        status: 'completed'
    },
    {
        id: 'task-5',
        title: 'Optimasi Kecepatan Query Database',
        description: 'Melakukan indexing pada tabel utama untuk mempercepat response time API.',
        category: 'Pengembangan',
        priority: 'medium',
        dueDate: '2026-12-22',
        status: 'completed'
    }
];

// App State
let tasks = JSON.parse(localStorage.getItem('nexastask_data')) || defaultTasks;
let currentTheme = localStorage.getItem('nexastask_theme') || 'light';
let currentEditId = null;

// DOMContentLoaded Initialization
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNavigation();
    initEventListeners();
    renderAll();
});

// Theme Management
function initTheme() {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const themeIcon = document.getElementById('themeIcon');
    const darkModeSwitch = document.getElementById('darkModeSwitch');
    
    if (currentTheme === 'dark') {
        if (themeIcon) themeIcon.className = 'fa-solid fa-sun';
        if (darkModeSwitch) darkModeSwitch.checked = true;
    } else {
        if (themeIcon) themeIcon.className = 'fa-solid fa-moon';
        if (darkModeSwitch) darkModeSwitch.checked = false;
    }
}

function toggleTheme() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    localStorage.setItem('nexastask_theme', currentTheme);
    initTheme();
    showToast(`Tema diubah ke ${currentTheme === 'dark' ? 'Gelap' : 'Terang'}`, 'success');
}

// Navigation Views
function initNavigation() {
    const navLinks = document.querySelectorAll('.sidebar-nav a');
    const views = document.querySelectorAll('.view-section');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetView = link.getAttribute('data-view');
            
            navLinks.forEach(l => l.parentElement.classList.remove('active'));
            link.parentElement.classList.add('active');

            views.forEach(v => {
                v.classList.remove('active');
                if (v.id === `view-${targetView}`) {
                    v.classList.add('active');
                }
            });

            // Close mobile sidebar if open
            const sidebar = document.getElementById('sidebar');
            if (sidebar) sidebar.classList.remove('open');
            
            renderAll();
        });
    });

    // Mobile Sidebar Toggles
    const sidebarOpenBtn = document.getElementById('sidebarOpenBtn');
    const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
    const sidebar = document.getElementById('sidebar');

    if (sidebarOpenBtn) {
        sidebarOpenBtn.addEventListener('click', () => sidebar.classList.add('open'));
    }
    if (sidebarCloseBtn) {
        sidebarCloseBtn.addEventListener('click', () => sidebar.classList.remove('open'));
    }

    // Goto Kanban from Dashboard
    document.querySelectorAll('[data-action="goto-kanban"]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelector('[data-view="kanban"]').click();
        });
    });
}

// Event Listeners
function initEventListeners() {
    // Theme Toggle
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);

    const darkModeSwitch = document.getElementById('darkModeSwitch');
    if (darkModeSwitch) darkModeSwitch.addEventListener('change', toggleTheme);

    // Add Task Button
    const addNewTaskBtn = document.getElementById('addNewTaskBtn');
    if (addNewTaskBtn) addNewTaskBtn.addEventListener('click', () => openTaskModal());

    // Task Form Submit
    const taskForm = document.getElementById('taskForm');
    if (taskForm) taskForm.addEventListener('submit', handleTaskFormSubmit);

    // Global Search
    const globalSearchInput = document.getElementById('globalSearchInput');
    if (globalSearchInput) {
        globalSearchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            if (query.trim().length > 0) {
                document.querySelector('[data-view="tasks"]').click();
                const tableSearch = document.getElementById('tableSearchInput');
                if (tableSearch) {
                    tableSearch.value = query;
                    renderFullTasksTable();
                }
            }
        });
    }

    // Table Filters & Search
    const tableSearchInput = document.getElementById('tableSearchInput');
    const filterPrioritySelect = document.getElementById('filterPrioritySelect');
    const filterStatusSelect = document.getElementById('filterStatusSelect');

    if (tableSearchInput) tableSearchInput.addEventListener('input', renderFullTasksTable);
    if (filterPrioritySelect) filterPrioritySelect.addEventListener('change', renderFullTasksTable);
    if (filterStatusSelect) filterStatusSelect.addEventListener('change', renderFullTasksTable);

    // Quick Notes Persistence
    const savedNotes = localStorage.getItem('nexastask_notes') || '';
    const quickNotesText = document.getElementById('quickNotesText');
    if (quickNotesText) {
        quickNotesText.value = savedNotes;
        document.getElementById('saveNotesBtn').addEventListener('click', () => {
            localStorage.setItem('nexastask_notes', quickNotesText.value);
            showToast('Catatan cepat berhasil disimpan!', 'success');
        });
    }

    // Settings Actions
    const resetDataBtn = document.getElementById('resetDataBtn');
    if (resetDataBtn) {
        resetDataBtn.addEventListener('click', () => {
            if (confirm('Kembalikan data ke awal (demo tasks)?')) {
                tasks = [...defaultTasks];
                saveTasksToStorage();
                renderAll();
                showToast('Data berhasil di-reset!', 'success');
            }
        });
    }

    const clearDataBtn = document.getElementById('clearDataBtn');
    if (clearDataBtn) {
        clearDataBtn.addEventListener('click', () => {
            if (confirm('Hapus seluruh data tugas? Tindakan ini tidak dapat dibatalkan.')) {
                tasks = [];
                saveTasksToStorage();
                renderAll();
                showToast('Semua data telah dihapus.', 'error');
            }
        });
    }
}

// Render All Components
function renderAll() {
    saveTasksToStorage();
    renderDashboard();
    renderKanban();
    renderFullTasksTable();
    renderAnalytics();
}

// Storage Helpers
function saveTasksToStorage() {
    localStorage.setItem('nexastask_data', JSON.stringify(tasks));
}

// Dashboard Rendering
function renderDashboard() {
    const total = tasks.length;
    const inProgress = tasks.filter(t => t.status === 'in-progress').length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    document.getElementById('kpiTotalTasks').textContent = total;
    document.getElementById('kpiInProgress').textContent = inProgress;
    document.getElementById('kpiCompleted').textContent = completed;
    document.getElementById('kpiRate').textContent = `${rate}%`;

    // Priority counts
    const high = tasks.filter(t => t.priority === 'high').length;
    const medium = tasks.filter(t => t.priority === 'medium').length;
    const low = tasks.filter(t => t.priority === 'low').length;

    document.getElementById('countHigh').textContent = high;
    document.getElementById('countMedium').textContent = medium;
    document.getElementById('countLow').textContent = low;

    document.getElementById('barHigh').style.width = total > 0 ? `${(high / total) * 100}%` : '0%';
    document.getElementById('barMedium').style.width = total > 0 ? `${(medium / total) * 100}%` : '0%';
    document.getElementById('barLow').style.width = total > 0 ? `${(low / total) * 100}%` : '0%';

    // Recent Tasks Table (Top 5)
    const recentTableBody = document.getElementById('recentTasksTableBody');
    if (recentTableBody) {
        recentTableBody.innerHTML = '';
        const recent = [...tasks].slice(0, 5);

        if (recent.length === 0) {
            recentTableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-secondary);">Belum ada tugas.</td></tr>`;
            return;
        }

        recent.forEach(t => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${escapeHtml(t.title)}</strong></td>
                <td><span class="badge-priority ${t.priority}">${formatPriority(t.priority)}</span></td>
                <td>${t.dueDate || '-'}</td>
                <td><span class="badge-status ${t.status}">${formatStatus(t.status)}</span></td>
            `;
            recentTableBody.appendChild(tr);
        });
    }
}

// Kanban Rendering
function renderKanban() {
    const todoCol = document.getElementById('kanbanColTodo');
    const inProgressCol = document.getElementById('kanbanColInProgress');
    const completedCol = document.getElementById('kanbanColCompleted');

    if (!todoCol || !inProgressCol || !completedCol) return;

    todoCol.innerHTML = '';
    inProgressCol.innerHTML = '';
    completedCol.innerHTML = '';

    const todoTasks = tasks.filter(t => t.status === 'todo');
    const inProgressTasks = tasks.filter(t => t.status === 'in-progress');
    const completedTasks = tasks.filter(t => t.status === 'completed');

    document.getElementById('countColTodo').textContent = todoTasks.length;
    document.getElementById('countColInProgress').textContent = inProgressTasks.length;
    document.getElementById('countColCompleted').textContent = completedTasks.length;

    renderKanbanCards(todoTasks, todoCol);
    renderKanbanCards(inProgressTasks, inProgressCol);
    renderKanbanCards(completedTasks, completedCol);
}

function renderKanbanCards(taskList, container) {
    if (taskList.length === 0) {
        container.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 12px; padding: 20px 0;">Tidak ada tugas</div>`;
        return;
    }

    taskList.forEach(t => {
        const card = document.createElement('div');
        card.className = 'kanban-card';
        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', t.id);
        });

        card.innerHTML = `
            <div class="kanban-card-top">
                <h4>${escapeHtml(t.title)}</h4>
                <span class="badge-priority ${t.priority}">${formatPriority(t.priority)}</span>
            </div>
            <p class="kanban-card-desc">${escapeHtml(t.description || 'Tidak ada deskripsi.')}</p>
            <div class="kanban-card-footer">
                <span><i class="fa-regular fa-calendar"></i> ${t.dueDate || 'Tanpa tenggat'}</span>
                <div class="card-actions-dropdown">
                    <button class="card-action-btn" onclick="openTaskModal('${t.id}')" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button class="card-action-btn" onclick="deleteTask('${t.id}')" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

// Drag and Drop Handlers
function allowDrop(e) {
    e.preventDefault();
}

function dropTask(e, newStatus) {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
        const task = tasks.find(t => t.id === taskId);
        if (task && task.status !== newStatus) {
            task.status = newStatus;
            renderAll();
            showToast(`Status tugas dipindah ke ${formatStatus(newStatus)}`, 'success');
        }
    }
}

// Full Tasks Table Rendering
function renderFullTasksTable() {
    const tbody = document.getElementById('fullTasksTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    const searchQuery = (document.getElementById('tableSearchInput')?.value || '').toLowerCase();
    const priorityFilter = document.getElementById('filterPrioritySelect')?.value || '';
    const statusFilter = document.getElementById('filterStatusSelect')?.value || '';

    let filtered = tasks.filter(t => {
        const matchesSearch = t.title.toLowerCase().includes(searchQuery) || (t.description && t.description.toLowerCase().includes(searchQuery));
        const matchesPriority = priorityFilter ? t.priority === priorityFilter : true;
        const matchesStatus = statusFilter ? t.status === statusFilter : true;
        return matchesSearch && matchesPriority && matchesStatus;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-secondary); padding: 30px;">Tidak ditemukan tugas yang sesuai filter.</td></tr>`;
        return;
    }

    filtered.forEach(t => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong>${escapeHtml(t.title)}</strong>
                <div style="color: var(--text-secondary); font-size: 12px; margin-top: 2px;">${escapeHtml(t.description || '')}</div>
            </td>
            <td><span class="badge bg-blue-light text-blue" style="font-size: 11px; padding: 3px 8px; border-radius: 4px;">${escapeHtml(t.category || 'Umum')}</span></td>
            <td><span class="badge-priority ${t.priority}">${formatPriority(t.priority)}</span></td>
            <td>${t.dueDate || '-'}</td>
            <td><span class="badge-status ${t.status}">${formatStatus(t.status)}</span></td>
            <td>
                <div style="display: flex; gap: 8px;">
                    <button class="btn btn-sm btn-outline" onclick="openTaskModal('${t.id}')"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteTask('${t.id}')"><i class="fa-solid fa-trash"></i></button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Analytics Rendering
function renderAnalytics() {
    const total = tasks.length;
    const todo = tasks.filter(t => t.status === 'todo').length;
    const inProg = tasks.filter(t => t.status === 'in-progress').length;
    const comp = tasks.filter(t => t.status === 'completed').length;

    const todoBar = document.getElementById('chartBarTodo');
    const inProgBar = document.getElementById('chartBarInProgress');
    const compBar = document.getElementById('chartBarCompleted');

    if (todoBar && inProgBar && compBar) {
        const max = Math.max(total, 1);
        todoBar.style.height = `${Math.max((todo / max) * 100, 15)}%`;
        todoBar.querySelector('span').textContent = todo;

        inProgBar.style.height = `${Math.max((inProg / max) * 100, 15)}%`;
        inProgBar.querySelector('span').textContent = inProg;

        compBar.style.height = `${Math.max((comp / max) * 100, 15)}%`;
        compBar.querySelector('span').textContent = comp;
    }
}

// Modal Handlers (Add / Edit)
function openTaskModal(taskId = null) {
    currentEditId = taskId;
    const modal = document.getElementById('taskModal');
    const modalTitle = document.getElementById('modalTitle');
    const form = document.getElementById('taskForm');

    form.reset();

    if (taskId) {
        modalTitle.textContent = 'Edit Tugas';
        const task = tasks.find(t => t.id === taskId);
        if (task) {
            document.getElementById('taskIdInput').value = task.id;
            document.getElementById('taskTitleInput').value = task.title;
            document.getElementById('taskDescInput').value = task.description || '';
            document.getElementById('taskCategoryInput').value = task.category || 'Desain';
            document.getElementById('taskPriorityInput').value = task.priority;
            document.getElementById('taskDueDateInput').value = task.dueDate || '';
            document.getElementById('taskStatusInput').value = task.status;
        }
    } else {
        modalTitle.textContent = 'Tambah Tugas Baru';
        document.getElementById('taskIdInput').value = '';
        document.getElementById('taskDueDateInput').value = new Date().toISOString().split('T')[0];
    }

    modal.classList.add('active');
}

function closeTaskModal() {
    const modal = document.getElementById('taskModal');
    if (modal) modal.classList.remove('active');
    currentEditId = null;
}

function handleTaskFormSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('taskIdInput').value;
    const title = document.getElementById('taskTitleInput').value.trim();
    const description = document.getElementById('taskDescInput').value.trim();
    const category = document.getElementById('taskCategoryInput').value;
    const priority = document.getElementById('taskPriorityInput').value;
    const dueDate = document.getElementById('taskDueDateInput').value;
    const status = document.getElementById('taskStatusInput').value;

    if (!title) {
        showToast('Judul tugas wajib diisi!', 'error');
        return;
    }

    if (id) {
        // Edit existing
        const index = tasks.findIndex(t => t.id === id);
        if (index !== -1) {
            tasks[index] = { ...tasks[index], title, description, category, priority, dueDate, status };
            showToast('Tugas berhasil diperbarui!', 'success');
        }
    } else {
        // Add new
        const newTask = {
            id: 'task-' + Date.now(),
            title,
            description,
            category,
            priority,
            dueDate,
            status
        };
        tasks.unshift(newTask);
        showToast('Tugas baru berhasil ditambahkan!', 'success');
    }

    closeTaskModal();
    renderAll();
}

function deleteTask(id) {
    if (confirm('Apakah Anda yakin ingin menghapus tugas ini?')) {
        tasks = tasks.filter(t => t.id !== id);
        renderAll();
        showToast('Tugas berhasil dihapus.', 'success');
    }
}

// Utility Helpers
function formatPriority(p) {
    switch(p) {
        case 'high': return 'Tinggi';
        case 'medium': return 'Sedang';
        case 'low': return 'Rendah';
        default: return p;
    }
}

function formatStatus(s) {
    switch(s) {
        case 'todo': return 'Belum Mulai';
        case 'in-progress': return 'Sedang Dikerjakan';
        case 'completed': return 'Selesai';
        default: return s;
    }
}

function escapeHtml(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === 'success' ? '<i class="fa-solid fa-circle-check text-green"></i>' : '<i class="fa-solid fa-circle-exclamation text-red"></i>';
    toast.innerHTML = `${icon} <span>${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}