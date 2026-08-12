#!/usr/bin/env bash
# Quick post-deployment checks for the CloudA K3s baseline.
set -euo pipefail
NAMESPACE="${NAMESPACE:-clouda}"

echo ">> Pods"
kubectl -n "$NAMESPACE" get pods -o wide

echo
echo ">> Services"
kubectl -n "$NAMESPACE" get svc

echo
echo ">> Rollout status"
for d in auth-db accounts-db findings-db auth-service accounts-service findings-service workload-service api-gateway frontend; do
  kubectl -n "$NAMESPACE" rollout status deploy/"$d" --timeout=60s
done

echo
echo ">> Local image references used by pods"
kubectl -n "$NAMESPACE" get pods -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{range .spec.containers[*]}{.image}{" "}{end}{"\n"}{end}'

echo
echo ">> If a pod is ImagePullBackOff, rebuild/import images with: ./build-images.sh --import"
