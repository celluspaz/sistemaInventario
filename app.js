// --- API Helpers ---
const API_URL = 'http://localhost:3000/api';

async function fetchAPI(endpoint, options = {}) {
    try {
        const res = await fetch(`${API_URL}${endpoint}`, {
            headers: { 'Content-Type': 'application/json' },
            ...options
        });
        const data = await res.json();
        return data;
    } catch (err) {
        console.error('API Error:', err);
        return null;
    }
}

// --- STATE ---
let currentUser = null;
try { currentUser = sessionStorage.getItem('currentUser'); } catch(e) {}
let appEl = document.getElementById('app');
let isEditMode = false;
let currentSectorId = null;
let currentElementType = 'desk';

// --- ROUTER ---
function router() {
    try {
        const hash = window.location.hash || '#/';
        appEl.innerHTML = ''; // Clear current view

        if (!currentUser && hash !== '#/login') {
            window.location.hash = '#/login';
            return;
        }

        if (hash === '#/login') {
            renderLogin();
        } else if (hash === '#/') {
            renderLayout(renderDashboard);
        } else if (hash === '#/setores') {
            renderLayout(renderSectors);
        } else if (hash === '#/atualizacoes') {
            renderLayout(renderUpdates);
        } else if (hash.startsWith('#/atualizacoes/')) {
            const id = hash.split('/')[2];
            renderLayout(() => renderSectorUpdates(id));
        } else if (hash.startsWith('#/setor/')) {
            const id = hash.split('/')[2];
            renderLayout(() => renderSectorMap(id));
        }
    } catch(err) {
        document.getElementById('error-log').innerText = "Erro no app: " + err.message;
        document.getElementById('error-log').style.display = "block";
    }
}

window.addEventListener('hashchange', router);

// --- VIEWS ---

function renderLogin() {
    appEl.innerHTML = `
        <div class="login-page">
            <div class="glass-panel login-box">
                <img src="https://upload.wikimedia.org/wikipedia/commons/4/4b/Brasao-caxias.png" alt="Logo Prefeitura" style="height: 100px; margin: 0 auto; object-fit: contain;">
                <h2><i class="fa-solid fa-boxes-stacked" style="color: var(--primary)"></i> Inventário</h2>
                <p style="color: var(--text-muted)">Prefeitura de Caxias - Acesso</p>
                <form id="loginForm" class="form-group">
                    <div class="form-group">
                        <label>Usuário</label>
                        <input type="text" id="username" required>
                    </div>
                    <div class="form-group">
                        <label>Senha</label>
                        <input type="password" id="password" required>
                    </div>
                    <button type="submit" class="btn-primary" style="margin-top: 1rem;">Entrar</button>
                </form>
            </div>
        </div>
    `;

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const u = document.getElementById('username').value;
        const p = document.getElementById('password').value;
        
        const res = await fetchAPI('/login', {
            method: 'POST',
            body: JSON.stringify({ username: u, password: p })
        });

        if (res && res.success) {
            sessionStorage.setItem('currentUser', res.user);
            currentUser = res.user;
            window.location.hash = '#/';
        } else {
            alert('Credenciais inválidas ou sem conexão com o banco.');
        }
    });
}

