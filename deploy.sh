#!/usr/bin/env bash
# Deploy the CloudA stack to a K3s cluster in dependency order.
# The default manifests use local images named clouda/<service>:v0.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
TAG="${TAG:-v0}"
SKIP_IMAGE_PREFLIGHT="${SKIP_IMAGE_PREFLIGHT:-0}"
REQUIRED_IMAGES=(
  "clouda/auth-service:${TAG}"
  "clouda/accounts-service:${TAG}"
  "clouda/findings-service:${TAG}"
  "clouda/workload-service:${TAG}"
  "clouda/api-gateway:${TAG}"
  "clouda/frontend:${TAG}"
)

if command -v k3s >/dev/null 2>&1 && [[ "$SKIP_IMAGE_PREFLIGHT" != "1" ]]; then
  echo ">> Checking local K3s image availability"
  missing=()
  for image in "${REQUIRED_IMAGES[@]}"; do
    if ! sudo k3s ctr images ls 2>/dev/null | awk '{print $1}' | grep -qx "$image"; then
      missing+=("$image")
    fi
  done
  if (( ${#missing[@]} > 0 )); then
    echo "!! The following images are missing from K3s containerd:"
    printf '   - %s\n' "${missing[@]}"
    echo
    echo "Run this first on the K3s node:"
    echo "   ./build-images.sh --import"
    echo
    echo "If you intentionally edited the manifests to use a remote registry, run:"
    echo "   SKIP_IMAGE_PREFLIGHT=1 ./deploy.sh"
    exit 1
  fi
fi

echo ">> Applying namespace + secret"
kubectl apply -f "$HERE/k8s/00-namespace.yaml"

echo ">> Applying databases"
kubectl apply -f "$HERE/k8s/10-db-auth-db.yaml"
kubectl apply -f "$HERE/k8s/10-db-accounts-db.yaml"
kubectl apply -f "$HERE/k8s/10-db-findings-db.yaml"

echo ">> Waiting for databases to be ready"
for db in auth-db accounts-db findings-db; do kubectl -n clouda rollout status deploy/"$db" --timeout=180s; done

echo ">> Applying services + gateway + frontend"
kubectl apply -f "$HERE/k8s/20-auth-service.yaml"
kubectl apply -f "$HERE/k8s/20-accounts-service.yaml"
kubectl apply -f "$HERE/k8s/20-findings-service.yaml"
kubectl apply -f "$HERE/k8s/20-workload-service.yaml"
kubectl apply -f "$HERE/k8s/30-api-gateway.yaml"
kubectl apply -f "$HERE/k8s/40-frontend-ingress.yaml"

echo ">> Waiting for app rollouts"
for d in auth-service accounts-service findings-service workload-service api-gateway frontend; do kubectl -n clouda rollout status deploy/"$d" --timeout=180s; done

echo
echo ">> Deployment complete. Pods:"
kubectl -n clouda get pods -o wide
echo
echo ">> Reach the UI by mapping clouda.local to a node IP, e.g. in /etc/hosts:"
echo "     <node-ip>  clouda.local"
echo "   then open http://clouda.local"
echo
echo ">> Default lab login: admin@ancs.gov.tn / password123"
echo ">> Or without ingress, port-forward the frontend:"
echo "     kubectl -n clouda port-forward svc/frontend 8080:80"
