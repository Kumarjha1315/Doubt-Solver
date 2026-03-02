const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'doubts.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    // Create Users Table
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'student' -- student, teacher, admin
        )
    `);

    // Create Doubts Table
    db.run(`
        CREATE TABLE IF NOT EXISTS doubts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject TEXT NOT NULL,
            question TEXT NOT NULL,
            tags TEXT,
            resolved INTEGER DEFAULT 0,
            date TEXT NOT NULL,
            user_id INTEGER,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    // Create Answers Table
    db.run(`
        CREATE TABLE IF NOT EXISTS answers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            doubt_id INTEGER,
            user_id INTEGER,
            text TEXT NOT NULL,
            date TEXT NOT NULL,
            FOREIGN KEY (doubt_id) REFERENCES doubts(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    // Add user_id column if it doesn't exist (incremental migration for existing databases)
    db.all("PRAGMA table_info(doubts)", (err, rows) => {
        if (err) return console.error(err);
        const hasUserId = rows.some(row => row.name === 'user_id');
        if (!hasUserId) {
            db.run("ALTER TABLE doubts ADD COLUMN user_id INTEGER REFERENCES users(id)");
        }
    });

    db.all("PRAGMA table_info(answers)", (err, rows) => {
        if (err) return console.error(err);
        const hasUserId = rows.some(row => row.name === 'user_id');
        if (!hasUserId) {
            db.run("ALTER TABLE answers ADD COLUMN user_id INTEGER REFERENCES users(id)");
        }
    });

    console.log('Database initialized successfully.');
});

module.exports = db;