function renderLayout(contentRenderer) {
    appEl.innerHTML = `
        <div class="layout">
            <aside class="sidebar">
                <div class="sidebar-brand" style="flex-direction: column; align-items: center; text-align: center; gap: 1rem;">
                    <img src="./logo.jpg" alt="Logo" style="height: 90px; width: 90px; object-fit: cover; border-radius: 50%; border: 2px solid var(--border-color); box-shadow: 0 4px 12px rgba(0,0,0,0.3);">
                    <div>
                        <span style="display:block; font-size:1.2rem"><i class="fa-solid fa-boxes-stacked"></i> Inventário</span>
                    </div>
                </div>
                <ul class="nav-links">
                    <li><a href="#/setores" class="nav-item ${location.hash.includes('#/setor') && !location.hash.includes('#/atualizacoes') ? 'active' : ''}"><i class="fa-solid fa-building"></i> Setores</a></li>
                    <li><a href="#/" class="nav-item ${location.hash === '#/' ? 'active' : ''}"><i class="fa-solid fa-chart-pie"></i> Inventário Total</a></li>
                    <li><a href="#/atualizacoes" class="nav-item ${location.hash.includes('#/atualizacoes') ? 'active' : ''}"><i class="fa-solid fa-clock-rotate-left"></i> Atualizações</a></li>
                </ul>
                <div style="margin-top: auto">
                    <button id="backupBtn" class="nav-item" style="width: 100%; text-align:left; background:transparent; border:none; color:var(--text-muted); cursor:pointer; margin-bottom: 0.5rem;">
                        <i class="fa-solid fa-cloud-arrow-down"></i> Fazer Backup (JSON)
                    </button>
                    <button id="csvBtn" class="nav-item" style="width: 100%; text-align:left; background:transparent; border:none; color:var(--text-muted); cursor:pointer; margin-bottom: 0.5rem;">
                        <i class="fa-solid fa-file-csv"></i> Exportar CSV (Excel)
                    </button>
                    <button id="logoutBtn" class="nav-item" style="width: 100%; text-align:left; background:transparent; border:none; color:var(--text-muted); cursor:pointer">
                        <i class="fa-solid fa-right-from-bracket"></i> Sair
                    </button>
                </div>
            </aside>
            <main class="main-content" id="main-content"></main>
        </div>
    `;

    document.getElementById('logoutBtn').addEventListener('click', () => {
        sessionStorage.removeItem('currentUser');
        currentUser = null;
        window.location.hash = '#/login';
    });

    document.getElementById('backupBtn').addEventListener('click', () => {
        window.open(`${API_URL.replace('/api', '')}/api/backup`, '_blank');
    });

    document.getElementById('csvBtn').addEventListener('click', () => {
        window.open(`${API_URL.replace('/api', '')}/api/export/csv`, '_blank');
    });

    contentRenderer(document.getElementById('main-content'));
}

async function renderDashboard(container) {
    container.innerHTML = '<p>Carregando totais do Banco de Dados...</p>';
    const stats = await fetchAPI('/stats');
    if(!stats) {
        container.innerHTML = '<p style="color:red">Falha ao conectar no servidor. O Docker está rodando?</p>';
        return;
    }

    container.innerHTML = `
        <div class="header">
            <h1 class="header-title">Inventário Total</h1>
        </div>
        <div class="stats-grid">
            <div class="glass-panel stat-card">
                <div class="stat-icon"><i class="fa-solid fa-desktop"></i></div>
                <div>
                    <div class="stat-value">${stats.pcs}</div>
                    <div class="stat-label">Computadores</div>
                </div>
            </div>
            <div class="glass-panel stat-card">
                <div class="stat-icon" style="color: #8b5cf6; background: rgba(139, 92, 246, 0.1)"><i class="fa-solid fa-tv"></i></div>
                <div>
                    <div class="stat-value">${stats.monitors}</div>
                    <div class="stat-label">Monitores/Telas</div>
                </div>
            </div>
            <div class="glass-panel stat-card">
                <div class="stat-icon" style="color: #10b981; background: rgba(16, 185, 129, 0.1)"><i class="fa-solid fa-print"></i></div>
                <div>
                    <div class="stat-value">${stats.printers}</div>
                    <div class="stat-label">Impressoras</div>
                </div>
            </div>
        </div>
    `;
}

async function renderSectors(container) {
    container.innerHTML = '<p>Carregando setores...</p>';
    const sectors = await fetchAPI('/sectors');
    if(!sectors) return;

    let cardsHtml = sectors.map(sec => `
        <div class="glass-panel sector-card" onclick="window.location.hash='#/setor/${sec.id}'">
            <div class="sector-header">
                <h3>${sec.name}</h3>
                <i class="fa-solid fa-arrow-right" style="color: var(--text-muted)"></i>
            </div>
            <p style="color: var(--text-muted); font-size: 0.875rem"><i class="fa-solid fa-chair"></i> ${sec.desk_count} Pontos de Inventário</p>
        </div>
    `).join('');

    container.innerHTML = `
        <div class="header">
            <h1 class="header-title">Setores</h1>
        </div>
        <div class="sectors-grid">
            ${cardsHtml}
        </div>
    `;
}

