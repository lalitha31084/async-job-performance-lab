require('dotenv').config();
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/connection');
const { Queue } = require('bullmq');
const { createBullBoard } = require('@bull-board/api');
const { BullMQAdapter } = require('@bull-board/api/bullMQAdapter');
const { ExpressAdapter } = require('@bull-board/express');

const app = express();
app.use(express.json());

const exportQueue = new Queue('export-jobs', {
  connection: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
});

// BullBoard dashboard for real-time job monitoring
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');
createBullBoard({
  queues: [new BullMQAdapter(exportQueue)],
  serverAdapter,
});
app.use('/admin/queues', serverAdapter.getRouter());

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ status: 'healthy', timestamp: result.rows[0].now });
  } catch (error) {
    res.status(500).json({ status: 'unhealthy', error: error.message });
  }
});

// Submit export job endpoint
app.post('/api/export', async (req, res) => {
  try {
    const { type = 'QUEUE', priority = 10, user_id } = req.body;

    // Validate input
    if (!['CRON', 'QUEUE'].includes(type)) {
      return res.status(400).json({ error: 'Invalid type. Must be CRON or QUEUE.' });
    }
    if (priority < 1 || priority > 10) {
      return res.status(400).json({ error: 'Priority must be between 1 and 10.' });
    }

    const jobId = uuidv4();
    const submittedAt = Date.now();

    // Insert job into database
    await pool.query(
      `INSERT INTO jobs (id, type, priority, status, submitted_at, attempts)
       VALUES ($1, $2, $3, $4, $5, 0)`,
      [jobId, type, priority, 'PENDING', submittedAt]
    );

    // If QUEUE type, push to Redis queue immediately
    if (type === 'QUEUE') {
      await exportQueue.add(
        'export-job',
        { jobId, user_id },
        { priority, attempts: 4, backoff: { type: 'exponential', delay: 5000 } }
      );
    }

    res.status(201).json({
      job_id: jobId,
      status: 'PENDING',
      type,
    });
  } catch (error) {
    console.error('Error submitting job:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get job status endpoint
app.get('/api/job/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const result = await pool.query(
      'SELECT * FROM jobs WHERE id = $1',
      [jobId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all jobs
app.get('/api/jobs', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM jobs ORDER BY submitted_at DESC LIMIT 100'
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API Server running on http://localhost:${PORT}`);
});
