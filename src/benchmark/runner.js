require('dotenv').config();
const pool = require('../db/connection');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const API_URL = process.env.API_URL || 'http://localhost:3000';
const NUM_JOBS = parseInt(process.env.BENCHMARK_JOBS || '100');
const POLL_INTERVAL = 500; // ms
const POLL_TIMEOUT = 120000; // 2 minutes

// Calculate percentile
function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = arr.sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

// Calculate statistics
function calculateStats(latencies) {
  if (latencies.length === 0) return { avg: 0, p95: 0 };

  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const p95 = percentile(latencies, 95);

  return { avg, p95 };
}

// Submit a job
async function submitJob(type) {
  try {
    const response = await axios.post(`${API_URL}/api/export`, {
      type,
      priority: Math.floor(Math.random() * 10) + 1,
      user_id: `user-${Date.now()}-${Math.random()}`,
    });
    return response.data.job_id;
  } catch (error) {
    console.error('Error submitting job:', error.message);
    throw error;
  }
}

// Wait for job completion
async function waitForCompletion(jobId) {
  const startTime = Date.now();

  while (Date.now() - startTime < POLL_TIMEOUT) {
    try {
      const response = await axios.get(`${API_URL}/api/job/${jobId}`);
      const job = response.data;

      if (job.status === 'DONE' || job.status === 'FAILED') {
        if (job.started_at && job.submitted_at) {
          return job.started_at - job.submitted_at; // latency in ms
        }
        return -1; // Invalid state
      }
    } catch (error) {
      console.error(`Error polling job ${jobId}:`, error.message);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
  }

  console.warn(`Job ${jobId} did not complete within timeout`);
  return -1;
}

// Run CRON benchmark
async function benchmarkCron() {
  console.log('\n========== BENCHMARKING CRON PATHWAY ==========');
  console.log(`Submitting ${NUM_JOBS} CRON jobs...`);

  const jobIds = [];
  const submitTimes = [];

  for (let i = 0; i < NUM_JOBS; i++) {
    try {
      const startTime = Date.now();
      const jobId = await submitJob('CRON');
      const submitTime = Date.now() - startTime;
      jobIds.push(jobId);
      submitTimes.push(submitTime);

      if ((i + 1) % 10 === 0) {
        console.log(`  Submitted ${i + 1}/${NUM_JOBS} jobs`);
      }
    } catch (error) {
      console.error(`Failed to submit job ${i + 1}`);
    }
  }

  console.log(`Waiting for ${jobIds.length} CRON jobs to complete...`);
  const latencies = [];
  const startWaitTime = Date.now();

  for (let i = 0; i < jobIds.length; i++) {
    const latency = await waitForCompletion(jobIds[i]);
    if (latency >= 0) {
      latencies.push(latency);
    }

    if ((i + 1) % 10 === 0) {
      console.log(`  Completed ${i + 1}/${jobIds.length} jobs`);
    }
  }

  const totalWaitTime = Date.now() - startWaitTime;
  const completedJobs = latencies.length;
  const stats = calculateStats(latencies);
  const throughput = (completedJobs / totalWaitTime) * 60000; // jobs per minute

  console.log(`\nCRON Results:`);
  console.log(`  Total Jobs: ${jobIds.length}`);
  console.log(`  Completed: ${completedJobs}`);
  console.log(`  Avg Latency: ${stats.avg.toFixed(2)}ms`);
  console.log(`  P95 Latency: ${stats.p95.toFixed(2)}ms`);
  console.log(`  Throughput: ${throughput.toFixed(2)} jobs/min`);

  return {
    avg_latency_ms: parseFloat(stats.avg.toFixed(2)),
    p95_latency_ms: parseFloat(stats.p95.toFixed(2)),
    total_throughput_jobs_per_min: parseFloat(throughput.toFixed(2)),
  };
}

// Run QUEUE benchmark
async function benchmarkQueue() {
  console.log('\n========== BENCHMARKING QUEUE PATHWAY ==========');
  console.log(`Submitting ${NUM_JOBS} QUEUE jobs...`);

  const jobIds = [];
  const submitTimes = [];

  for (let i = 0; i < NUM_JOBS; i++) {
    try {
      const startTime = Date.now();
      const jobId = await submitJob('QUEUE');
      const submitTime = Date.now() - startTime;
      jobIds.push(jobId);
      submitTimes.push(submitTime);

      if ((i + 1) % 10 === 0) {
        console.log(`  Submitted ${i + 1}/${NUM_JOBS} jobs`);
      }
    } catch (error) {
      console.error(`Failed to submit job ${i + 1}`);
    }
  }

  console.log(`Waiting for ${jobIds.length} QUEUE jobs to complete...`);
  const latencies = [];
  const startWaitTime = Date.now();

  for (let i = 0; i < jobIds.length; i++) {
    const latency = await waitForCompletion(jobIds[i]);
    if (latency >= 0) {
      latencies.push(latency);
    }

    if ((i + 1) % 10 === 0) {
      console.log(`  Completed ${i + 1}/${jobIds.length} jobs`);
    }
  }

  const totalWaitTime = Date.now() - startWaitTime;
  const completedJobs = latencies.length;
  const stats = calculateStats(latencies);
  const throughput = (completedJobs / totalWaitTime) * 60000; // jobs per minute

  console.log(`\nQUEUE Results:`);
  console.log(`  Total Jobs: ${jobIds.length}`);
  console.log(`  Completed: ${completedJobs}`);
  console.log(`  Avg Latency: ${stats.avg.toFixed(2)}ms`);
  console.log(`  P95 Latency: ${stats.p95.toFixed(2)}ms`);
  console.log(`  Throughput: ${throughput.toFixed(2)} jobs/min`);

  return {
    avg_latency_ms: parseFloat(stats.avg.toFixed(2)),
    p95_latency_ms: parseFloat(stats.p95.toFixed(2)),
    total_throughput_jobs_per_min: parseFloat(throughput.toFixed(2)),
  };
}

// Main benchmark runner
async function runBenchmark() {
  try {
    console.log('Starting Benchmarking Suite...');
    console.log(`Target API: ${API_URL}`);
    console.log(`Jobs per pathway: ${NUM_JOBS}`);
    console.log(`Poll interval: ${POLL_INTERVAL}ms`);
    console.log(`Poll timeout: ${POLL_TIMEOUT}ms`);

    // Wait for API to be ready
    console.log('Waiting for API to be ready...');
    let apiReady = false;
    for (let i = 0; i < 30; i++) {
      try {
        await axios.get(`${API_URL}/health`);
        apiReady = true;
        break;
      } catch (error) {
        console.log(`  Attempt ${i + 1}/30 - API not ready yet...`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    if (!apiReady) {
      throw new Error('API did not become ready in time');
    }

    console.log('API is ready!');

    // Clear old jobs (optional)
    // await pool.query('DELETE FROM jobs');

    // Run benchmarks
    const cronStats = await benchmarkCron();
    
    // Add delay between benchmarks
    console.log('\nWaiting 5 seconds between benchmarks...');
    await new Promise((resolve) => setTimeout(resolve, 5000));
    
    const queueStats = await benchmarkQueue();

    // Prepare results
    const results = {
      cron_stats: cronStats,
      queue_stats: queueStats,
      metadata: {
        timestamp: new Date().toISOString(),
        num_jobs: NUM_JOBS,
        poll_interval_ms: POLL_INTERVAL,
      },
    };

    // Ensure output directories exist
    const outputDir = path.join(__dirname, '../../output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    const benchDir = path.join(__dirname, '../../benchmarking');
    if (!fs.existsSync(benchDir)) {
      fs.mkdirSync(benchDir, { recursive: true });
    }

    // Write results to both locations
    const outputPath = path.join(outputDir, 'benchmarking.json');
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    const benchResultsPath = path.join(benchDir, 'results.json');
    fs.writeFileSync(benchResultsPath, JSON.stringify(results, null, 2));

    console.log(`\n========== BENCHMARK COMPLETE ==========`);
    console.log(`Results written to: ${outputPath}`);
    console.log('\nFinal Results:');
    console.log(JSON.stringify(results, null, 2));

    await pool.end();
  } catch (error) {
    console.error('Benchmark error:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  runBenchmark();
}

module.exports = { runBenchmark, benchmarkCron, benchmarkQueue };
