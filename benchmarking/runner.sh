#!/bin/bash
# Benchmarking script for Async Job Performance Lab
# Runs the comparison benchmark and outputs results

set -e

echo "============================================"
echo "  Async Job Performance Benchmark Runner"
echo "============================================"
echo ""

# Check if API is running
echo "Checking API availability..."
for i in {1..30}; do
  if curl -sf http://localhost:3000/health > /dev/null 2>&1; then
    echo "  API is ready!"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "  ERROR: API not available after 30 attempts"
    exit 1
  fi
  echo "  Attempt $i/30 - waiting..."
  sleep 2
done

echo ""
echo "Starting benchmark..."
echo ""

# Run the benchmark
cd "$(dirname "$0")/.."
npm run benchmark

echo ""
echo "Benchmark complete!"
echo "Results:"
echo "  - output/benchmarking.json"
echo "  - benchmarking/results.json"
