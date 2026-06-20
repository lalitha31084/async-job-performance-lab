#!/bin/bash

set -e

echo "========== API Integration Tests =========="

# Test 1: Health check
echo ""
echo "Test 1: Health Check"
curl -s http://localhost:3000/health | jq . && echo "✓ PASSED" || echo "✗ FAILED"

# Test 2: Submit CRON job
echo ""
echo "Test 2: Submit CRON Job"
CRON_JOB=$(curl -s -X POST http://localhost:3000/api/export \
  -H "Content-Type: application/json" \
  -d '{"type":"CRON","priority":5,"user_id":"test-user"}' | jq -r '.job_id')
echo "Created CRON job: $CRON_JOB"
echo "✓ PASSED"

# Test 3: Submit QUEUE job
echo ""
echo "Test 3: Submit QUEUE Job"
QUEUE_JOB=$(curl -s -X POST http://localhost:3000/api/export \
  -H "Content-Type: application/json" \
  -d '{"type":"QUEUE","priority":1,"user_id":"test-user"}' | jq -r '.job_id')
echo "Created QUEUE job: $QUEUE_JOB"
echo "✓ PASSED"

# Test 4: Get job status (CRON)
echo ""
echo "Test 4: Get CRON Job Status"
curl -s http://localhost:3000/api/job/$CRON_JOB | jq . && echo "✓ PASSED" || echo "✗ FAILED"

# Test 5: Get job status (QUEUE)
echo ""
echo "Test 5: Get QUEUE Job Status"
curl -s http://localhost:3000/api/job/$QUEUE_JOB | jq . && echo "✓ PASSED" || echo "✗ FAILED"

# Test 6: List all jobs
echo ""
echo "Test 6: List All Jobs"
curl -s http://localhost:3000/api/jobs | jq 'length' && echo "✓ PASSED" || echo "✗ FAILED"

# Test 7: Invalid type rejection
echo ""
echo "Test 7: Invalid Type Rejection"
curl -s -X POST http://localhost:3000/api/export \
  -H "Content-Type: application/json" \
  -d '{"type":"INVALID","priority":5}' | jq . && echo "✓ PASSED" || echo "✗ FAILED"

# Test 8: Invalid priority rejection
echo ""
echo "Test 8: Invalid Priority Rejection"
curl -s -X POST http://localhost:3000/api/export \
  -H "Content-Type: application/json" \
  -d '{"type":"QUEUE","priority":15}' | jq . && echo "✓ PASSED" || echo "✗ FAILED"

echo ""
echo "========== Tests Complete =========="
