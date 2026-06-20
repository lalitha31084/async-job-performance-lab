#!/bin/bash

set -e

echo "========== Health Check Script =========="
echo "Checking Docker services..."

# Check API health
echo -n "Checking API health... "
for i in {1..30}; do
  if curl -s http://localhost:3000/health > /dev/null 2>&1; then
    echo "✓ OK"
    break
  fi
  if [ $i -eq 30 ]; then
    echo "✗ FAILED"
    exit 1
  fi
  echo -n "."
  sleep 1
done

# Check database connection
echo -n "Checking Database... "
docker-compose exec -T postgres pg_isready -U postgres > /dev/null 2>&1 && echo "✓ OK" || echo "✗ FAILED"

# Check Redis connection
echo -n "Checking Redis... "
docker-compose exec -T redis redis-cli ping > /dev/null 2>&1 && echo "✓ OK" || echo "✗ FAILED"

# Check services status
echo ""
echo "Service Status:"
docker-compose ps

echo ""
echo "========== Health Check Complete =========="
