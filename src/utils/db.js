const pool = require('../db/connection');

// Get job by ID
async function getJob(jobId) {
  const result = await pool.query('SELECT * FROM jobs WHERE id = $1', [jobId]);
  return result.rows[0] || null;
}

// Get pending jobs by type
async function getPendingJobs(type) {
  const result = await pool.query(
    'SELECT * FROM jobs WHERE type = $1 AND status = $2 ORDER BY priority ASC, submitted_at ASC',
    [type, 'PENDING']
  );
  return result.rows;
}

// Update job status
async function updateJobStatus(jobId, status, workerId = null) {
  const result = await pool.query(
    `UPDATE jobs SET status = $1, worker_id = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
    [status, workerId, jobId]
  );
  return result.rows[0];
}

// Record execution start
async function recordExecutionStart(jobId, workerId) {
  const startedAt = Date.now();
  await pool.query(
    `INSERT INTO execution_logs (job_id, worker_id, started_at) VALUES ($1, $2, $3)`,
    [jobId, workerId, startedAt]
  );
  return startedAt;
}

// Record execution completion
async function recordExecutionCompletion(jobId, workerId) {
  const completedAt = Date.now();
  await pool.query(
    `UPDATE execution_logs SET completed_at = $1 
     WHERE job_id = $2 AND worker_id = $3 AND completed_at IS NULL`,
    [completedAt, jobId, workerId]
  );
  return completedAt;
}

module.exports = {
  getJob,
  getPendingJobs,
  updateJobStatus,
  recordExecutionStart,
  recordExecutionCompletion,
};
