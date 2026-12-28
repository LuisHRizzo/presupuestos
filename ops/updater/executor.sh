#!/usr/bin/env bash
set -euo pipefail
umask 027

STATE_DIR="${UPDATER_STATE_DIR:-/var/lib/presupuestos-updater}"
DEPLOY_DIR="${UPDATER_DEPLOY_DIR:-/opt/iotek/presupuestos}"
ACTUALIZAR_BIN="${UPDATER_SCRIPT:-/usr/local/lib/presupuestos-updater/actualizar.sh}"
STORE_LIB="${UPDATER_STORE_LIB:-/usr/local/lib/presupuestos-updater/lib/updaterStore.mjs}"

INBOX_DIR="$STATE_DIR/agent/inbox"
EXEC_DIR="$STATE_DIR/exec"
CLAIMED_DIR="$EXEC_DIR/claimed"
CANDIDATES_DIR="$EXEC_DIR/candidates"
STAGED_DIR="$EXEC_DIR/staged"
PUBLIC_DIR="$STATE_DIR/public"

mkdir -p "$CLAIMED_DIR" "$CANDIDATES_DIR" "$STAGED_DIR" "$PUBLIC_DIR/jobs"
chmod 0700 "$EXEC_DIR" "$CLAIMED_DIR" "$CANDIDATES_DIR" "$STAGED_DIR"

PUBLIC_GID=$(id -g presupuestos-updater 2>/dev/null || echo "")
if [[ -n "$PUBLIC_GID" ]] && [[ ${EUID:-$(id -u)} -eq 0 ]]; then
  chown 0:"$PUBLIC_GID" "$PUBLIC_DIR" "$PUBLIC_DIR/jobs"
fi
chmod 0750 "$PUBLIC_DIR" "$PUBLIC_DIR/jobs"

export PRESUPUESTOS_DEPLOY_DIR="$DEPLOY_DIR"
export GITLAB_TOKEN_FILE="${GITLAB_TOKEN_FILE:-/etc/presupuestos-updater/gitlab.token}"
export DOCKER_CONFIG="${DOCKER_CONFIG:-/etc/presupuestos-updater/docker}"

CURRENT_JOB_ID=""
CURRENT_ACTION=""
CURRENT_STAGE="QUEUED"

publish_job_stage() {
  local job_id=$1 action=$2 status=$3 stage=$4 msg=$5 prev=${6:-} target=${7:-} cand_id=${8:-} audit_id=${9:-}
  CURRENT_STAGE="$stage"
  node --input-type=module -e '
const { createUpdaterStore, readJsonStrict } = await import(process.argv[1]);
const [stateDir, pubGidRaw, jobId, action, status, stage, msg, prev, target, candId, auditId] = process.argv.slice(2);
const publicGid = pubGidRaw ? Number(pubGidRaw) : null;
const store = createUpdaterStore({ stateDir, publicGid });
const existing = readJsonStrict(`${store.publicJobsDir}/${jobId}.json`, null);
const now = new Date().toISOString();
const job = {
  jobId,
  auditId: auditId || existing?.auditId || jobId,
  action,
  status,
  stage,
  message: msg,
  previousVersion: prev || existing?.previousVersion || null,
  targetVersion: target || existing?.targetVersion || null,
  candidateId: candId || existing?.candidateId || null,
  createdAt: existing?.createdAt || now,
  updatedAt: now,
  finishedAt: ["SUCCEEDED", "FAILED", "NEEDS_REVIEW"].includes(status) ? now : null,
};
store.savePublicJob(job);
const st = store.loadPublicStatus();
st.lastJobId = jobId;
st.activeJobId = ["QUEUED", "RUNNING"].includes(status) ? jobId : null;
if (status === "NEEDS_REVIEW") st.stateCode = "NEEDS_REVIEW";
store.savePublicStatus(st);
' "$STORE_LIB" "$STATE_DIR" "$PUBLIC_GID" "$job_id" "$action" "$status" "$stage" "$msg" "$prev" "$target" "$cand_id" "$audit_id"
}

on_unexpected_exit() {
  local rc=$?
  if [[ $rc -ne 0 && -n "$CURRENT_JOB_ID" ]]; then
    local final_status="FAILED"
    local final_msg="La operación se interrumpió inesperadamente."
    if [[ -f "$DEPLOY_DIR/.actualizar.pendiente" || "$CURRENT_STAGE" == "APPLYING" || "$CURRENT_STAGE" == "VERIFYING" ]]; then
      final_status="NEEDS_REVIEW"
      final_msg="La actualización se interrumpió durante el despliegue. Requiere revisión por SSH."
    fi
    publish_job_stage "$CURRENT_JOB_ID" "$CURRENT_ACTION" "$final_status" "FAILED" "$final_msg" || true
  fi
}
trap on_unexpected_exit EXIT

