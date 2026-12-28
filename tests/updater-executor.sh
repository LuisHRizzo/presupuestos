#!/usr/bin/env bash
set -euo pipefail

tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export UPDATER_STATE_DIR="$tmp/state" UPDATER_DEPLOY_DIR="$tmp/deploy"
export UPDATER_STORE_LIB="$PWD/ops/updater/lib/updaterStore.mjs"
export UPDATER_SCRIPT="$tmp/actualizar.sh" GITLAB_TOKEN_FILE="$tmp/token"
export FIXTURE="$tmp" PATH="$tmp/bin:$PATH"
mkdir -p "$tmp/bin" "$tmp/deploy" "$tmp/state/agent/inbox"
cp ops/updater/actualizar.sh "$UPDATER_SCRIPT"
chmod 700 "$UPDATER_SCRIPT"
echo fixture > "$GITLAB_TOKEN_FILE"
chmod 600 "$GITLAB_TOKEN_FILE"
for file in compose.deploy.yml compose.logging.yml compose.updater.yml .env; do
  echo fixture > "$tmp/deploy/$file"
done

for svc in backend frontend; do
  printf '%s_IMAGE=gitregistry.01lab.org:9001/iotek/presupuestos/%s@sha256:%064d\n' "${svc^^}" "$svc" 1
done > "$tmp/deploy/release.env"
sed 's/1$/2/' "$tmp/deploy/release.env" > "$tmp/latest"

cat > "$tmp/bin/curl" <<'MOCK'
#!/usr/bin/env bash
set -eu
case "$*" in
  *content_type*) echo application/json; exit ;;
  */api/auth/me*) echo 401; exit ;;
  *:3000/*) echo 200; exit ;;
esac
cat >/dev/null
while [[ "$1" != --output ]]; do shift; done
case "$*" in
  *pipelines\?*) echo '[{"id":12,"sha":"abcd1234","ref":"develop","status":"success"}]' > "$2" ;;
  */pipelines/12/jobs*) echo '[{"name":"images","id":34,"status":"success","commit":{"id":"abcd1234"}}]' > "$2" ;;
  */jobs/34/artifacts*) touch "$2" ;;
  *) exit 1 ;;
esac
echo 200
MOCK

cat > "$tmp/bin/unzip" <<'MOCK'
#!/usr/bin/env bash
if [[ $3 == release.env ]]; then cat "$FIXTURE/latest"; else cat compose.deploy.yml; fi
MOCK

cat > "$tmp/bin/docker" <<'MOCK'
#!/usr/bin/env bash
case "$*" in
  *RepoDigests*) echo "${!#}" ;;
  *State.Health*) echo healthy ;;
  *inspect*) echo mockID ;;
  *" ps -q "*) echo container ;;
  *pg_dump*) echo data ;;
  *pg_restore*) cat >/dev/null ;;
  *" up -d "*) echo applied >> "$FIXTURE/events" ;;
esac
MOCK
printf '%s\n' '#!/usr/bin/env bash' 'exec "$@"' > "$tmp/bin/sudo"
chmod 700 "$tmp"/bin/*

request() {
  node --input-type=module - "$1" <<'JS'
const {createUpdaterStore} = await import(process.env.UPDATER_STORE_LIB);
const store = createUpdaterStore({stateDir: process.env.UPDATER_STATE_DIR});
const requestedBy = {id: 1};
const result = process.argv[2] === 'check'
  ? store.createCheckJob({requestedBy})
  : store.createApplyJob({requestedBy, candidateId:store.getStatus().availableCandidate.candidateId,
      idempotencyKey:crypto.randomUUID()});
if(result.status !== 202) throw Error(JSON.stringify(result));
console.log(result.job.jobId);
JS
}

run_job() {
  local id rc=0
  id=$(request "$1")
  bash ops/updater/executor.sh || rc=$?
  node --input-type=module - "$id" "$1" "$2" "$rc" <<'JS'
import assert from 'node:assert/strict';
const {createUpdaterStore} = await import(process.env.UPDATER_STORE_LIB);
const store = createUpdaterStore({stateDir:process.env.UPDATER_STATE_DIR});
const [id, action, expected, rc] = process.argv.slice(2);
const job = store.getJob(id);
assert.equal(job.action, action);
assert.equal(job.status, expected, job.message);
assert.equal(store.loadPublicStatus().activeJobId, null);
assert.equal(rc === '0', expected === 'SUCCEEDED');
console.log(action, expected, job.message);
JS
}

UPDATER_SCRIPT=/bin/false run_job check FAILED
run_job check SUCCEEDED
sed -i 's/2$/3/' "$tmp"/state/exec/candidates/*/release.env
run_job apply FAILED
run_job check SUCCEEDED
sed -i 's/2$/4/' "$tmp/latest"
run_job apply FAILED
test ! -e "$tmp/events"
run_job check SUCCEEDED
run_job apply SUCCEEDED
cmp "$tmp/latest" "$tmp/deploy/release.env"
test "$(wc -l < "$tmp/events")" -eq 1
test ! -e "$tmp/deploy/.actualizar.pendiente"
run_job check SUCCEEDED
grep -q UP_TO_DATE "$tmp/state/public/status.json"
