/**
 * Smart Doubt & Query Management System - Core Logic (Backend Integrated)
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- State Management ---
    const API_URL = 'http://localhost:3000/api';
    let doubts = [];
    let currentFilter = 'All';
    let searchQuery = '';
    let currentUser = JSON.parse(localStorage.getItem('user'));

    // --- Auth Check ---
    if (!currentUser && !window.location.pathname.endsWith('login.html')) {
        window.location.href = 'login.html';
        return;
    }

    // --- DOM Elements ---
    const doubtsContainer = document.getElementById('doubtsContainer');
    const subjectFiltersContainer = document.getElementById('subjectFilters');
    const doubtCountText = document.getElementById('doubtCount');
    const currentSubjectTitle = document.getElementById('currentSubjectTitle');
    const searchInput = document.getElementById('searchInput');
    const themeToggle = document.getElementById('themeToggle');
    const logoutBtn = document.getElementById('logoutBtn');
    const userNameEl = document.getElementById('userName');
    const userRoleEl = document.getElementById('userRole');
    const userProfileEl = document.getElementById('userProfile');

    // Modals
    const postDoubtModal = document.getElementById('postDoubtModal');
    const answerModal = document.getElementById('answerModal');
    const openModalBtn = document.getElementById('openModalBtn');
    const closeModalBtns = document.querySelectorAll('.close-modal');

    // Forms
    const postDoubtForm = document.getElementById('postDoubtForm');
    const answerForm = document.getElementById('answerForm');

    // --- Core Functions ---

    // --- Auth & Profile ---
    function initUser() {
        if (currentUser) {
            userNameEl.textContent = currentUser.name;
            userRoleEl.textContent = currentUser.role;
            userProfileEl.style.display = 'flex';
            document.body.className = `user-${currentUser.role}`;

            // Re-apply theme class
            if (localStorage.getItem('theme') === 'light') {
                document.body.classList.add('light-theme');
                themeToggle.innerHTML = '<i class="fas fa-sun"></i>';
            } else {
                themeToggle.innerHTML = '<i class="fas fa-moon"></i>';
            }
        }
    }

    async function fetchDoubts() {
        try {
            const response = await fetch(`${API_URL}/doubts`);
            doubts = await response.json();
            renderDoubts();
            renderSubjectFilters();
        } catch (error) {
            console.error('Error fetching doubts:', error);
        }
    }

    function renderDoubts() {
        // Filter doubts based on subject and search query
        const filteredDoubts = doubts.filter(doubt => {
            const matchesSubject = currentFilter === 'All' || doubt.subject === currentFilter;
            const matchesSearch = doubt.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
                doubt.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
                doubt.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
            return matchesSubject && matchesSearch;
        });

        // Update stats
        doubtCountText.textContent = `${filteredDoubts.length} doubt${filteredDoubts.length !== 1 ? 's' : ''} found`;
        currentSubjectTitle.textContent = currentFilter === 'All' ? 'All Doubts' : currentFilter;

        // Clear container
        doubtsContainer.innerHTML = '';

        if (filteredDoubts.length === 0) {
            doubtsContainer.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <p>No doubts match your criteria.</p>
                </div>
            `;
            return;
        }

        // Backend returns sorted data, but we can double check
        const sortedDoubts = [...filteredDoubts].sort((a, b) => b.id - a.id);

        sortedDoubts.forEach(doubt => {
            const card = document.createElement('div');
            card.className = 'doubt-card';
            card.innerHTML = `
                <div class="card-header">
                    <span class="subject-tag">${doubt.subject}</span>
                    <span class="status-badge ${doubt.resolved ? 'status-resolved' : 'status-unresolved'}">
                        ${doubt.resolved ? '<i class="fas fa-check-circle"></i> Resolved' : '<i class="fas fa-clock"></i> Unresolved'}
                    </span>
                    ${currentUser.role === 'admin' ? `
                        <button class="btn btn-secondary btn-sm delete-btn" data-id="${doubt.id}" style="padding: 0.25rem 0.5rem; color: #ef4444;">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
                <div class="doubt-question">${doubt.question}</div>
                <div class="tags-list">
                    ${doubt.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                </div>
                <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem;">
                    Posted by <span style="color: var(--primary); font-weight: 600;">${doubt.student_name || 'Archived User'}</span>
                </div>
                
                ${doubt.answers && doubt.answers.length > 0 ? `
                    <div class="answers-section">
                        <h4>Answers (${doubt.answers.length})</h4>
                        ${doubt.answers.map(ans => `
                            <div class="answer-item">
                                <div class="answer-header">
                                    <span style="font-weight: 600;">${ans.teacher_name || 'User'}</span>
                                    <span>${ans.date ? new Date(ans.date).toLocaleDateString() : 'Recent'}</span>
                                </div>
                                <p>${ans.text}</p>
                            </div>
                        `).join('')}
                    </div>
                ` : ''}

                <div class="card-actions">
                    <button class="btn btn-secondary btn-sm answer-btn role-not-student" data-id="${doubt.id}">
                        <i class="fas fa-reply"></i> Answer
                    </button>
                    ${!doubt.resolved && (currentUser.role === 'admin' || currentUser.id === doubt.user_id) ? `
                        <button class="btn btn-success btn-sm resolve-btn" data-id="${doubt.id}">
                            <i class="fas fa-check"></i> Mark Resolved
                        </button>
                    ` : ''}
                </div>
            `;
            doubtsContainer.appendChild(card);
        });

        // Attach event listeners to new buttons
        attachCardListeners();
    }

    function renderSubjectFilters() {
        const defaultSubjects = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'History'];
        const existingSubjects = [...new Set(doubts.map(d => d.subject))];
        const allSubjects = [...new Set([...defaultSubjects, ...existingSubjects])].sort();

        subjectFiltersContainer.innerHTML = `
            <button class="filter-btn ${currentFilter === 'All' ? 'active' : ''}" data-subject="All">All Subjects</button>
        `;

        allSubjects.forEach(subject => {
            const btn = document.createElement('button');
            btn.className = `filter-btn ${currentFilter === subject ? 'active' : ''}`;
            btn.dataset.subject = subject;
            btn.textContent = subject;
            subjectFiltersContainer.appendChild(btn);
        });

        // Re-attach listeners to side buttons
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.dataset.subject;
                renderDoubts();
            });
        });
    }

    function attachCardListeners() {
        document.querySelectorAll('.answer-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = parseInt(btn.dataset.id);
                const doubt = doubts.find(d => d.id === id);
                document.getElementById('answerDoubtId').value = id;
                document.getElementById('previewDoubtText').textContent = doubt.question;
                answerModal.classList.add('active');
            });
        });

        document.querySelectorAll('.resolve-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = parseInt(btn.dataset.id);
                try {
                    await fetch(`${API_URL}/doubts/${id}/resolve`, {
                        method: 'PATCH',
                        headers: { 'Authorization': `Bearer ${currentUser.token}` }
                    });
                    fetchDoubts();
                } catch (error) {
                    console.error('Error resolving doubt:', error);
                }
            });
        });

        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!confirm('Are you sure you want to delete this doubt?')) return;
                const id = parseInt(btn.dataset.id);
                try {
                    await fetch(`${API_URL}/admin/doubts/${id}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${currentUser.token}` }
                    });
                    fetchDoubts();
                } catch (error) {
                    console.error('Error deleting doubt:', error);
                }
            });
        });
    }

    // --- Event Listeners ---

    // Modal behavior
    openModalBtn.addEventListener('click', () => postDoubtModal.classList.add('active'));
    closeModalBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            postDoubtModal.classList.remove('active');
            answerModal.classList.remove('active');
        });
    });

    window.addEventListener('click', (e) => {
        if (e.target === postDoubtModal) postDoubtModal.classList.remove('active');
        if (e.target === answerModal) answerModal.classList.remove('active');
    });

    // Form Submissions
    postDoubtForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const subject = document.getElementById('subjectSelect').value;
        const question = document.getElementById('doubtBody').value;
        const tagsInput = document.getElementById('doubtTags').value;

        const tags = tagsInput.split(',').map(tag => tag.trim()).filter(tag => tag !== "");

        try {
            const response = await fetch(`${API_URL}/doubts`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${currentUser.token}`
                },
                body: JSON.stringify({ subject, question, tags })
            });
            if (response.ok) {
                fetchDoubts();
                postDoubtForm.reset();
                postDoubtModal.classList.remove('active');
            } else {
                const data = await response.json();
                alert(data.error);
            }
        } catch (error) {
            console.error('Error posting doubt:', error);
        }
    });

    answerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = parseInt(document.getElementById('answerDoubtId').value);
        const text = document.getElementById('answerBody').value;

        try {
            const response = await fetch(`${API_URL}/doubts/${id}/answers`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${currentUser.token}`
                },
                body: JSON.stringify({ text })
            });
            if (response.ok) {
                fetchDoubts();
                answerForm.reset();
                answerModal.classList.remove('active');
            } else {
                const data = await response.json();
                alert(data.error);
            }
        } catch (error) {
            console.error('Error submitting answer:', error);
        }
    });

    // Theme Toggle
    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-theme');
        const theme = document.body.classList.contains('light-theme') ? 'light' : 'dark';
        localStorage.setItem('theme', theme);
        themeToggle.innerHTML = theme === 'light' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    });

    // Logout
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('user');
        window.location.href = 'login.html';
    });

    // Search
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderDoubts();
    });

    // --- Initial Load ---
    initUser();
    fetchDoubts();
});
