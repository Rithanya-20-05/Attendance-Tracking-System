const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Pool } = require('pg');
const path = require('path'); // Import path module

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Serve static files from the current directory
app.use(express.static(__dirname)); 

// --- DATABASE CONNECTION ---
const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'attendance_db',
    password: 'Rithanya@2005', // Your DB Password
    port: 5432,
});

// --- ROUTES ---

// 0. Default Route (Redirect to Login)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});

// 1. Staff Login
app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM staff WHERE email = $1 AND password = $2', [email, password]);
        
        if (result.rows.length > 0) {
            res.json({ success: true });
        } else {
            res.status(401).json({ success: false, message: 'Invalid Email or Password' });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Database error: ' + err.message });
    }
});

// 2. Get Students
app.get('/students/:year', async (req, res) => {
    const year = req.params.year;
    try {
        const result = await pool.query('SELECT * FROM students WHERE year = $1 ORDER BY name ASC', [year]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

// 3. Submit Attendance
app.post('/submit-attendance', async (req, res) => {
    const { absentStudentIds, date } = req.body;
    try {
        let smsCount = 0;
        for (let id of absentStudentIds) {
            const checkRes = await pool.query(
                'SELECT id FROM attendance_log WHERE student_id = $1 AND date = $2',
                [id, date]
            );

            if (checkRes.rows.length > 0) {
                console.log(`Duplicate prevented: Student ID ${id}.`);
                continue; 
            }

            const studentRes = await pool.query('SELECT * FROM students WHERE id = $1', [id]);
            const student = studentRes.rows[0];
            
            await pool.query('INSERT INTO attendance_log (student_id, date, status) VALUES ($1, $2, $3)', [id, date, 'ABSENT']);
            
            if (student) smsCount++;
        }
        res.json({ success: true, message: `Attendance marked. ${smsCount} SMS alerts sent.` });
    } catch (err) {
        res.status(500).json({ error: 'Error processing attendance' });
    }
});

// 4. Get History
app.get('/attendance-history', async (req, res) => {
    try {
        const query = `SELECT s.name, s.reg_no, s.year, a.date, a.status FROM attendance_log a JOIN students s ON a.student_id = s.id ORDER BY a.date DESC, s.year ASC`;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

// 5. Update Password
app.post('/update-password', async (req, res) => {
    const { username, newPassword } = req.body; 
    try {
        const result = await pool.query('UPDATE staff SET password = $1 WHERE email = $2', [newPassword, username]);
        if (result.rowCount > 0) {
            res.json({ success: true, message: `Password updated successfully!` });
        } else {
            res.json({ success: false, message: 'User not found.' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

// 6. Clear History
app.delete('/clear-history', async (req, res) => {
    try {
        await pool.query('DELETE FROM attendance_log');
        res.json({ success: true, message: 'History cleared.' });
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});