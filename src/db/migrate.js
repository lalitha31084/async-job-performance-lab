require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Starting database migration...');

    // Create jobs table
    await client.query(`
      CREATE TABLE IF NOT EXISTS jobs (
        id UUID PRIMARY KEY,
        type VARCHAR(50) NOT NULL CHECK (type IN ('CRON', 'QUEUE')),
        priority INT NOT NULL DEFAULT 10 CHECK (priority >= 1 AND priority <= 10),
        status VARCHAR(50) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACTIVE', 'DONE', 'FAILED')),
        submitted_at BIGINT NOT NULL,
        started_at BIGINT,
        completed_at BIGINT,
        worker_id VARCHAR(255),
        attempts INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create indices for efficient querying
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_jobs_type_status ON jobs(type, status);
      CREATE INDEX IF NOT EXISTS idx_jobs_priority ON jobs(priority);
      CREATE INDEX IF NOT EXISTS idx_jobs_submitted_at ON jobs(submitted_at);
    `);

    // Create execution logs table to track cron double-processing
    await client.query(`
      CREATE TABLE IF NOT EXISTS execution_logs (
        id SERIAL PRIMARY KEY,
        job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        worker_id VARCHAR(255) NOT NULL,
        started_at BIGINT NOT NULL,
        completed_at BIGINT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create indices for execution logs
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_execution_logs_job_id ON execution_logs(job_id);
      CREATE INDEX IF NOT EXISTS idx_execution_logs_worker_id ON execution_logs(worker_id);
    `);

    console.log('Database migration completed successfully!');
  } catch (error) {
    console.error('Migration error:', error);
    throw error;
  } finally {
    await client.release();
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
