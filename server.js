const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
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

// 1. Staff Login
app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        // Check against email column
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

// 2. Get Students by Year
app.get('/students/:year', async (req, res) => {
    const year = req.params.year;
    try {
        const result = await pool.query('SELECT * FROM students WHERE year = $1 ORDER BY name ASC', [year]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

// 3. Submit Attendance (The "One Time Per Student" Logic)
app.post('/submit-attendance', async (req, res) => {
    const { absentStudentIds, date } = req.body;
    
    try {
        let smsCount = 0;
        let markedCount = 0;

        for (let id of absentStudentIds) {
            // --- CHECK: Is THIS student already marked for TODAY? ---
            const checkRes = await pool.query(
                'SELECT id FROM attendance_log WHERE student_id = $1 AND date = $2',
                [id, date]
            );

            if (checkRes.rows.length > 0) {
                // If YES, skip this student to prevent duplicates
                console.log(`Duplicate prevented: Student ID ${id} is already marked for ${date}.`);
                continue; 
            }

            // --- IF NO, Insert the record ---
            const studentRes = await pool.query('SELECT * FROM students WHERE id = $1', [id]);
            const student = studentRes.rows[0];
            
            await pool.query('INSERT INTO attendance_log (student_id, date, status) VALUES ($1, $2, $3)', 
                [id, date, 'ABSENT']);
            
            markedCount++;

            // Simulate SMS
            if (student) {
                console.log(`[SMS SENT] To Parent: ${student.parent_phone} -> "Your ward ${student.name} is ABSENT today (${date})."`);
                smsCount++;
            }
        }

        // Send a smart response back to the dashboard
        if (markedCount === 0) {
            res.json({ success: true, message: `No new entries. These students were already marked absent for today.` });
        } else {
            res.json({ success: true, message: `Success! ${markedCount} new student(s) marked absent. ${smsCount} SMS sent.` });
        }

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error processing attendance' });
    }
});

// 4. Get Attendance History
app.get('/attendance-history', async (req, res) => {
    try {
        const query = `SELECT s.name, s.reg_no, s.year, a.date, a.status FROM attendance_log a JOIN students s ON a.student_id = s.id ORDER BY a.date DESC, s.year ASC`;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});

// 5. Update Password (Simplified: No old password needed)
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
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});