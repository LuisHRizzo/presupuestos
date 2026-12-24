#!/bin/sh
set -eu

export COMPOSE_PROJECT_NAME="presupuestos-ci-${CI_JOB_ID:?Missing isolated job ID}"
export COMPOSE_FILE=compose.deploy.yml
export COMPOSE_DISABLE_ENV_FILE=1
export DOLIBARR_API_KEY='' DOLIBARR_BASE_URL='' LLM_API_KEY=''
export WEB_BIND=127.0.0.1:0
random_hex() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
export POSTGRES_PASSWORD="$(random_hex)"
export ADMIN_PASSWORD="$(random_hex)"
export JWT_SECRET="$(random_hex)"
export BACKEND_IMAGE="$COMPOSE_PROJECT_NAME-backend:test"
export FRONTEND_IMAGE="$COMPOSE_PROJECT_NAME-frontend:test"

cleanup() {
  docker compose down -v --remove-orphans
  docker image rm "$BACKEND_IMAGE" "$FRONTEND_IMAGE" || true
}
trap cleanup EXIT
docker build -f Dockerfile.backend -t "$BACKEND_IMAGE" .
docker build -f Dockerfile.frontend -t "$FRONTEND_IMAGE" .
docker compose up -d --wait --wait-timeout 210
docker compose exec -T backend node --input-type=module <<'JS'
const email = 'admin@iotek.com.ar';
const response = await fetch('http://frontend/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password: process.env.ADMIN_PASSWORD }),
});
if (!response.ok) throw new Error('Login failed ' + response.status);
const { user, token } = await response.json();
if (!token || user.email !== email || user.role !== 'ADMIN') throw new Error('Invalid admin');
console.log('Admin login through nginx verified');
JS

case "${CI_PIPELINE_SOURCE:-}:${CI_COMMIT_BRANCH:-}:${CI_COMMIT_REF_PROTECTED:-}" in
  push:develop:true) prefix=dev- ;;
  push:main:true) prefix= ;;
  *) exit 0 ;;
esac

repository="${CI_REGISTRY_IMAGE:?Enable the GitLab Container Registry for this project}"
test "$repository" = "$CI_REGISTRY/$CI_PROJECT_PATH" || {
  echo 'Registry path does not match the GitLab project' >&2
  exit 1
}
printf '%s' "${CI_REGISTRY_PASSWORD:?Missing registry credentials}" |
  docker login -u "${CI_REGISTRY_USER:?Missing registry user}" --password-stdin "$CI_REGISTRY"
version=$(sed -n 's/^  "version": "\([^"]*\)".*/\1/p' package.json)
: > release.env
test -n "$version"
for component in backend frontend; do
  tag="$repository/$component:$prefix$version-$CI_COMMIT_SHORT_SHA-$CI_PIPELINE_ID"
  docker tag "$COMPOSE_PROJECT_NAME-$component:test" "$tag"
  docker push "$tag"
  docker pull "$tag"
  digest=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$tag" | grep -F "$repository/$component@sha256:" | head -1)
  test -n "$digest"
  echo "$(echo "$component" | tr a-z A-Z)_IMAGE=$digest" >> release.env
  docker image rm "$tag"
done
