#!/usr/bin/env bash
set -euo pipefail
umask 027

STATE_DIR="${UPDATER_STATE_DIR:-/var/lib/presupuestos-updater}"
DEPLOY_DIR="${UPDATER_DEPLOY_DIR:-/opt/iotek/presupuestos}"
ACTUALIZAR_BIN="${UPDATER_SCRIPT:-/usr/local/lib/presupuestos-updater/actualizar.sh}"
PENDING_FILE="$STATE_DIR/requests/pending.json"

[[ -s "$PENDING_FILE" ]] || { echo "No hay solicitud pendiente." >&2; exit 0; }

readarray -t REQ_FIELDS < <(node --input-type=module -e '
import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
if (!/^[a-f0-9]{16,64}$/.test(String(d.jobId || ""))) process.exit(2);
if (d.action !== "check" && d.action !== "apply") process.exit(3);
if (d.action === "apply" && !/^[a-f0-9]{16,64}$/.test(String(d.candidateId || ""))) process.exit(4);
console.log(d.jobId);
console.log(d.action);
console.log(d.candidateId || "");
' "$PENDING_FILE")

JOB_ID="${REQ_FIELDS[0]}"
ACTION="${REQ_FIELDS[1]}"
CANDIDATE_ID="${REQ_FIELDS[2]}"
JOB_FILE="$STATE_DIR/jobs/$JOB_ID.json"
STATE_FILE="$STATE_DIR/state.json"

rm -f "$PENDING_FILE"

export PRESUPUESTOS_DEPLOY_DIR="$DEPLOY_DIR"
export GITLAB_TOKEN_FILE="${GITLAB_TOKEN_FILE:-/etc/presupuestos-updater/gitlab.token}"
export DOCKER_CONFIG="${DOCKER_CONFIG:-/etc/presupuestos-updater/docker}"

update_job_stage() {
  local status=$1 stage=$2 msg=$3
  node --input-type=module -e '
import fs from "node:fs";
import { atomicWriteJson, readJsonSafe } from "/usr/local/lib/presupuestos-updater/lib/updaterStore.mjs";
const [jobFile, status, stage, msg] = process.argv.slice(1);
const job = readJsonSafe(jobFile);
if (!job) process.exit(1);
const now = new Date().toISOString();
job.status = status;
job.stage = stage;
job.message = msg;
job.updatedAt = now;
if (status === "SUCCEEDED" || status === "FAILED") job.finishedAt = now;
atomicWriteJson(jobFile, job);
' "$JOB_FILE" "$status" "$stage" "$msg"
}

if [[ "$ACTION" == "check" ]]; then
  update_job_stage "RUNNING" "CHECKING" "Consultando última versión de develop en GitLab..."
  CHECK_DIR="$STATE_DIR/staged/$JOB_ID"
  OUT_JSON="$STATE_DIR/staged/$JOB_ID-result.json"
  mkdir -p "$CHECK_DIR"
  if "$ACTUALIZAR_BIN" --check-json "$OUT_JSON" "$CHECK_DIR"; then
    node --input-type=module -e '
import fs from "node:fs";
import { createUpdaterStore, atomicWriteJson } from "/usr/local/lib/presupuestos-updater/lib/updaterStore.mjs";
const [stateDir, jobFile, outJson, checkDir] = process.argv.slice(1);
const store = createUpdaterStore({ stateDir });
const job = JSON.parse(fs.readFileSync(jobFile, "utf8"));
const res = JSON.parse(fs.readFileSync(outJson, "utf8"));
const state = store.loadState();
const now = new Date().toISOString();

state.installedVersion = res.installedVersion;
state.lastCheckedAt = now;
state.activeJobId = null;

let candidate = null;
if (res.hasChanges) {
  candidate = store.registerCandidateFromCheck({
    backendImage: res.candidate.backendImage,
    frontendImage: res.candidate.frontendImage,
    commitShort: res.candidate.commitShort || null,
    pipelineId: res.candidate.pipelineId || null,
    hasChanges: true,
    requestedById: job.requestedBy?.id || null,
    candidateDir: checkDir,
  });
  state.availableCandidate = {
    candidateId: candidate.candidateId,
    label: candidate.label,
    commitShort: candidate.commitShort,
    pipelineId: candidate.pipelineId,
    backendDigestShort: candidate.backendDigestShort,
    frontendDigestShort: candidate.frontendDigestShort,
    expiresAt: candidate.expiresAt,
    hasChanges: true,
  };
  job.candidateId = candidate.candidateId;
  job.targetVersion = candidate.label;
  job.message = `Nueva versión disponible: ${candidate.label}`;
} else {
  state.availableCandidate = null;
  fs.rmSync(checkDir, { recursive: true, force: true });
  job.message = "Desarrollo ya está actualizado con la última versión de develop.";
}

job.status = "SUCCEEDED";
job.stage = "COMPLETED";
job.updatedAt = now;
job.finishedAt = now;
state.lastResult = { status: "SUCCEEDED", action: "check", message: job.message, at: now };
atomicWriteJson(jobFile, job);
store.saveState(state);
' "$STATE_DIR" "$JOB_FILE" "$OUT_JSON" "$CHECK_DIR"
    rm -f "$OUT_JSON"
  else
    update_job_stage "FAILED" "FAILED" "No se pudo consultar la actualización en GitLab o Docker."
    node --input-type=module -e '
import { createUpdaterStore } from "/usr/local/lib/presupuestos-updater/lib/updaterStore.mjs";
const store = createUpdaterStore({ stateDir: process.argv[1] });
const st = store.loadState();
st.activeJobId = null;
st.lastResult = { status: "FAILED", action: "check", message: "Error al consultar actualizaciones.", at: new Date().toISOString() };
store.saveState(st);
' "$STATE_DIR"
    rm -rf "$CHECK_DIR" "$OUT_JSON"
    exit 1
  fi
elif [[ "$ACTION" == "apply" ]]; then
  CANDIDATE_JSON="$STATE_DIR/candidates/$CANDIDATE_ID.json"
  STAGE_FILE="$STATE_DIR/staged/$JOB_ID-stage.txt"
  RESULT_JSON="$STATE_DIR/staged/$JOB_ID-apply.json"
  CAND_DIR=$(node --input-type=module -e '
import fs from "node:fs";
const c = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
console.log(c.candidateDir || "");
' "$CANDIDATE_JSON")

  update_job_stage "RUNNING" "PULLING" "Descargando imágenes Docker verificadas..."

  (
    while [[ ! -f "$RESULT_JSON" ]]; do
      if [[ -f "$STAGE_FILE" ]]; then
        st_line=$(cat "$STAGE_FILE" 2>/dev/null || true)
        if [[ -n "$st_line" ]]; then
          st_code="${st_line%%|*}"
          st_msg="${st_line#*|}"
          update_job_stage "RUNNING" "$st_code" "$st_msg" || true
        fi
      fi
      sleep 2
    done
  ) &
  STAGE_WATCH_PID=$!

  set +e
  "$ACTUALIZAR_BIN" --apply-candidate "$CAND_DIR" "$STAGE_FILE" "$RESULT_JSON"
  APPLY_RC=$?
  set -e

  kill "$STAGE_WATCH_PID" 2>/dev/null || true
  wait "$STAGE_WATCH_PID" 2>/dev/null || true

  node --input-type=module -e '
import fs from "node:fs";
import { createUpdaterStore, atomicWriteJson, readJsonSafe } from "/usr/local/lib/presupuestos-updater/lib/updaterStore.mjs";
const [stateDir, jobFile, resultJson, rcStr] = process.argv.slice(1);
const rc = Number(rcStr);
const store = createUpdaterStore({ stateDir });
const job = JSON.parse(fs.readFileSync(jobFile, "utf8"));
const res = readJsonSafe(resultJson, {});
const state = store.loadState();
const now = new Date().toISOString();

state.activeJobId = null;
if (rc === 0 && res.ok) {
  job.status = "SUCCEEDED";
  job.stage = "COMPLETED";
  job.message = res.message || "Actualización completada y verificada.";
  job.backupDir = res.backupDir || null;
  state.installedVersion = res.installedVersion || state.installedVersion;
  state.availableCandidate = null;
  state.lastResult = { status: "SUCCEEDED", action: "apply", message: job.message, at: now, backupDir: job.backupDir };
} else {
  job.status = "FAILED";
  job.stage = "FAILED";
  job.message = res.message || "Falló la actualización. Revisá el estado por SSH.";
  job.backupDir = res.backupDir || null;
  state.lastResult = { status: "FAILED", action: "apply", message: job.message, at: now, backupDir: job.backupDir };
}
job.updatedAt = now;
job.finishedAt = now;
atomicWriteJson(jobFile, job);
store.saveState(state);
' "$STATE_DIR" "$JOB_FILE" "$RESULT_JSON" "$APPLY_RC"

  rm -f "$STAGE_FILE" "$RESULT_JSON"
  exit "$APPLY_RC"
fi