process_request() {
  local claimed_file=$1
  [[ -f "$claimed_file" && ! -L "$claimed_file" ]] || return 0

  local fields
  fields=$(node --input-type=module -e '
import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
if (typeof d.jobId !== "string" || !/^[a-f0-9]{16,64}$/.test(d.jobId)) process.exit(2);
if (d.action !== "check" && d.action !== "apply") process.exit(3);
if (!Number.isSafeInteger(d.requestedById) || d.requestedById <= 0) process.exit(4);
if (d.action === "apply" && (typeof d.candidateId !== "string" || !/^[a-f0-9]{16,64}$/.test(d.candidateId))) process.exit(5);
if (d.auditId && !/^[a-zA-Z0-9_-]{1,128}$/.test(d.auditId)) process.exit(6);
console.log(d.jobId);
console.log(d.action);
console.log(d.action === "apply" ? d.candidateId : "");
console.log(String(d.requestedById));
console.log(String(d.auditId || d.jobId));
' "$claimed_file") || return 1
  local -a FIELDS
  readarray -t FIELDS <<< "$fields"

  local job_id="${FIELDS[0]}" action="${FIELDS[1]}" cand_id="${FIELDS[2]}" req_uid="${FIELDS[3]}" audit_id="${FIELDS[4]}"
  CURRENT_JOB_ID="$job_id"
  CURRENT_ACTION="$action"
  CURRENT_STAGE=QUEUED

  if [[ "$action" == "check" ]]; then
    publish_job_stage "$job_id" "check" "RUNNING" "CHECKING" "Consultando última versión de develop en GitLab..." "" "" "" "$audit_id"
    local work_dir="$STAGED_DIR/$job_id"
    local out_json="$STAGED_DIR/$job_id-check.json"
    mkdir -p "$work_dir"
    chmod 0700 "$work_dir"

    if "$ACTUALIZAR_BIN" --check-json "$out_json" "$work_dir"; then
      node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
const { createUpdaterStore, readJsonStrict } = await import(process.argv[1]);
const [stateDir, pubGidRaw, jobId, outJson, workDir, reqUidStr, auditId] = process.argv.slice(2);
const publicGid = pubGidRaw ? Number(pubGidRaw) : null;
const store = createUpdaterStore({ stateDir, publicGid });
const res = JSON.parse(fs.readFileSync(outJson, "utf8"));
const st = store.loadPublicStatus();
const now = new Date().toISOString();

st.installedVersion = res.installedVersion;
st.lastCheckedAt = now;
st.activeJobId = null;
st.lastJobId = jobId;

let jobMsg = "Desarrollo ya está actualizado con la última versión de develop.";
let targetVersion = null;
let candidateId = null;

if (res.stateCode === "NEEDS_REVIEW") {
  st.stateCode = "NEEDS_REVIEW";
  st.availableCandidate = null;
  jobMsg = res.message || "Hay una actualización pendiente de revisión por SSH.";
} else if (res.hasChanges) {
  const cand = store.registerExecCandidate({
    backendImage: res.candidate.backendImage,
    frontendImage: res.candidate.frontendImage,
    commitSha: res.candidate.commitSha,
    commitShort: res.candidate.commitShort,
    pipelineId: res.candidate.pipelineId,
    imagesJobId: res.candidate.imagesJobId,
    composeSha256: res.composeSha256,
    installedAtCheck: res.installedVersion,
    requestedById: Number(reqUidStr),
  });
  const destDir = path.join(store.execCandidatesDir, cand.candidateId);
  fs.renameSync(path.join(workDir, "release.env"), path.join(destDir, "release.env"));
  fs.renameSync(path.join(workDir, "compose.deploy.yml"), path.join(destDir, "compose.deploy.yml"));
  fs.renameSync(path.join(workDir, "meta.json"), path.join(destDir, "meta.json"));
  fs.chmodSync(path.join(destDir, "release.env"), 0o600);
  fs.chmodSync(path.join(destDir, "compose.deploy.yml"), 0o600);

  st.stateCode = "UPDATE_AVAILABLE";
  st.availableCandidate = {
    candidateId: cand.candidateId,
    label: cand.label,
    commitShort: cand.commitShort,
    pipelineId: cand.pipelineId,
    backendDigestShort: cand.backendDigestShort,
    frontendDigestShort: cand.frontendDigestShort,
    expiresAt: cand.expiresAt,
    requestedById: cand.requestedById,
    hasChanges: true,
  };
  candidateId = cand.candidateId;
  targetVersion = cand.label;
  jobMsg = `Nueva versión disponible: ${cand.label}`;
} else {
  st.stateCode = "UP_TO_DATE";
  st.availableCandidate = null;
}

const existingJob = readJsonStrict(`${store.publicJobsDir}/${jobId}.json`, {});
const finalStatus = res.stateCode === "NEEDS_REVIEW" ? "NEEDS_REVIEW" : "SUCCEEDED";
const job = {
  ...existingJob,
  jobId,
  auditId,
  action: "check",
  status: finalStatus,
  stage: finalStatus === "NEEDS_REVIEW" ? "FAILED" : "COMPLETED",
  message: jobMsg,
  previousVersion: res.installedVersion?.label || null,
  targetVersion,
  candidateId,
  updatedAt: now,
  finishedAt: now,
};
st.lastResult = { status: finalStatus, action: "check", message: jobMsg, at: now };
store.savePublicJob(job);
store.savePublicStatus(st);
' "$STORE_LIB" "$STATE_DIR" "$PUBLIC_GID" "$job_id" "$out_json" "$work_dir" "$req_uid" "$audit_id"
      rm -rf "$work_dir" "$out_json"
    else
      publish_job_stage "$job_id" "check" "FAILED" "FAILED" "No se pudo consultar la actualización en GitLab o Docker." "" "" "" "$audit_id"
      node --input-type=module -e '
const { createUpdaterStore } = await import(process.argv[1]);
const store = createUpdaterStore({ stateDir: process.argv[2], publicGid: process.argv[3] ? Number(process.argv[3]) : null });
const st = store.loadPublicStatus();
st.activeJobId = null;
st.lastResult = { status: "FAILED", action: "check", message: "Error al consultar actualizaciones.", at: new Date().toISOString() };
store.savePublicStatus(st);
' "$STORE_LIB" "$STATE_DIR" "$PUBLIC_GID"
      rm -rf "$work_dir" "$out_json"
      CURRENT_JOB_ID=""
      return 1
    fi
  elif [[ "$action" == "apply" ]]; then
    local cand_dir="$CANDIDATES_DIR/$cand_id"
    local record_file="$cand_dir/record.json"
    local stage_file="$STAGED_DIR/$job_id-stage.txt"
    local result_json="$STAGED_DIR/$job_id-apply.json"

    exec 9>>"$DEPLOY_DIR/.actualizar.lock"
    if ! flock -n 9; then
      publish_job_stage "$job_id" "apply" "FAILED" "FAILED" "Hay una operación en curso." "" "" "$cand_id" "$audit_id"
      CURRENT_JOB_ID=""
      return 1
    fi
    if [[ ! -f "$record_file" || -L "$record_file" || -L "$cand_dir" ]]; then
      publish_job_stage "$job_id" "apply" "FAILED" "FAILED" "El candidato de actualización no existe o expiró." "" "" "$cand_id" "$audit_id"
      CURRENT_JOB_ID=""
      return 1
    fi

    local validation_err
    validation_err=$(node --input-type=module -e '
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
const { createUpdaterStore, atomicWriteJson, readJsonStrict, validateReleaseEnvContent } = await import(process.argv[1]);
const [stateDir, pubGidRaw, recordPath, reqUidStr, deployDir, candId] = process.argv.slice(2);
const publicGid = pubGidRaw ? Number(pubGidRaw) : null;
const store = createUpdaterStore({ stateDir, publicGid });
const rec = readJsonStrict(recordPath, null);
const st = store.loadPublicStatus();
if (!rec || rec.candidateId !== candId || rec.branch !== "develop" || rec.environment !== "DEV" ||
    !Number.isFinite(Date.parse(rec.expiresAt)) || !rec.installedAtCheck || !rec.composeSha256) {
  console.log("Registro de candidato inválido."); process.exit(0);
}
function matches(dir, expected) {
  const file = path.join(dir, "release.env");
  if (!fs.lstatSync(file).isFile()) return false;
  const pair = validateReleaseEnvContent(fs.readFileSync(file, "utf8"));
  return pair.ok && pair.backendImage === expected.backendImage && pair.frontendImage === expected.frontendImage;
}
const meta = readJsonStrict(path.join(path.dirname(recordPath), "meta.json"), null);
if (!meta || meta.pipelineId !== rec.pipelineId || meta.imagesJobId !== rec.imagesJobId ||
    meta.commitSha !== rec.commitSha || !matches(path.dirname(recordPath), rec)) {
  console.log("Las imágenes no coinciden con la versión confirmada."); process.exit(0);
}
if (rec.consumedAt) { console.log("El candidato ya fue consumido."); process.exit(0); }
if (Date.now() > Date.parse(rec.expiresAt)) { console.log("El candidato expiró."); process.exit(0); }
if (Number(rec.requestedById) !== Number(reqUidStr)) { console.log("El candidato pertenece a otro administrador."); process.exit(0); }
if (st.availableCandidate?.candidateId !== candId) { console.log("Cambió el candidato activo."); process.exit(0); }
const composeCur = crypto.createHash("sha256").update(fs.readFileSync(`${deployDir}/compose.deploy.yml`)).digest("hex");
if (rec.composeSha256 && composeCur !== rec.composeSha256) { console.log("Cambió compose.deploy.yml desde la consulta."); process.exit(0); }
if (!matches(deployDir, rec.installedAtCheck) || fs.existsSync(path.join(deployDir, ".actualizar.pendiente"))) {
  console.log("La versión instalada cambió desde la consulta.");
  process.exit(0);
}
rec.consumedAt = new Date().toISOString();
atomicWriteJson(recordPath, rec, { mode: 0o600 });
console.log("OK");
' "$STORE_LIB" "$STATE_DIR" "$PUBLIC_GID" "$record_file" "$req_uid" "$DEPLOY_DIR" "$cand_id")

    if [[ "$validation_err" != "OK" ]]; then
      publish_job_stage "$job_id" "apply" "FAILED" "FAILED" "$validation_err" "" "" "$cand_id" "$audit_id"
      CURRENT_JOB_ID=""
      return 1
    fi

    publish_job_stage "$job_id" "apply" "RUNNING" "PULLING" "Descargando imágenes Docker verificadas..." "" "" "$cand_id" "$audit_id"

    (
      while [[ ! -f "$result_json" ]]; do
        if [[ -f "$stage_file" ]]; then
          st_line=$(cat "$stage_file" 2>/dev/null || true)
          if [[ -n "$st_line" ]]; then
            publish_job_stage "$job_id" "apply" "RUNNING" "${st_line%%|*}" "${st_line#*|}" "" "" "$cand_id" "$audit_id" || true
          fi
        fi
        sleep 2
      done
    ) 9>&- &
    local watch_pid=$!

    set +e
    "$ACTUALIZAR_BIN" --apply-candidate "$cand_dir" "$stage_file" "$result_json"
    local apply_rc=$?
    set -e

    kill "$watch_pid" 2>/dev/null || true
    wait "$watch_pid" 2>/dev/null || true

    node --input-type=module -e '
const { createUpdaterStore, readJsonStrict } = await import(process.argv[1]);
const [stateDir, pubGidRaw, jobId, resultJson, rcStr, auditId, candId] = process.argv.slice(2);
const rc = Number(rcStr);
const publicGid = pubGidRaw ? Number(pubGidRaw) : null;
const store = createUpdaterStore({ stateDir, publicGid });
const res = readJsonStrict(resultJson, {}) || {};
const existingJob = readJsonStrict(`${store.publicJobsDir}/${jobId}.json`, {});
const st = store.loadPublicStatus();
const now = new Date().toISOString();

st.activeJobId = null;
st.lastJobId = jobId;
let finalStatus = "FAILED";
if (rc === 0 && res.ok) {
  finalStatus = "SUCCEEDED";
  st.stateCode = "UP_TO_DATE";
  st.installedVersion = res.installedVersion || st.installedVersion;
  st.availableCandidate = null;
} else if (res.needsReview) {
  finalStatus = "NEEDS_REVIEW";
  st.stateCode = "NEEDS_REVIEW";
}

const msg = res.message || (finalStatus === "SUCCEEDED" ? "Actualización completada y verificada." : "Falló la actualización. Revisá el estado por SSH.");
const job = {
  ...existingJob,
  jobId,
  auditId,
  action: "apply",
  status: finalStatus,
  stage: finalStatus === "SUCCEEDED" ? "COMPLETED" : "FAILED",
  message: msg,
  candidateId: candId,
  updatedAt: now,
  finishedAt: now,
};
st.lastResult = { status: finalStatus, action: "apply", message: msg, at: now };
store.savePublicJob(job);
store.savePublicStatus(st);
' "$STORE_LIB" "$STATE_DIR" "$PUBLIC_GID" "$job_id" "$result_json" "$apply_rc" "$audit_id" "$cand_id"

    rm -f "$stage_file" "$result_json"
    if [[ $apply_rc -eq 0 ]]; then
      rm -rf -- "$cand_dir"
    fi
    CURRENT_JOB_ID=""
    return "$apply_rc"
  fi

  CURRENT_JOB_ID=""
}

shopt -s nullglob
for req_file in "$INBOX_DIR"/*.json; do
  [[ -f "$req_file" && ! -L "$req_file" ]] || continue
  base=$(basename "$req_file")
  claimed="$CLAIMED_DIR/$base"
  [[ "$base" =~ ^[0-9a-f]{16,64}\.json$ ]] || continue
  if mv -T "$req_file" "$claimed"; then
    process_request "$claimed"
    exec 9>&-
    rm -f "$claimed"
  fi
done
