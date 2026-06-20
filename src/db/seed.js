require('dotenv').config();
const { v4: uuidv4 } = require('uuid');
const pool = require('./connection');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Seeding database with test jobs...');

    const now = Date.now();

    // Insert CRON jobs
    for (let i = 0; i < 10; i++) {
      await client.query(
        `INSERT INTO jobs (id, type, priority, status, submitted_at)
         VALUES ($1, 'CRON', $2, 'PENDING', $3)`,
        [uuidv4(), Math.floor(Math.random() * 10) + 1, now - Math.floor(Math.random() * 60000)]
      );
    }

    // Insert QUEUE jobs
    for (let i = 0; i < 10; i++) {
      await client.query(
        `INSERT INTO jobs (id, type, priority, status, submitted_at)
         VALUES ($1, 'QUEUE', $2, 'PENDING', $3)`,
        [uuidv4(), Math.floor(Math.random() * 10) + 1, now - Math.floor(Math.random() * 60000)]
      );
    }

    console.log('Seeding complete! Inserted 20 test jobs.');

    // Show seeded jobs
    const result = await client.query('SELECT id, type, priority, status FROM jobs ORDER BY type, priority');
    console.table(result.rows);
  } catch (error) {
    console.error('Seed error:', error);
    throw error;
  } finally {
    await client.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
