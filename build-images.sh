#!/usr/bin/env bash
# Build the six CloudA images and (optionally) load them into K3s so the cluster
# never has to pull them from an external registry.
#
# Why this matters: K3s uses containerd, not Docker. An image you build with
# Docker is NOT automatically visible to the cluster; it must be loaded into
# containerd (k3s ctr images import) or built directly with nerdctl in the
# k8s.io namespace. The manifests use `imagePullPolicy: IfNotPresent` with local
# names (clouda/<svc>:v0), so once the images are present on the node the cluster
# resolves them locally and never reaches out to the Internet — which also suits
# a sovereign / offline environment.
#
# Usage:
#   ./build-images.sh                 # build all images locally as clouda/<svc>:v0
#   ./build-images.sh --import        # build, then load them into K3s (recommended)
#   REGISTRY=reg.local:5000 ./build-images.sh --push   # build + push to a registry
#
# Engine: docker by default; set ENGINE=nerdctl to build with nerdctl.
#   On the K3s node itself, nerdctl can build straight into the cluster namespace
#   (no import step at all):
#     sudo ENGINE=nerdctl NERDCTL_NAMESPACE=k8s.io ./build-images.sh
set -euo pipefail

ENGINE="${ENGINE:-docker}"
TAG="${TAG:-v0}"
REGISTRY="${REGISTRY:-clouda}"   # default "clouda" => images named clouda/<svc>:v0
HERE="$(cd "$(dirname "$0")" && pwd)"

SERVICES=(auth-service accounts-service findings-service workload-service api-gateway)
declare -A CONTEXT
for s in "${SERVICES[@]}"; do CONTEXT[$s]="$HERE/services/$s"; done
CONTEXT[frontend]="$HERE/frontend"
ALL=("${SERVICES[@]}" frontend)

# nerdctl can target the k8s.io containerd namespace so the build lands where the
# cluster looks — no separate import needed.
NS_ARGS=()
NERDCTL_NS="${NERDCTL_NAMESPACE:-}"
if [[ "$ENGINE" == "nerdctl" && -n "$NERDCTL_NS" ]]; then NS_ARGS=(--namespace "$NERDCTL_NS"); fi

echo ">> Building ${#ALL[@]} images with $ENGINE at tag :$TAG (prefix: $REGISTRY)"
IMAGES=()
for s in "${ALL[@]}"; do
  img="${REGISTRY}/${s}:${TAG}"
  echo "   - $img  (context: ${CONTEXT[$s]})"
  "$ENGINE" "${NS_ARGS[@]}" build -t "$img" "${CONTEXT[$s]}"
  IMAGES+=("$img")
done
echo ">> Built: ${IMAGES[*]}"

# --import : make the images available to the K3s cluster (containerd)
if [[ "${1:-}" == "--import" ]]; then
  if [[ "$ENGINE" == "nerdctl" && "$NERDCTL_NS" == "k8s.io" ]]; then
    echo ">> nerdctl built directly into the k8s.io namespace; nothing to import."
  else
    TAR="$(mktemp -t clouda-images-XXXX.tar)"
    echo ">> Saving images to $TAR"
    "$ENGINE" save "${IMAGES[@]}" -o "$TAR"
    echo ">> Importing into K3s containerd (needs sudo)"
    sudo k3s ctr images import "$TAR"
    rm -f "$TAR"
    echo ">> Imported. On a MULTI-node cluster, repeat this import on EVERY node,"
    echo "   or use a registry (--push) instead."
  fi
fi

# --push : push to the registry named in $REGISTRY (must be a real registry host)
if [[ "${1:-}" == "--push" ]]; then
  echo ">> Pushing images to $REGISTRY"
  for img in "${IMAGES[@]}"; do "$ENGINE" "${NS_ARGS[@]}" push "$img"; done
  echo ">> NOTE: update the image: refs in k8s/*.yaml if REGISTRY is a real host."
fi