async function renderSectorMap(id) {
    currentSectorId = id;
    const container = document.getElementById('main-content');
    container.innerHTML = '<p>Carregando mapa do Banco de Dados...</p>';
    
    const data = await fetchAPI(`/sectors/${id}/map`);
    if (!data) return;

    const { sector, desks } = data;
    
    let gridHtml = '';
    for (let r = 0; r < sector.height; r++) {
        for (let c = 0; c < sector.width; c++) {
            const key = `${r}-${c}`;
            const hasDesk = !!desks[key];
            const deskType = hasDesk ? desks[key].type : null;
            const items = hasDesk ? desks[key].items : [];
            const itemCount = items.length;
            const isHighRisk = items.some(item => item.multi_user);
            const indicator = itemCount > 0 ? `<div class="machine-indicator">${itemCount}</div>` : '';
            
            let iconHtml = '';
            if (hasDesk) {
                if (deskType === 'door') iconHtml = '<i class="fa-solid fa-door-open" style="color:#8b4513; font-size:1.5rem;"></i>';
                else if (deskType === 'stabilizer') iconHtml = '<i class="fa-solid fa-car-battery" style="color:#d97706; font-size:1.5rem;"></i>';
                else if (deskType === 'printer') iconHtml = '<i class="fa-solid fa-print" style="color:#2563eb; font-size:1.5rem;"></i>';
                else iconHtml = '<i class="fa-solid fa-computer"></i>';
            }

            gridHtml += `<div class="grid-cell ${hasDesk ? 'has-desk' : ''} ${isHighRisk ? 'high-risk' : ''}" data-r="${r}" data-c="${c}" data-key="${key}" data-deskid="${hasDesk ? desks[key].id : ''}" data-type="${deskType || ''}">
                ${iconHtml}
                ${indicator}
            </div>`;
        }
    }

    container.innerHTML = `
        <div class="header">
            <div>
                <button class="icon-btn" onclick="window.location.hash='#/setores'" style="margin-right: 1rem;"><i class="fa-solid fa-arrow-left"></i></button>
                <h1 class="header-title" style="display:inline-block">Mapa: ${sector.name}</h1>
            </div>
            <div class="edit-toggle">
                <label>Modo Edição de Planta</label>
                <div class="toggle-switch ${isEditMode ? 'active' : ''}" id="editToggle"></div>
            </div>
        </div>
        <div id="editToolbar" style="display: ${isEditMode ? 'flex' : 'none'}; gap: 1rem; margin-bottom: 1rem; padding: 0.5rem; background: rgba(0,0,0,0.05); border-radius: 8px; flex-wrap: wrap;">
            <label style="cursor:pointer;"><input type="radio" name="elType" value="desk" ${currentElementType === 'desk' ? 'checked' : ''}> <i class="fa-solid fa-computer"></i> Mesa/PC</label>
            <label style="cursor:pointer;"><input type="radio" name="elType" value="printer" ${currentElementType === 'printer' ? 'checked' : ''}> <i class="fa-solid fa-print" style="color:#2563eb"></i> Impressora</label>
            <label style="cursor:pointer;"><input type="radio" name="elType" value="door" ${currentElementType === 'door' ? 'checked' : ''}> <i class="fa-solid fa-door-open" style="color:#8b4513"></i> Porta</label>
            <label style="cursor:pointer;"><input type="radio" name="elType" value="stabilizer" ${currentElementType === 'stabilizer' ? 'checked' : ''}> <i class="fa-solid fa-car-battery" style="color:#d97706"></i> Estabilizador</label>
        </div>
        <p style="color: var(--text-muted); margin-bottom: 1rem;">
            ${isEditMode ? 'Selecione o tipo de item e clique nos quadrados vazios para adicionar no mapa. Clique em um item existente para removê-lo.' : 'Clique em uma mesa para ver ou gerenciar os equipamentos nela.'}
        </p>
        <div class="map-container">
            <div class="room-grid" style="grid-template-columns: repeat(${sector.width}, 60px);">
                ${gridHtml}
            </div>
        </div>
    `;

    document.getElementById('editToggle').addEventListener('click', (e) => {
        isEditMode = !isEditMode;
        renderSectorMap(currentSectorId); // re-render
    });

    if (isEditMode) {
        document.querySelectorAll('input[name="elType"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                currentElementType = e.target.value;
            });
        });
    }

    // Attach click events to grid cells
    document.querySelectorAll('.grid-cell').forEach(cell => {
        if(isEditMode) cell.classList.add('edit-mode');
        
        cell.addEventListener('click', async () => {
            const r = parseInt(cell.getAttribute('data-r'));
            const c = parseInt(cell.getAttribute('data-c'));
            const deskId = cell.getAttribute('data-deskid');
            const cellType = cell.getAttribute('data-type');
            
            if (isEditMode) {
                // Toggle Element in DB
                await fetchAPI('/desks/toggle', {
                    method: 'POST',
                    body: JSON.stringify({ sectorId: sector.id, r, c, elementType: currentElementType })
                });
                renderSectorMap(sector.id);
            } else {
                if (cell.classList.contains('has-desk') && (cellType === 'desk' || cellType === 'printer')) {
                    openDeskModal(sector.id, deskId, desks[`${r}-${c}`], cellType);
                }
            }
        });
    });
}

