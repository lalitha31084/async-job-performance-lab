require('dotenv').config();
const { Worker } = require('bullmq');
const pool = require('../db/connection');
const os = require('os');

const WORKER_ID = `queue-worker-${os.hostname()}-${process.pid}`;
const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || '3');
const FAILURE_RATE = 0.2; // 20% failure rate

// Simulate random work
async function simulateWork() {
  const duration = Math.floor(Math.random() * 8000) + 2000; // 2-10 seconds
  return new Promise((resolve) => setTimeout(resolve, duration));
}

// Simulate random failure
function shouldFail() {
  return Math.random() < FAILURE_RATE;
}

// Process job function
async function processExportJob(job) {
  const { jobId, user_id } = job.data;

  console.log(`[${WORKER_ID}] Processing job ${jobId}`);

  try {
    // Mark job as ACTIVE and record started_at
    const startedAt = Date.now();
    await pool.query(
      `UPDATE jobs SET status = $1, started_at = $2, worker_id = $3, updated_at = NOW(), attempts = attempts + 1 
       WHERE id = $4`,
      ['ACTIVE', startedAt, WORKER_ID, jobId]
    );

    // Log execution
    await pool.query(
      `INSERT INTO execution_logs (job_id, worker_id, started_at) VALUES ($1, $2, $3)`,
      [jobId, WORKER_ID, startedAt]
    );

    console.log(`[${WORKER_ID}] Started job ${jobId} at ${new Date(startedAt).toISOString()}`);

    // Simulate random failure
    if (shouldFail()) {
      console.log(`[${WORKER_ID}] Simulated failure for job ${jobId}`);
      throw new Error('Simulated worker failure');
    }

    // Simulate work
    await simulateWork();

    // Mark job as DONE
    const completedAt = Date.now();
    await pool.query(
      `UPDATE jobs SET status = $1, completed_at = $2, updated_at = NOW() WHERE id = $3`,
      ['DONE', completedAt, jobId]
    );

    // Update execution log
    await pool.query(
      `UPDATE execution_logs SET completed_at = $1 WHERE job_id = $2 AND worker_id = $3 AND completed_at IS NULL`,
      [completedAt, jobId, WORKER_ID]
    );

    console.log(`[${WORKER_ID}] Completed job ${jobId} in ${completedAt - startedAt}ms`);

    return { success: true, jobId, duration: completedAt - startedAt };
  } catch (error) {
    console.error(`[${WORKER_ID}] Error processing job ${jobId}:`, error.message);

    // Get current attempt count
    const result = await pool.query(
      'SELECT attempts FROM jobs WHERE id = $1',
      [jobId]
    );

    const attempts = result.rows[0]?.attempts || 0;

    if (attempts >= 4) {
      // Max retries (3) reached, mark as FAILED
      console.log(`[${WORKER_ID}] Job ${jobId} failed after ${attempts} attempts`);
      await pool.query(
        `UPDATE jobs SET status = $1, updated_at = NOW() WHERE id = $2`,
        ['FAILED', jobId]
      );
    }

    // Rethrow to trigger BullMQ retry logic
    throw error;
  }
}

// Create and configure worker
const worker = new Worker('export-jobs', processExportJob, {
  connection: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  concurrency: CONCURRENCY,
  settings: {
    // Stall interval: 5000ms
    stalledInterval: 5000,
    // Max stall count before moving to failed
    maxStalledCount: 2,
    // Look for jobs every 500ms
    lookupWindow: 500,
  },
});

// Handle worker events
worker.on('active', (job) => {
  console.log(`[${WORKER_ID}] Job ${job.id} is now active`);
});

worker.on('progress', (job, progress) => {
  console.log(`[${WORKER_ID}] Job ${job.id} progress: ${progress}%`);
});

worker.on('completed', (job, returnValue) => {
  console.log(`[${WORKER_ID}] Job ${job.id} completed:`, returnValue);
});

worker.on('failed', (job, error) => {
  console.log(`[${WORKER_ID}] Job ${job.id} failed (attempt ${job.attemptsMade}/${job.opts.attempts}):`, error.message);
});

worker.on('error', (error) => {
  console.error(`[${WORKER_ID}] Worker error:`, error);
});

worker.on('close', () => {
  console.log(`[${WORKER_ID}] Worker closed`);
});

console.log(`[${WORKER_ID}] Queue Worker started with concurrency=${CONCURRENCY}`);

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log(`[${WORKER_ID}] Received SIGTERM, shutting down gracefully...`);
  await worker.close();
  process.exit(0);
});
