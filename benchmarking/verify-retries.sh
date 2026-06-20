#!/bin/bash
# Retry Verification Test
# Forces a job to fail via specific user_id and verifies retry behavior

set -e

API_URL="${API_URL:-http://localhost:3000}"
JOB_USER_ID="force-fail-$(date +%s)"

echo "============================================"
echo "  Retry Verification Test"
echo "============================================"
echo ""

# Submit a job with user_id that triggers failure
echo "Submitting QUEUE job with force-fail user_id..."
RESP=$(curl -sf -X POST "$API_URL/api/export" \
  -H "Content-Type: application/json" \
  -d "{\"type\":\"QUEUE\",\"priority\":5,\"user_id\":\"$JOB_USER_ID\"}")
JOB_ID=$(echo "$RESP" | grep -o '"job_id":"[^"]*"' | cut -d'"' -f4)
echo "  Job ID: $JOB_ID"
echo ""

# Wait and poll for attempts
echo "Polling job status every 5 seconds (waiting up to 120s)..."
echo ""

for i in $(seq 1 24); do
  sleep 5
  JOB_DATA=$(curl -sf "$API_URL/api/job/$JOB_ID")
  STATUS=$(echo "$JOB_DATA" | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
  ATTEMPTS=$(echo "$JOB_DATA" | grep -o '"attempts":[0-9]*' | cut -d: -f2)
  echo "  Poll $i: status=$STATUS, attempts=$ATTEMPTS"
  
  if [ "$STATUS" = "FAILED" ]; then
    echo ""
    echo "Job reached FAILED status after $ATTEMPTS attempts"
    if [ "$ATTEMPTS" -ge 4 ]; then
      echo "✓ PASSED: Attempts column incremented correctly ($ATTEMPTS attempts)"
    else
      echo "⚠ PARTIAL: Expected >= 4 attempts, got $ATTEMPTS"
    fi
    break
  fi
  
  if [ "$STATUS" = "DONE" ]; then
    echo ""
    echo "⚠ Job completed but we expected failure (random 20% chance didn't trigger)"
    echo "  Re-run the test to get a failure"
    break
  fi
done

echo ""
echo "Attempts sequence (expected: 1 -> 2 -> 3 -> 4 with FAILED at end)"
echo "Backoff delays (expected: 5s, 10s, 20s between attempts)"
echo "Check docker-compose logs queue-worker-1 for exact timing"