// --- MODAL SYSTEM ---

const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalFooter = document.getElementById('modal-footer');
const modalClose = document.getElementById('modal-close');

modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
    if(e.target === modalBackdrop) closeModal();
});

function closeModal() {
    modalBackdrop.classList.add('hidden');
}

function openDeskModal(sectorId, deskId, deskData, cellType = 'desk') {
    const isPrinter = cellType === 'printer';
    modalTitle.innerText = isPrinter ? `Detalhes da Impressora` : `Equipamentos na Mesa`;
    let editingItemId = null;
    const defaultUser = deskData.items.find(i => i.user_name)?.user_name || '';

    const renderItems = () => {
        if(deskData.items.length === 0) return `<p style="color: var(--text-muted); text-align: center; padding: 2rem 0;">${isPrinter ? 'Nenhuma informação registrada.' : 'Mesa vazia. Nenhum equipamento cadastrado.'}</p>`;
        return deskData.items.map((item) => `
            <div class="machine-item">
                <div class="machine-item-info">
                    <span class="machine-type">${item.type}</span>
                    <span class="machine-desc">${item.description}</span>
                    ${item.user_name ? `<span style="font-size:0.8rem; color:var(--accent)"><i class="fa-solid fa-user"></i> Usuário: ${item.user_name}</span>` : ''}
                    ${item.multi_user ? `<span style="font-size:0.8rem; color:#ef4444; margin-top: 2px;"><i class="fa-solid fa-users"></i> Múltiplos Usuários (Risco)</span>` : ''}
                </div>
                <div style="display:flex;">
                    <button class="icon-btn" onclick="editItem('${item.id}', '${item.type}', '${item.description}', '${item.user_name || ''}', ${item.multi_user})" style="color: var(--primary); margin-right: 0.5rem;"><i class="fa-solid fa-pen"></i></button>
                    <button class="icon-btn" onclick="removeItem('${sectorId}', '${item.id}')" style="color: #ef4444"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `).join('');
    };

    modalBody.innerHTML = `
        <div class="machine-list" id="modal-item-list">
            ${renderItems()}
        </div>
        <div style="margin-top: 2rem; border-top: 1px solid var(--border-color); padding-top: 1rem;">
            <h4 id="formTitle" style="margin-bottom: 1rem;">${isPrinter ? 'Registrar Marca/Modelo' : 'Adicionar Equipamento'}</h4>
            <div style="display: flex; gap: 0.5rem; margin-bottom: 0.5rem;">
                <select id="newItemType" style="flex: 1" ${isPrinter ? 'disabled' : ''}>
                    <option value="Impressora" ${isPrinter ? 'selected' : ''}>Impressora</option>
                    ${!isPrinter ? `
                    <option value="PC">Computador (PC)</option>
                    <option value="Monitor">Monitor/Tela</option>
                    ` : ''}
                </select>
            </div>
            <input type="text" id="newItemDesc" placeholder="${isPrinter ? 'Marca (ex: HP LaserJet)' : 'Descrição (ex: Dell Optiplex 3020)'}" style="margin-bottom: 0.5rem;">
            <div id="userFieldsContainer" style="display: ${isPrinter ? 'none' : 'block'};">
                <input type="text" id="newItemUser" placeholder="Usuário na Máquina (Ex: João Silva)" style="margin-bottom: 0.5rem;" value="${defaultUser}">
                <label style="display:flex; align-items:center; gap:0.5rem; margin-bottom: 1rem; color: var(--text-muted); cursor:pointer;">
                    <input type="checkbox" id="multiUserCheckbox"> PC utilizado por diversos usuários
                </label>
            </div>
            <button class="btn-primary" id="btnAddItem" style="width: 100%">Adicionar</button>
        </div>
    `;

    modalFooter.innerHTML = `<button class="btn-secondary" id="btnDone">Concluir</button>`;
    
    document.getElementById('btnDone').addEventListener('click', closeModal);
    
    const typeSelect = document.getElementById('newItemType');
    if (typeSelect) {
        typeSelect.addEventListener('change', (e) => {
            const isPrinterType = e.target.value === 'Impressora';
            const userFields = document.getElementById('userFieldsContainer');
            if (userFields) userFields.style.display = isPrinterType ? 'none' : 'block';
            
            // Also update the description placeholder if you want, but simple hiding is enough.
        });
    }

    document.getElementById('btnAddItem').addEventListener('click', async () => {
        const type = document.getElementById('newItemType').value;
        const description = document.getElementById('newItemDesc').value;
        const userName = document.getElementById('newItemUser').value;
        const multiUser = document.getElementById('multiUserCheckbox').checked;
        
        if (!description) { alert('Digite uma descrição'); return; }
        
        if (editingItemId) {
            await fetchAPI(`/items/${editingItemId}`, {
                method: 'PUT',
                body: JSON.stringify({ type, description, userName, multiUser })
            });
        } else {
            await fetchAPI('/items', {
                method: 'POST',
                body: JSON.stringify({ deskId, type, description, userName, multiUser })
            });
        }
        
        // Refresh Map & Modal by re-triggering map fetch and modal state
        closeModal();
        renderSectorMap(sectorId);
    });

    modalBackdrop.classList.remove('hidden');

    window.editItem = function(id, type, desc, user, isMulti) {
        editingItemId = id;
        document.getElementById('formTitle').innerText = 'Editar Equipamento';
        const typeSelect = document.getElementById('newItemType');
        typeSelect.value = type;
        document.getElementById('newItemDesc').value = desc;
        document.getElementById('newItemUser').value = user;
        document.getElementById('multiUserCheckbox').checked = isMulti;
        document.getElementById('btnAddItem').innerText = 'Salvar Alterações';
        typeSelect.dispatchEvent(new Event('change'));
    };
}

