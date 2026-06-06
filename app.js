// ===== NairaTrack — Expense Tracker App =====

(function () {
    'use strict';

    // ===== Constants =====
    const STORAGE_KEY = 'nairatrack_expenses';
    const CATEGORY_EMOJIS = {
        food: '🍔',
        transport: '🚗',
        shopping: '🛍️',
        bills: '📄',
        entertainment: '🎬',
        health: '💊',
        education: '📚',
        other: '📦',
    };
    const CATEGORY_LABELS = {
        food: 'Food & Drinks',
        transport: 'Transport',
        shopping: 'Shopping',
        bills: 'Bills & Utilities',
        entertainment: 'Entertainment',
        health: 'Health',
        education: 'Education',
        other: 'Other',
    };

    // ===== DOM References =====
    const dom = {
        form: document.getElementById('expense-form'),
        nameInput: document.getElementById('expense-name'),
        amountInput: document.getElementById('expense-amount'),
        categoryInput: document.getElementById('expense-category'),
        dateInput: document.getElementById('expense-date'),
        expenseList: document.getElementById('expense-list'),
        emptyState: document.getElementById('empty-state'),
        totalAmount: document.getElementById('total-amount'),
        totalCount: document.getElementById('total-count'),
        avgAmount: document.getElementById('avg-amount'),
        headerDate: document.getElementById('header-date'),
        searchInput: document.getElementById('search-input'),
        filterChips: document.getElementById('filter-chips'),
        clearAllBtn: document.getElementById('btn-clear-all'),
        modalOverlay: document.getElementById('modal-overlay'),
        modalMessage: document.getElementById('modal-message'),
        modalConfirm: document.getElementById('btn-modal-confirm'),
        modalCancel: document.getElementById('btn-modal-cancel'),
        toastContainer: document.getElementById('toast-container'),
    };

    // ===== State =====
    let expenses = [];
    let activeFilter = 'all';
    let searchQuery = '';
    let pendingDeleteId = null;
    let pendingDeleteAll = false;

    // ===== Utility Functions =====

    /** Format a number as Nigerian Naira */
    function formatNaira(amount) {
        return '₦' + Number(amount).toLocaleString('en-NG', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }

    /** Generate a unique ID */
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    /** Format a date string to a readable format */
    function formatDate(dateStr) {
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('en-NG', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    }

    /** Get today's date formatted */
    function getTodayFormatted() {
        return new Date().toLocaleDateString('en-NG', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    }

    /** Get today's date as YYYY-MM-DD for input default */
    function getTodayISO() {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    // ===== LocalStorage =====

    function saveExpenses() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
        } catch (e) {
            console.error('Failed to save expenses:', e);
            showToast('Failed to save data. Storage might be full.', 'error');
        }
    }

    function loadExpenses() {
        try {
            const data = localStorage.getItem(STORAGE_KEY);
            if (data) {
                expenses = JSON.parse(data);
                // Ensure all entries have required fields
                expenses = expenses.filter(e => e.id && e.name && e.amount != null);
            }
        } catch (e) {
            console.error('Failed to load expenses:', e);
            expenses = [];
        }
    }

    // ===== Toast Notifications =====

    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const icons = {
            success: '✓',
            error: '✕',
            info: 'ℹ',
        };

        toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span> ${message}`;
        dom.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('removing');
            toast.addEventListener('animationend', () => toast.remove());
        }, 2800);
    }

    // ===== Modal =====

    function showModal(message, onConfirm) {
        dom.modalMessage.textContent = message;
        dom.modalOverlay.classList.add('active');

        // Clean up previous listeners
        const newConfirm = dom.modalConfirm.cloneNode(true);
        dom.modalConfirm.parentNode.replaceChild(newConfirm, dom.modalConfirm);
        dom.modalConfirm = newConfirm;

        const newCancel = dom.modalCancel.cloneNode(true);
        dom.modalCancel.parentNode.replaceChild(newCancel, dom.modalCancel);
        dom.modalCancel = newCancel;

        dom.modalConfirm.addEventListener('click', () => {
            hideModal();
            onConfirm();
        });

        dom.modalCancel.addEventListener('click', hideModal);
        dom.modalOverlay.addEventListener('click', (e) => {
            if (e.target === dom.modalOverlay) hideModal();
        });
    }

    function hideModal() {
        dom.modalOverlay.classList.remove('active');
    }

    // ===== Summary Updates =====

    function updateSummary() {
        const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
        const count = expenses.length;
        const avg = count > 0 ? total / count : 0;

        // Animate the values
        animateValue(dom.totalAmount, formatNaira(total));
        dom.totalCount.textContent = count;
        animateValue(dom.avgAmount, formatNaira(avg));
    }

    function animateValue(el, newValue) {
        if (el.textContent !== newValue) {
            el.style.transform = 'scale(1.08)';
            el.style.transition = 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)';
            el.textContent = newValue;
            setTimeout(() => {
                el.style.transform = 'scale(1)';
            }, 200);
        }
    }

    // ===== Filtering =====

    function getFilteredExpenses() {
        let filtered = [...expenses];

        // Category filter
        if (activeFilter !== 'all') {
            filtered = filtered.filter(e => e.category === activeFilter);
        }

        // Search filter
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            filtered = filtered.filter(e =>
                e.name.toLowerCase().includes(q) ||
                CATEGORY_LABELS[e.category]?.toLowerCase().includes(q) ||
                String(e.amount).includes(q)
            );
        }

        // Sort by date (newest first), then by creation time
        filtered.sort((a, b) => {
            const dateCompare = new Date(b.date) - new Date(a.date);
            if (dateCompare !== 0) return dateCompare;
            return (b.createdAt || 0) - (a.createdAt || 0);
        });

        return filtered;
    }

    // ===== Render Expenses =====

    function renderExpenses() {
        const filtered = getFilteredExpenses();

        dom.expenseList.innerHTML = '';

        if (filtered.length === 0) {
            dom.emptyState.classList.add('visible');
            dom.expenseList.style.display = 'none';

            if (expenses.length > 0 && (activeFilter !== 'all' || searchQuery.trim())) {
                dom.emptyState.querySelector('h3').textContent = 'No matching expenses';
                dom.emptyState.querySelector('p').textContent = 'Try adjusting your search or filter.';
                dom.emptyState.querySelector('.empty-icon').textContent = '🔍';
            } else {
                dom.emptyState.querySelector('h3').textContent = 'No expenses yet';
                dom.emptyState.querySelector('p').textContent = 'Start tracking your spending by adding your first expense above.';
                dom.emptyState.querySelector('.empty-icon').textContent = '📊';
            }
        } else {
            dom.emptyState.classList.remove('visible');
            dom.expenseList.style.display = 'flex';

            filtered.forEach((expense, index) => {
                const item = createExpenseElement(expense, index);
                dom.expenseList.appendChild(item);
            });
        }

        // Show/hide clear all button
        dom.clearAllBtn.style.display = expenses.length > 0 ? 'flex' : 'none';
    }

    function createExpenseElement(expense, index) {
        const item = document.createElement('div');
        item.className = 'expense-item';
        item.style.animationDelay = `${index * 0.05}s`;
        item.dataset.id = expense.id;

        const emoji = CATEGORY_EMOJIS[expense.category] || '📦';
        const categoryLabel = CATEGORY_LABELS[expense.category] || 'Other';

        item.innerHTML = `
            <div class="expense-category-badge ${expense.category}">
                ${emoji}
            </div>
            <div class="expense-details">
                <div class="expense-name" title="${escapeHTML(expense.name)}">${escapeHTML(expense.name)}</div>
                <div class="expense-meta">
                    <span>${categoryLabel}</span>
                    <span class="expense-meta-dot"></span>
                    <span>${formatDate(expense.date)}</span>
                </div>
            </div>
            <div class="expense-amount">${formatNaira(expense.amount)}</div>
            <button class="expense-delete" title="Delete expense" data-id="${expense.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
            </button>
        `;

        return item;
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ===== Add Expense =====

    function addExpense(name, amount, category, date) {
        const expense = {
            id: generateId(),
            name: name.trim(),
            amount: parseFloat(amount),
            category,
            date,
            createdAt: Date.now(),
        };

        expenses.push(expense);
        saveExpenses();
        updateSummary();
        renderExpenses();
        showToast(`Added "${expense.name}" — ${formatNaira(expense.amount)}`, 'success');
    }

    // ===== Delete Expense =====

    function deleteExpense(id) {
        const expense = expenses.find(e => e.id === id);
        if (!expense) return;

        expenses = expenses.filter(e => e.id !== id);
        saveExpenses();
        updateSummary();
        renderExpenses();
        showToast(`Deleted "${expense.name}"`, 'error');
    }

    function clearAllExpenses() {
        expenses = [];
        saveExpenses();
        updateSummary();
        renderExpenses();
        showToast('All expenses cleared', 'info');
    }

    // ===== Event Listeners =====

    function initEventListeners() {
        // Form submit
        dom.form.addEventListener('submit', (e) => {
            e.preventDefault();

            const name = dom.nameInput.value;
            const amount = dom.amountInput.value;
            const category = dom.categoryInput.value;
            const date = dom.dateInput.value;

            if (!name.trim() || !amount || !category || !date) {
                showToast('Please fill in all fields', 'error');
                return;
            }

            if (parseFloat(amount) <= 0) {
                showToast('Amount must be greater than zero', 'error');
                return;
            }

            addExpense(name, amount, category, date);

            // Reset form
            dom.form.reset();
            dom.dateInput.value = getTodayISO();
            dom.nameInput.focus();
        });

        // Delete single expense (event delegation)
        dom.expenseList.addEventListener('click', (e) => {
            const deleteBtn = e.target.closest('.expense-delete');
            if (!deleteBtn) return;

            const id = deleteBtn.dataset.id;
            const expense = expenses.find(ex => ex.id === id);
            if (!expense) return;

            showModal(
                `Delete "${expense.name}" (${formatNaira(expense.amount)})?`,
                () => deleteExpense(id)
            );
        });

        // Clear all
        dom.clearAllBtn.addEventListener('click', () => {
            if (expenses.length === 0) return;
            showModal(
                `Delete all ${expenses.length} expense${expenses.length > 1 ? 's' : ''}? This action cannot be undone.`,
                clearAllExpenses
            );
        });

        // Search
        dom.searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            renderExpenses();
        });

        // Filter chips
        dom.filterChips.addEventListener('click', (e) => {
            const chip = e.target.closest('.chip');
            if (!chip) return;

            // Update active state
            dom.filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');

            activeFilter = chip.dataset.filter;
            renderExpenses();
        });

        // Close modal on Escape
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                hideModal();
            }
        });
    }

    // ===== Initialize =====

    function init() {
        // Set today's date in header and form
        dom.headerDate.textContent = getTodayFormatted();
        dom.dateInput.value = getTodayISO();

        // Load data from localStorage
        loadExpenses();

        // Initial render
        updateSummary();
        renderExpenses();

        // Set up event listeners
        initEventListeners();
    }

    // Start the app
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
