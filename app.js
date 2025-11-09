document.addEventListener('DOMContentLoaded', () => {
    // --- THEME MANAGEMENT ---
    const THEME_KEY = 'lg_theme_v1';
    const themeToggleBtn = document.getElementById('theme-toggle');
    
    // Load saved theme preference or use system preference
    const loadTheme = () => {
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme) {
            document.body.classList.toggle('dark-theme', savedTheme === 'dark');
        } else {
            // Check system preference
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.body.classList.toggle('dark-theme', prefersDark);
        }
    };
    
    // Toggle theme and save preference
    const toggleTheme = () => {
        const isDark = document.body.classList.toggle('dark-theme');
        localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    };
    
    // Listen for system theme changes
    window.matchMedia('(prefers-color-scheme: dark)').addListener((e) => {
        if (!localStorage.getItem(THEME_KEY)) {
            document.body.classList.toggle('dark-theme', e.matches);
        }
    });
    
    // Initialize theme
    loadTheme();
    themeToggleBtn.addEventListener('click', toggleTheme);

    // --- STATE ---
    const invoice = {
        items: [],
        grandTotal: 0,
    };

    // --- DOM CACHING ---
    const dom = {
        tableBody: document.querySelector('#invoice-table tbody'),
        grandTotalEl: document.getElementById('grand-total'),
        addItemBtn: document.getElementById('add-item'),
        itemNameInput: document.getElementById('item-name'),
        itemQtyInput: document.getElementById('item-qty'),
        itemPriceInput: document.getElementById('item-price'),
        catalogList: document.getElementById('catalog-list'),
        questsContainer: document.getElementById('daily-quests'),
        oracleQueryInput: document.getElementById('oracle-query'),
        oracleAskBtn: document.getElementById('oracle-ask-btn'),
        oracleResponseEl: document.getElementById('oracle-response'),
        catalogNameInput: document.getElementById('catalog-name'),
        catalogPriceInput: document.getElementById('catalog-price'),
        catalogAddBtn: document.getElementById('catalog-add-btn'),
        catalogChips: document.getElementById('catalog-chips'),
        downloadInvoiceBtn: document.getElementById('download-invoice'),
        exportInvoiceBtn: document.getElementById('export-invoice'),
    };

    // --- PRODUCT CATALOG (localStorage) ---
    const CATALOG_KEY = 'lg_catalog_v1';
    const loadCatalog = () => {
        try {
            const raw = localStorage.getItem(CATALOG_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    };
    const saveCatalog = (catalog) => localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
    const catalog = loadCatalog();
    const populateCatalogDatalist = () => {
        if (!dom.catalogList) return;
        dom.catalogList.innerHTML = Object.keys(catalog).map(name => `
            <option value="${name}"></option>
        `).join('');
        // Render catalog chips (small pills) if container exists
        if (dom.catalogChips) {
            dom.catalogChips.innerHTML = Object.keys(catalog).map(name => {
                const price = (catalog[name] && catalog[name].price) ? catalog[name].price : 0;
                return `
                    <div class="catalog-chip" data-name="${name}" role="listitem" tabindex="0">
                        <span class="chip-content">
                            ${name} • ${price.toFixed(2)}
                        </span>
                        <button class="catalog-delete" 
                            data-name="${name}" 
                            aria-label="Delete ${name} with price ${price.toFixed(2)}"
                            style="margin-left:8px;background:none;border:none;color:var(--accent);cursor:pointer">×</button>
                    </div>
                `;
            }).join('');

            // Add keyboard navigation for catalog chips
            const chips = dom.catalogChips.querySelectorAll('.catalog-chip');
            chips.forEach((chip, index) => {
                chip.addEventListener('keydown', (e) => {
                    const name = chip.dataset.name;
                    switch (e.key) {
                        case 'Enter':
                        case ' ':
                            e.preventDefault();
                            editCatalogEntry(name);
                            break;
                        case 'Delete':
                        case 'Backspace':
                            e.preventDefault();
                            handleCatalogDelete(name);
                            break;
                        case 'ArrowRight':
                            e.preventDefault();
                            const nextChip = chips[index + 1];
                            if (nextChip) nextChip.focus();
                            break;
                        case 'ArrowLeft':
                            e.preventDefault();
                            const prevChip = chips[index - 1];
                            if (prevChip) prevChip.focus();
                            break;
                    }
                });
            });
        }
    };

    // Create and manage accessible dialog
    const createDialog = (title, content, buttons) => {
        const dialog = document.createElement('div');
        dialog.role = 'dialog';
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', 'dialog-title');
        dialog.className = 'modal-dialog';
        
        dialog.innerHTML = `
            <div class="dialog-content">
                <h2 id="dialog-title" class="dialog-title">${title}</h2>
                <div class="dialog-body">${content}</div>
                <div class="dialog-buttons"></div>
            </div>
        `;
        
        const buttonContainer = dialog.querySelector('.dialog-buttons');
        buttons.forEach(btn => {
            const button = document.createElement('button');
            button.className = `btn ${btn.primary ? 'btn-primary' : 'btn-ghost'}`;
            button.textContent = btn.label;
            button.onclick = () => {
                btn.action();
                document.body.removeChild(dialog);
            };
            buttonContainer.appendChild(button);
        });
        
        // Close on Escape
        dialog.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.body.removeChild(dialog);
            }
        });
        
        document.body.appendChild(dialog);
        
        // Focus trap
        const focusableElements = dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        const firstFocusable = focusableElements[0];
        const lastFocusable = focusableElements[focusableElements.length - 1];
        
        firstFocusable.focus();
        
        dialog.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                if (e.shiftKey) {
                    if (document.activeElement === firstFocusable) {
                        e.preventDefault();
                        lastFocusable.focus();
                    }
                } else {
                    if (document.activeElement === lastFocusable) {
                        e.preventDefault();
                        firstFocusable.focus();
                    }
                }
            }
        });
        
        return dialog;
    };

    // Delete an entry from the local catalog (with confirmation)
    const handleCatalogDelete = (name) => {
        if (!name || !catalog[name]) return;
        
        createDialog(
            'Confirm Delete',
            `Are you sure you want to delete "${name}" from the catalog? This cannot be undone.`,
            [
                {
                    label: 'Delete',
                    primary: true,
                    action: () => {
                        delete catalog[name];
                        saveCatalog(catalog);
                        populateCatalogDatalist();
                    }
                },
                {
                    label: 'Cancel',
                    action: () => {}
                }
            ]
        );
    };

    // Edit an entry: click a chip to rename/change price
    const editCatalogEntry = (oldName) => {
        if (!oldName || !catalog[oldName]) return;
        const current = catalog[oldName];
        
        const dialog = createDialog(
            'Edit Catalog Item',
            `
                <form id="edit-catalog-form">
                    <div class="form-group">
                        <label for="edit-name">Product Name:</label>
                        <input type="text" id="edit-name" value="${oldName}" 
                            aria-label="Product name" required>
                    </div>
                    <div class="form-group">
                        <label for="edit-price">Price:</label>
                        <input type="number" id="edit-price" 
                            value="${current.price}" min="0" step="0.01"
                            aria-label="Product price" required>
                    </div>
                </form>
            `,
            [
                {
                    label: 'Save',
                    primary: true,
                    action: () => {
                        const newName = document.getElementById('edit-name').value.trim();
                        const newPrice = parseFloat(document.getElementById('edit-price').value);
                        
                        if (!newName) return;
                        if (isNaN(newPrice) || newPrice <= 0) {
                            alert('Invalid price. Please enter a positive number.');
                            return;
                        }
                        
                        if (newName !== oldName && catalog[newName]) {
                            if (!confirm(`${newName} already exists in the catalog. Overwrite it?`)) return;
                        }
                        
                        delete catalog[oldName];
                        catalog[newName] = { price: newPrice };
                        saveCatalog(catalog);
                        populateCatalogDatalist();
                    }
                },
                {
                    label: 'Cancel',
                    action: () => {}
                }
            ]
        );
    };

    // Add a catalog entry from the admin mini panel
    const addCatalogEntryFromAdmin = () => {
        if (!dom.catalogNameInput || !dom.catalogPriceInput) return;
        const name = (dom.catalogNameInput.value || '').trim();
        const price = parseFloat(dom.catalogPriceInput.value) || 0;
        if (!name || price <= 0) return;
        catalog[name] = { price };
        saveCatalog(catalog);
        populateCatalogDatalist();
        dom.catalogNameInput.value = '';
        dom.catalogPriceInput.value = '';
        dom.catalogNameInput.focus();
    };

    // --- GAME STATE ---
    const gameState = {
        salesTarget: 500, // Target for today
        quests: [
            {
                id: 'speedDemon',
                title: 'Speed Demon',
                goal: 5, // 5 invoices
                current: 0,
                description: 'Generate 5 invoices',
            },
            {
                id: 'profitHunter',
                title: 'Profit Hunter',
                goal: 250, // Achieve 250 in sales
                current: 0,
                description: 'Achieve 250 in total sales',
            }
        ]
    };

    // --- RENDER FUNCTIONS ---
    const renderTable = () => {
        dom.tableBody.innerHTML = invoice.items.map((item, index) => `
            <tr data-index="${index}" role="row">
                <td data-field="name" role="gridcell" tabindex="-1">${item.name}</td>
                <td data-field="qty" role="gridcell" tabindex="-1">${item.qty}</td>
                <td data-field="price" role="gridcell" tabindex="-1">${item.price.toFixed(2)}</td>
                <td role="gridcell" tabindex="-1">${item.subtotal.toFixed(2)}</td>
                <td role="gridcell">
                    <button class="delete-btn" aria-label="Delete ${item.name}">×</button>
                </td>
            </tr>
        `).join('');
        updateGrandTotal();
        
        // Ensure keyboard focus is preserved after rerender
        if (selectedRowIndex >= 0) {
            const rows = dom.tableBody.querySelectorAll('tr');
            const currentRow = rows[selectedRowIndex];
            if (currentRow) {
                const firstCell = currentRow.querySelector('td[tabindex="-1"]');
                if (firstCell) firstCell.tabindex = "0";
            }
        }
    };

    const updateGrandTotal = () => {
        invoice.grandTotal = invoice.items.reduce((total, item) => total + item.subtotal, 0);
        const newTotal = invoice.grandTotal.toFixed(2);
        dom.grandTotalEl.textContent = newTotal;
        // Announce total change to screen readers
        const announcement = `Total updated to ${newTotal}`;
        dom.grandTotalEl.setAttribute('aria-label', announcement);
        updateGameState();
    };

    const renderQuests = () => {
        if (!dom.questsContainer) return; // Quests UI removed; skip rendering when absent
        dom.questsContainer.innerHTML = gameState.quests.map(quest => {
            const progress = (quest.current / quest.goal) * 100;
            return `
                <div class="quest-card">
                    <h3>${quest.title}</h3>
                    <p>${quest.description}</p>
                    <div class="progress-bar">
                        <div class="progress-bar-inner" style="width: ${progress}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    };

    // --- CORE LOGIC ---
    const clearForm = () => {
        dom.itemNameInput.value = '';
        dom.itemQtyInput.value = '1';
        dom.itemPriceInput.value = '';
        dom.itemNameInput.focus();
    };

    const addItem = () => {
        const name = dom.itemNameInput.value.trim();
        const qty = parseFloat(dom.itemQtyInput.value) || 1;
        const price = parseFloat(dom.itemPriceInput.value) || 0;

        if (!name || price <= 0) return;

        const newItem = { name, qty, price, subtotal: qty * price };
        invoice.items.push(newItem);
        renderTable();
        // Save to local catalog for quick suggestions
        try {
            catalog[name] = { price };
            saveCatalog(catalog);
            populateCatalogDatalist();
        } catch (e) {}
        clearForm();
    };

    const deleteItem = (index) => {
        invoice.items.splice(index, 1);
        renderTable();
    };

    const makeEditable = (td) => {
        const originalText = td.textContent;
        const input = document.createElement('input');
        input.type = td.dataset.field === 'name' ? 'text' : 'number';
        input.value = originalText;
        input.style.width = '100%';
        input.style.background = 'rgba(0, 240, 255, 0.1)';
        input.style.border = '1px solid var(--primary)';
        input.style.padding = '5px';
        input.style.borderRadius = '4px';
        
        td.innerHTML = '';
        td.appendChild(input);
        input.focus();

        const save = () => {
            const index = td.parentElement.dataset.index;
            const field = td.dataset.field;
            const item = invoice.items[index];
            
            let newValue = input.value;
            item[field] = (input.type === 'number') ? parseFloat(newValue) || 0 : newValue;
            item.subtotal = item.qty * item.price;
            
            renderTable();
        };

        input.addEventListener('blur', save);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') renderTable();
        });
    };

    const updateGameState = () => {
        // Update quests
        gameState.quests.find(q => q.id === 'speedDemon').current = invoice.items.length;
        gameState.quests.find(q => q.id === 'profitHunter').current = invoice.grandTotal;
        if (dom.questsContainer) renderQuests();

        // Update performance mood
        if (invoice.grandTotal > gameState.salesTarget) {
            document.body.classList.add('mood-profit');
            document.body.classList.remove('mood-loss');
        } else if (invoice.grandTotal > 0) {
            document.body.classList.add('mood-loss');
            document.body.classList.remove('mood-profit');
        } else {
            document.body.classList.remove('mood-profit', 'mood-loss');
        }
    };

    // --- ORACLE ENGINE ---
    const askOracle = (query) => {
        query = query.toLowerCase().trim();
        let response = "I'm sorry, I don't have data on that yet. Try asking about 'laziest product' or 'what to order'.";

        if (query.includes('laziest product')) {
            const slowestItem = invoice.items.length > 0 
                ? invoice.items.reduce((min, p) => p.qty < min.qty ? p : min) 
                : { name: 'N/A', qty: 0 };
            response = `Your laziest product is currently '${slowestItem.name}'. Suggestion: Bundle with a high-seller for a 10% discount.`;
        }

        if (query.includes('what to order') || query.includes('order this week')) {
            response = "Based on a predicted heatwave, I recommend stocking +40% cold drinks and +20% ice cream. Confidence: 87%";
        }
        
        // Typing effect for the response
        let i = 0;
        dom.oracleResponseEl.innerHTML = '';
        const typeWriter = () => {
            if (i < response.length) {
                dom.oracleResponseEl.innerHTML += response.charAt(i);
                i++;
                setTimeout(typeWriter, 20); // Adjust typing speed here
            }
        };
        typeWriter();
    };

    // --- EVENT LISTENERS ---
    dom.addItemBtn.addEventListener('click', addItem);
    document.querySelectorAll('.invoice-form input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') addItem();
        });
    });

    dom.tableBody.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) {
            deleteItem(e.target.closest('tr').dataset.index);
        } else if (e.target.classList.contains('catalog-delete')) {
            handleCatalogDelete(e.target.dataset.name);
        } else if (e.target.tagName === 'TD' && e.target.dataset.field) {
            makeEditable(e.target);
        }
    });

    // Catalog admin events
    if (dom.catalogAddBtn) dom.catalogAddBtn.addEventListener('click', addCatalogEntryFromAdmin);
    if (dom.catalogNameInput) dom.catalogNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addCatalogEntryFromAdmin(); });
    if (dom.catalogChips) {
        dom.catalogChips.addEventListener('click', (e) => {
            // Delete button
            if (e.target.classList.contains('catalog-delete')) {
                handleCatalogDelete(e.target.dataset.name);
                return;
            }
            // Click on chip to edit
            const chip = e.target.closest('.catalog-chip');
            if (chip) {
                const name = chip.dataset.name;
                editCatalogEntry(name);
            }
        });
    }

    dom.oracleAskBtn.addEventListener('click', () => askOracle(dom.oracleQueryInput.value));
    dom.oracleQueryInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') askOracle(dom.oracleQueryInput.value);
    });

    // --- THEME LOGIC (time-of-day helper without clobbering user theme) ---
    const applyTheme = () => {
        // If the user set a preference, don't override it
        if (localStorage.getItem(THEME_KEY)) return;

        const hour = new Date().getHours();
        let themeClass = 'theme-night'; // Default
        if (hour >= 6 && hour < 11) themeClass = 'theme-morning';
        if (hour >= 11 && hour < 17) themeClass = 'theme-day';
        if (hour >= 17 && hour < 22) themeClass = 'theme-evening';

        // Remove any prior time-of-day theme classes, then add the new one.
        document.body.classList.remove('theme-morning', 'theme-day', 'theme-evening', 'theme-night');
        document.body.classList.add(themeClass);
    };

    // --- INVISIBLE UI MODE ---
    let invisibleUiTimeout;
    const enableInvisibleUi = () => {
        document.body.classList.add('invisible-ui');
    };
    const disableInvisibleUi = () => {
        document.body.classList.remove('invisible-ui');
        clearTimeout(invisibleUiTimeout);
        invisibleUiTimeout = setTimeout(enableInvisibleUi, 7000); // 7s idle
    };
    // Start invisible UI after 7s idle
    invisibleUiTimeout = setTimeout(enableInvisibleUi, 7000);
    ['mousemove','keydown','mousedown','touchstart'].forEach(evt => {
        document.addEventListener(evt, disableInvisibleUi);
    });

    // --- KEYBOARD NAVIGATION & SHORTCUTS ---
    let selectedRowIndex = -1;
    let selectedCellIndex = -1;

    const updateRowSelection = () => {
        const rows = Array.from(dom.tableBody.querySelectorAll('tr'));
        rows.forEach((r, i) => {
            r.classList.toggle('selected', i === selectedRowIndex);
            const cells = r.querySelectorAll('td[tabindex]');
            cells.forEach((cell, j) => {
                cell.tabIndex = (i === selectedRowIndex && j === selectedCellIndex) ? 0 : -1;
            });
        });

        // Focus currently selected cell
        if (selectedRowIndex >= 0 && selectedCellIndex >= 0) {
            const currentRow = rows[selectedRowIndex];
            if (currentRow) {
                const cells = currentRow.querySelectorAll('td[tabindex]');
                const currentCell = cells[selectedCellIndex];
                if (currentCell) currentCell.focus();
            }
        }
    };

    const selectCell = (rowIdx, cellIdx) => {
        const rows = dom.tableBody.querySelectorAll('tr');
        if (rows.length === 0) return;
        
        // Boundary checks
        rowIdx = Math.max(0, Math.min(rowIdx, rows.length - 1));
        const cells = rows[rowIdx].querySelectorAll('td[tabindex]');
        cellIdx = Math.max(0, Math.min(cellIdx, cells.length - 1));
        
        selectedRowIndex = rowIdx;
        selectedCellIndex = cellIdx;
        updateRowSelection();
    };

    // Table keyboard navigation
    dom.tableBody.addEventListener('keydown', (e) => {
        if (e.target.closest('tr')) {
            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault();
                    selectCell(selectedRowIndex + 1, selectedCellIndex);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    selectCell(selectedRowIndex - 1, selectedCellIndex);
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    selectCell(selectedRowIndex, selectedCellIndex - 1);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    selectCell(selectedRowIndex, selectedCellIndex + 1);
                    break;
                case 'Home':
                    e.preventDefault();
                    selectCell(selectedRowIndex, 0);
                    break;
                case 'End':
                    e.preventDefault();
                    const cells = e.target.closest('tr').querySelectorAll('td[tabindex]');
                    selectCell(selectedRowIndex, cells.length - 1);
                    break;
                case 'PageUp':
                    e.preventDefault();
                    selectCell(0, selectedCellIndex);
                    break;
                case 'PageDown':
                    e.preventDefault();
                    const rows = dom.tableBody.querySelectorAll('tr');
                    selectCell(rows.length - 1, selectedCellIndex);
                    break;
                case 'Enter':
                case 'F2':
                    e.preventDefault();
                    const cell = e.target.closest('td[data-field]');
                    if (cell) makeEditable(cell);
                    break;
                case 'Delete':
                case 'Backspace':
                    if (selectedRowIndex >= 0) {
                        e.preventDefault();
                        deleteItem(selectedRowIndex);
                        selectedRowIndex = Math.min(selectedRowIndex, invoice.items.length - 1);
                        updateRowSelection();
                    }
                    break;
            }
        }
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl+K or / -> focus item search
        if ((e.ctrlKey && e.key.toLowerCase() === 'k') || e.key === '/') {
            const activeElement = document.activeElement;
            // Don't trigger if we're in an input field
            if (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA') {
                return;
            }
            e.preventDefault();
            dom.itemNameInput.focus();
        }

        // Escape key handling
        if (e.key === 'Escape') {
            const activeElement = document.activeElement;
            // If in an editable cell, cancel edit
            if (activeElement.closest('td[data-field]')) {
                renderTable();
                updateRowSelection();
            }
        }
    });
    // --- INITIALIZATION ---
    clearForm();
    applyTheme();
    renderQuests();
    populateCatalogDatalist();

        // --- INVOICE EXPORT / PRINT ---
        const generateInvoiceHtml = (invoiceData) => {
                const now = new Date();
                const invoiceId = `LG-${now.getFullYear()}${(now.getMonth()+1).toString().padStart(2,'0')}${now.getDate().toString().padStart(2,'0')}-${now.getTime()}`;
                const rows = invoiceData.items.map((it, i) => `
                        <tr>
                                <td>${i+1}</td>
                                <td>${escapeHtml(it.name)}</td>
                                <td style="text-align:right">${it.qty}</td>
                                <td style="text-align:right">${it.price.toFixed(2)}</td>
                                <td style="text-align:right">${it.subtotal.toFixed(2)}</td>
                        </tr>
                `).join('');

                const html = `<!doctype html>
                <html>
                <head>
                    <meta charset="utf-8" />
                    <title>Invoice ${invoiceId}</title>
                    <style>
                        body{font-family: Arial, Helvetica, sans-serif; padding:20px; color:#0a0e27}
                        h1{color:#00a4ff}
                        table{width:100%; border-collapse:collapse}
                        th,td{padding:8px;border-bottom:1px solid #ddd}
                        tfoot td{font-weight:700}
                    </style>
                </head>
                <body>
                    <h1>LiGestion Invoice</h1>
                    <p><strong>Invoice ID:</strong> ${invoiceId}</p>
                    <p><strong>Date:</strong> ${now.toLocaleString()}</p>
                    <table>
                        <thead>
                            <tr><th>#</th><th>Product</th><th style="text-align:right">Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Total</th></tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                        <tfoot>
                            <tr><td colspan="4" style="text-align:right">Grand Total</td><td style="text-align:right">${invoiceData.grandTotal.toFixed(2)}</td></tr>
                        </tfoot>
                    </table>
                </body>
                </html>`;

                return { html, invoiceId };
        };

        const escapeHtml = (str) => {
                return (str + '').replace(/[&<>\\"]/g, function(c){
                        return {'&':'&amp;','<':'&lt;','>':'&gt;', '"':'&quot;'}[c];
                });
        };

        const printInvoice = () => {
                if (!invoice.items.length) { alert('No items to invoice.'); return; }
                const packaged = generateInvoiceHtml(invoice);
                const w = window.open('', '_blank');
                if (!w) { alert('Popup blocked. Please allow popups to print the invoice.'); return; }
                w.document.open();
                w.document.write(packaged.html);
                w.document.close();
                // Wait a tick and trigger print
                setTimeout(() => { w.focus(); w.print(); }, 300);
        };

        const downloadInvoiceHtml = () => {
                if (!invoice.items.length) { alert('No items to export.'); return; }
                const packaged = generateInvoiceHtml(invoice);
                const blob = new Blob([packaged.html], { type: 'text/html' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${packaged.invoiceId}.html`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
        };

        if (dom.downloadInvoiceBtn) dom.downloadInvoiceBtn.addEventListener('click', printInvoice);
        if (dom.exportInvoiceBtn) dom.exportInvoiceBtn.addEventListener('click', downloadInvoiceHtml);
});