window.removeItem = async function(sectorId, itemId) {
    await fetchAPI(`/items/${itemId}`, { method: 'DELETE' });
    closeModal();
    renderSectorMap(sectorId);
}

// --- UPDATES VIEWS ---
async function renderUpdates(container) {
    container.innerHTML = '<p>Carregando setores...</p>';
    const sectors = await fetchAPI('/sectors');
    if(!sectors) return;

    let cardsHtml = sectors.map(sec => `
        <div class="glass-panel sector-card" onclick="window.location.hash='#/atualizacoes/${sec.id}'">
            <div class="sector-header">
                <h3>${sec.name}</h3>
                <i class="fa-solid fa-clock-rotate-left" style="color: var(--text-muted)"></i>
            </div>
            <p style="color: var(--text-muted); font-size: 0.875rem">Ver histórico de mudanças</p>
        </div>
    `).join('');

    container.innerHTML = `
        <div class="header">
            <h1 class="header-title">Atualizações por Setor</h1>
        </div>
        <div class="sectors-grid">
            ${cardsHtml}
        </div>
    `;
}

async function renderSectorUpdates(id) {
    const container = document.getElementById('main-content');
    container.innerHTML = '<p>Carregando atualizações...</p>';
    
    const mapData = await fetchAPI(`/sectors/${id}/map`);
    const logs = await fetchAPI(`/sectors/${id}/logs`);
    
    if (!mapData || !logs) return;
    const sectorName = mapData.sector.name;

    let logsHtml = '';
    if (logs.length === 0) {
        logsHtml = '<div class="glass-panel" style="padding: 2rem; text-align: center;"><p style="color: var(--text-muted)">Nenhuma atualização registrada neste setor.</p></div>';
    } else {
        logsHtml = logs.map(log => {
            const date = new Date(log.created_at);
            const formattedDate = date.toLocaleDateString('pt-BR');
            const formattedTime = date.toLocaleTimeString('pt-BR');
            return `
            <div class="log-item glass-panel" style="margin-bottom: 1rem; display: flex; gap: 1rem; align-items: center;">
                <div class="log-time" style="min-width: 120px; border-right: 2px solid var(--border-color); padding-right: 1rem;">
                    <strong>${formattedDate}</strong><br>
                    <span style="font-size: 0.85em; color: var(--text-muted)">${formattedTime}</span>
                </div>
                <div class="log-content">
                    <p style="margin: 0;">${log.description}</p>
                </div>
            </div>
            `;
        }).join('');
    }

    container.innerHTML = `
        <div class="header">
            <div>
                <button class="icon-btn" onclick="window.location.hash='#/atualizacoes'" style="margin-right: 1rem;"><i class="fa-solid fa-arrow-left"></i></button>
                <h1 class="header-title" style="display:inline-block">Histórico: ${sectorName}</h1>
            </div>
        </div>
        <div class="timeline-container" style="max-width: 800px;">
            ${logsHtml}
        </div>
    `;
}

// Start App
router();

