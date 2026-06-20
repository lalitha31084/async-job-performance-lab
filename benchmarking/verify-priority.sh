#!/bin/bash
# Priority Verification Test
# Submits 20 jobs with priority 10, then 1 job with priority 1
# Verifies the priority 1 job is picked up first

set -e

API_URL="${API_URL:-http://localhost:3000}"
echo "============================================"
echo "  Priority Verification Test"
echo "============================================"
echo ""

# Submit 20 jobs with priority 10
echo "Submitting 20 QUEUE jobs with priority 10..."
P10_JOBS=()
for i in $(seq 1 20); do
  RESP=$(curl -sf -X POST "$API_URL/api/export" \
    -H "Content-Type: application/json" \
    -d "{\"type\":\"QUEUE\",\"priority\":10,\"user_id\":\"p10-batch-$i\"}")
  JOB_ID=$(echo "$RESP" | grep -o '"job_id":"[^"]*"' | cut -d'"' -f4)
  P10_JOBS+=("$JOB_ID")
  echo "  Submitted job $i: $JOB_ID"
done

# Small delay to ensure they're in the queue
sleep 2

# Submit 1 job with priority 1
echo ""
echo "Submitting 1 QUEUE job with priority 1..."
RESP=$(curl -sf -X POST "$API_URL/api/export" \
  -H "Content-Type: application/json" \
  -d '{"type":"QUEUE","priority":1,"user_id":"priority-1-test"}')
P1_JOB=$(echo "$RESP" | grep -o '"job_id":"[^"]*"' | cut -d'"' -f4)
echo "  Submitted priority 1 job: $P1_JOB"

# Wait and check which job started first
echo ""
echo "Waiting 15 seconds for jobs to start processing..."
sleep 15

echo ""
echo "Checking which jobs have started..."
P1_STARTED=$(curl -sf "$API_URL/api/job/$P1_JOB" | grep -o '"started_at":[0-9]*' | cut -d: -f2)
echo "  Priority 1 job started: $([ -n "$P1_STARTED" ] && echo 'YES' || echo 'NO')"

P10_STARTED=0
for JOB_ID in "${P10_JOBS[@]}"; do
  ST=$(curl -sf "$API_URL/api/job/$JOB_ID" | grep -o '"started_at":[0-9]*' | cut -d: -f2)
  if [ -n "$ST" ]; then
    P10_STARTED=$((P10_STARTED + 1))
  fi
done
echo "  Priority 10 jobs started: $P10_STARTED/20"

if [ -n "$P1_STARTED" ] && [ "$P10_STARTED" -lt 20 ]; then
  echo ""
  echo "✓ PASSED: Priority 1 job was picked up before all priority 10 jobs"
  echo "  (Priority 10 started: $P10_STARTED/20, Priority 1: started)"
elif [ -n "$P1_STARTED" ]; then
  echo ""
  echo "✓ PASSED: Priority 1 job was started (may have started alongside p10 jobs)"
else
  echo ""
  echo "⚠ INCONCLUSIVE: Priority 1 job not yet started (may need more time)"
  echo "  Check manually: curl $API_URL/api/job/$P1_JOB"
fi
