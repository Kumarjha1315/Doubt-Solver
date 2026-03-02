const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database');

const JWT_SECRET = 'your-very-secure-secret-key'; // In a real app, use environment variables

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('.'));

// --- Auth Middleware ---

const verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ error: 'No token provided' });

    jwt.verify(token.split(' ')[1], JWT_SECRET, (err, decoded) => {
        if (err) return res.status(401).json({ error: 'Failed to authenticate token' });
        req.userId = decoded.id;
        req.userRole = decoded.role;
        next();
    });
};

const authorize = (roles = []) => {
    return (req, res, next) => {
        if (roles.length && !roles.includes(req.userRole)) {
            return res.status(403).json({ error: 'Unauthorized access' });
        }
        next();
    };
};

// --- Auth Endpoints ---

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
    const { name, email, password, role } = req.body;
    const hashedPassword = bcrypt.hashSync(password, 8);

    const query = `INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)`;
    db.run(query, [name, email, hashedPassword, role || 'student'], function (err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(400).json({ error: 'Email already exists' });
            }
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ message: 'User registered successfully' });
    });
});

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;

    db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: 'User not found' });

        const passwordIsValid = bcrypt.compareSync(password, user.password);
        if (!passwordIsValid) return res.status(401).json({ token: null, error: 'Invalid Password' });

        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: 86400 }); // 24 hours
        res.status(200).json({ id: user.id, name: user.name, role: user.role, token });
    });
});

// --- API Endpoints ---

// GET /api/doubts - Get all doubts (Public or Authenticated)
app.get('/api/doubts', (req, res) => {
    const query = `
        SELECT doubts.*, users.name as student_name,
               (SELECT json_group_array(json_object('text', answers.text, 'date', answers.date, 'teacher_name', u2.name)) 
                FROM answers 
                LEFT JOIN users u2 ON answers.user_id = u2.id
                WHERE answers.doubt_id = doubts.id) as answers
        FROM doubts
        LEFT JOIN users ON doubts.user_id = users.id
        ORDER BY doubts.id DESC
    `;

    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        const formattedRows = rows.map(row => ({
            ...row,
            resolved: row.resolved === 1,
            tags: row.tags ? row.tags.split(',') : [],
            answers: JSON.parse(row.answers)
        }));

        res.json(formattedRows);
    });
});

// POST /api/doubts - Create a new doubt (Student or Admin)
app.post('/api/doubts', verifyToken, authorize(['student', 'admin']), (req, res) => {
    const { subject, question, tags } = req.body;
    const date = new Date().toISOString();
    const tagsString = tags ? tags.join(',') : '';

    const query = `INSERT INTO doubts (subject, question, tags, resolved, date, user_id) VALUES (?, ?, ?, 0, ?, ?)`;

    db.run(query, [subject, question, tagsString, date, req.userId], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, subject, question, tags, resolved: false, answers: [], date, user_id: req.userId });
    });
});

// POST /api/doubts/:id/answers - Add an answer (Teacher or Admin)
app.post('/api/doubts/:id/answers', verifyToken, authorize(['teacher', 'admin']), (req, res) => {
    const { id } = req.params;
    const { text } = req.body;
    const date = new Date().toISOString();

    const query = `INSERT INTO answers (doubt_id, user_id, text, date) VALUES (?, ?, ?, ?)`;

    db.run(query, [id, req.userId, text, date], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, doubt_id: id, user_id: req.userId, text, date });
    });
});

// PATCH /api/doubts/:id/resolve - Mark as resolved (Student who posted it or Admin)
app.patch('/api/doubts/:id/resolve', verifyToken, (req, res) => {
    const { id } = req.params;

    // First check ownership unless admin
    if (req.userRole !== 'admin') {
        db.get('SELECT user_id FROM doubts WHERE id = ?', [id], (err, doubt) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!doubt) return res.status(404).json({ error: 'Doubt not found' });
            if (doubt.user_id !== req.userId) return res.status(403).json({ error: 'Unauthorized to resolve this doubt' });

            updateResolveStatus(id, res);
        });
    } else {
        updateResolveStatus(id, res);
    }
});

function updateResolveStatus(id, res) {
    db.run(`UPDATE doubts SET resolved = 1 WHERE id = ?`, [id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Doubt marked as resolved' });
    });
}

// ADMIN ONLY: DELETE /api/admin/doubts/:id
app.delete('/api/admin/doubts/:id', verifyToken, authorize(['admin']), (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM doubts WHERE id = ?', [id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        db.run('DELETE FROM answers WHERE doubt_id = ?', [id], (err) => {
            res.json({ message: 'Doubt and related answers deleted' });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
