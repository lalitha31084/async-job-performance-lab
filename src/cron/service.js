require('dotenv').config();
const pool = require('../db/connection');
const os = require('os');

const WORKER_ID = `cron-worker-${os.hostname()}-${process.pid}`;
const CRON_INTERVAL_MS = parseInt(process.env.CRON_INTERVAL_MS || '10000');
const ENABLE_ADVISORY_LOCK = process.env.ENABLE_ADVISORY_LOCK !== 'false';

// Simulate random work
async function simulateWork() {
  const duration = Math.floor(Math.random() * 8000) + 2000; // 2-10 seconds
  return new Promise((resolve) => setTimeout(resolve, duration));
}

// Convert UUID to integer for advisory lock (PostgreSQL advisory locks need int64)
function uuidToInt(uuid) {
  return Math.abs(uuid.split('-').reduce((acc, part) => {
    return (acc * 31 + part.charCodeAt(0)) % 2147483647;
  }, 0));
}

// Process a single job
async function processJob(job) {
  const client = await pool.connect();
  try {
    const jobId = job.id;
    const lockId = uuidToInt(jobId);

    // Try to acquire advisory lock if enabled
    if (ENABLE_ADVISORY_LOCK) {
      const lockResult = await client.query(
        'SELECT pg_try_advisory_lock($1) as acquired',
        [lockId]
      );

      if (!lockResult.rows[0].acquired) {
        console.log(`[${WORKER_ID}] Job ${jobId} is locked by another worker, skipping.`);
        return;
      }
    }

    // Mark job as ACTIVE
    await client.query(
      `UPDATE jobs SET status = $1, worker_id = $2, updated_at = NOW() WHERE id = $3`,
      ['ACTIVE', WORKER_ID, jobId]
    );

    // Log execution start
    const startedAt = Date.now();
    await client.query(
      `UPDATE jobs SET started_at = $1 WHERE id = $2`,
      [startedAt, jobId]
    );

    // Log execution
    await client.query(
      `INSERT INTO execution_logs (job_id, worker_id, started_at) VALUES ($1, $2, $3)`,
      [jobId, WORKER_ID, startedAt]
    );

    console.log(`[${WORKER_ID}] Started processing job ${jobId}`);

    // Simulate work
    await simulateWork();

    // Mark job as DONE
    const completedAt = Date.now();
    await client.query(
      `UPDATE jobs SET status = $1, completed_at = $2, updated_at = NOW() WHERE id = $3`,
      ['DONE', completedAt, jobId]
    );

    // Update execution log
    await client.query(
      `UPDATE execution_logs SET completed_at = $1 WHERE job_id = $2 AND worker_id = $3 AND completed_at IS NULL`,
      [completedAt, jobId, WORKER_ID]
    );

    console.log(`[${WORKER_ID}] Completed job ${jobId} in ${completedAt - startedAt}ms`);

    // Release advisory lock if it was acquired
    if (ENABLE_ADVISORY_LOCK) {
      await client.query('SELECT pg_advisory_unlock($1)', [lockId]);
    }
  } catch (error) {
    console.error(`[${WORKER_ID}] Error processing job:`, error);
    // Mark job as FAILED if critical error
    try {
      await client.query(
        `UPDATE jobs SET status = $1, updated_at = NOW() WHERE id = $2`,
        ['FAILED', job.id]
      );
    } catch (updateError) {
      console.error('Error updating job status:', updateError);
    }
  } finally {
    await client.release();
  }
}

// Main cron loop
async function cronLoop() {
  console.log(`[${WORKER_ID}] Starting Cron Service (Interval: ${CRON_INTERVAL_MS}ms, Advisory Locks: ${ENABLE_ADVISORY_LOCK})`);

  setInterval(async () => {
    try {
      console.log(`[${WORKER_ID}] Polling for CRON jobs...`);

      // Fetch all pending CRON jobs, ordered by priority
      const result = await pool.query(
        `SELECT * FROM jobs 
         WHERE type = $1 AND status = $2
         ORDER BY priority ASC, submitted_at ASC`,
        ['CRON', 'PENDING']
      );

      if (result.rows.length === 0) {
        console.log(`[${WORKER_ID}] No pending CRON jobs found.`);
        return;
      }

      console.log(`[${WORKER_ID}] Found ${result.rows.length} pending CRON jobs.`);

      // Process jobs sequentially
      for (const job of result.rows) {
        await processJob(job);
      }
    } catch (error) {
      console.error(`[${WORKER_ID}] Error in cron loop:`, error);
    }
  }, CRON_INTERVAL_MS);
}

// Start the service
cronLoop().catch((error) => {
  console.error('Fatal error starting Cron service:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log(`[${WORKER_ID}] Received SIGTERM, shutting down gracefully...`);
  process.exit(0);
});
