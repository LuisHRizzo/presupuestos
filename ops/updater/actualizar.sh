#!/usr/bin/env bash
set -euo pipefail
umask 077

DEPLOY_DIR="${PRESUPUESTOS_DEPLOY_DIR:-$(cd -- "$(dirname -- "$0")" && pwd)}"
cd -- "$DEPLOY_DIR"

# Reuse the executor's locked file description during candidate validation and apply.
if [[ ! /proc/self/fd/9 -ef .actualizar.lock ]]; then
  exec 9>>.actualizar.lock
fi
flock -n 9 || { echo "Ya hay una actualización en curso." >&2; exit 1; }

work=$(mktemp -d ./.actualizar.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
unset BACKEND_IMAGE FRONTEND_IMAGE

fail() { echo "$*" >&2; exit 1; }

mode=${1:-update}
case "$mode" in
  update|--check|--rollback|--check-json|--apply-candidate) ;;
  *) fail "Uso: ./actualizar.sh [--check | --rollback AAAAMMDD_HHMMSS]" ;;
esac

for f in release.env compose.deploy.yml compose.logging.yml .env; do
  [[ -s "$f" ]] || fail "Falta $f"
done

run_docker() {
  if [[ ${EUID:-$(id -u)} -eq 0 ]]; then
    docker "$@"
  else
    sudo docker "$@"
  fi
}

compose() {
  local release=$1
  shift
  local -a args=(
    compose
    -p presupuestos
    --env-file .env
    --env-file "$release"
    -f compose.deploy.yml
    -f compose.logging.yml
  )
  if [[ "${REQUIRE_UPDATER_COMPOSE:-0}" == "1" ]]; then
    [[ -s compose.updater.yml ]] || fail "Falta compose.updater.yml obligatorio."
    args+=(-f compose.updater.yml)
  elif [[ -f compose.updater.yml ]]; then
    args+=(-f compose.updater.yml)
  fi
  run_docker "${args[@]}" "$@"
}

validate_release_file() {
  local file=$1
  [[ -s "$file" && ! -L "$file" ]] || return 1
  [[ $(awk 'END {print NR}' "$file") == 2 ]] || return 1
  local be_count fe_count
  be_count=$(grep -Exc 'BACKEND_IMAGE=gitregistry[.]01lab[.]org:9001/iotek/presupuestos/backend@sha256:[0-9a-f]{64}' "$file" || true)
  fe_count=$(grep -Exc 'FRONTEND_IMAGE=gitregistry[.]01lab[.]org:9001/iotek/presupuestos/frontend@sha256:[0-9a-f]{64}' "$file" || true)
  [[ "$be_count" == "1" && "$fe_count" == "1" ]]
}

resolve_token_file() {
  local tf="${GITLAB_TOKEN_FILE:-$HOME/.config/presupuestos/gitlab.token}"
  [[ -s "$tf" && ! -L "$tf" ]] || fail "Falta $tf. Se necesita acceso read_api al proyecto."
  local perms
  perms=$(stat -c %a "$tf")
  [[ "$perms" == "600" || "$perms" == "400" ]] || fail "Revisá los permisos 600/400 de $tf."
  echo "$tf"
}

gitlab_get() {
  local url=$1 out_file=$2 token_file
  token_file=$(resolve_token_file)
  local code
  code=$(printf 'PRIVATE-TOKEN: %s\n' "$(<"$token_file")" |
    curl --globoff --silent --show-error --max-time 30 --header @- \
      --output "$out_file" --write-out '%{http_code}' "$url") || fail "Error de red consultando GitLab."
  case "$code" in
    200) ;;
    401|403) fail "Token de GitLab rechazado (HTTP $code)." ;;
    404) fail "Recurso o artefactos no encontrados en GitLab (HTTP 404)." ;;
    *) fail "Error de GitLab (HTTP $code)." ;;
  esac
}

# P0.2: Identifica pipeline push exitoso de develop, su job images del mismo SHA y descarga por ID de job.
fetch_develop_artifacts() {
  local dest_dir=$1
  gitlab_get 'https://git.01lab.org/api/v4/projects/iotek%2Fpresupuestos/pipelines?ref=develop&source=push&status=success&per_page=1&order_by=id&sort=desc' "$work/pipelines.json"

  local meta_lines
  meta_lines=$(node --input-type=module -e '
import fs from "node:fs";
const pipes = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
if (!Array.isArray(pipes) || pipes.length === 0) process.exit(2);
const p = pipes[0];
if (!p.id || !p.sha || p.ref !== "develop" || p.status !== "success") process.exit(3);
console.log(p.id);
console.log(p.sha);
' "$work/pipelines.json") || fail "No se encontró un pipeline exitoso de push en develop."

  local pipeline_id pipeline_sha
  pipeline_id=$(echo "$meta_lines" | sed -n '1p')
  pipeline_sha=$(echo "$meta_lines" | sed -n '2p')

  gitlab_get "https://git.01lab.org/api/v4/projects/iotek%2Fpresupuestos/pipelines/${pipeline_id}/jobs?scope[]=success&per_page=50" "$work/jobs.json"

  local job_id
  job_id=$(node --input-type=module -e '
import fs from "node:fs";
const jobs = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const expectedSha = process.argv[2];
if (!Array.isArray(jobs)) process.exit(2);
const img = jobs.find((j) => j.name === "images" && j.status === "success" && j.commit?.id === expectedSha);
if (!img || !img.id) process.exit(3);
console.log(img.id);
' "$work/jobs.json" "$pipeline_sha") || fail "El pipeline #$pipeline_id no tiene job images exitoso para el SHA $pipeline_sha."

  local token_file code
  token_file=$(resolve_token_file)
  code=$(printf 'PRIVATE-TOKEN: %s\n' "$(<"$token_file")" |
    curl --globoff --silent --show-error --max-time 90 --max-filesize 1048576 --header @- \
      --output "$work/job.zip" --write-out '%{http_code}' \
      "https://git.01lab.org/api/v4/projects/iotek%2Fpresupuestos/jobs/${job_id}/artifacts") || fail "Error descargando artefactos del job #$job_id."
  [[ "$code" == "200" ]] || fail "Artefactos del job #$job_id no disponibles o vencidos (HTTP $code)."

  for file in release.env compose.deploy.yml; do
    unzip -p "$work/job.zip" "$file" > "$dest_dir/$file"
  done

  node --input-type=module -e '
import fs from "node:fs";
const [out, pid, jid, sha] = process.argv.slice(1);
fs.writeFileSync(out, JSON.stringify({
  pipelineId: Number(pid),
  imagesJobId: Number(jid),
  commitSha: sha,
  commitShort: sha.slice(0, 7),
}));
' "$dest_dir/meta.json" "$pipeline_id" "$job_id" "$pipeline_sha"
}

# P1.1: Compara el campo .Image del contenedor activo contra el ID de la imagen local esperada.
verify_service_image() {
  local release_file=$1 svc=$2 expected_ref=$3
  local cid active_img_id expected_img_id
  cid=$(compose "$release_file" ps -q "$svc" 2>/dev/null | head -1 || true)
  [[ -n "$cid" ]] || return 2
  active_img_id=$(run_docker inspect --format '{{.Image}}' "$cid" 2>/dev/null || true)
  expected_img_id=$(run_docker image inspect --format '{{.Id}}' "$expected_ref" 2>/dev/null || true)
  [[ -n "$active_img_id" && -n "$expected_img_id" && "$active_img_id" == "$expected_img_id" ]] || return 1
  run_docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$expected_ref" 2>/dev/null | grep -Fqx "$expected_ref"
}

verify_all_services_healthy() {
  local release_file=$1 svc cid health
  for svc in postgres backend frontend; do
    cid=$(compose "$release_file" ps -q "$svc" 2>/dev/null | head -1 || true)
    [[ -n "$cid" ]] || return 1
    health=$(run_docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || true)
    [[ "$health" == "healthy" || "$health" == "running" ]] || return 1
  done
}

verify_http_and_api() {
  local release_file=$1
  local web_code api_code api_ct
  web_code=$(curl -q -s -o /dev/null -w '%{http_code}' --max-time 10 http://10.10.20.160:3000/ || echo "000")
  [[ "$web_code" == "200" ]] || return 1
  api_code=$(curl -q -s -o /dev/null -w '%{http_code}' --max-time 10 http://10.10.20.160:3000/api/auth/me || echo "000")
  api_ct=$(curl -q -s -o /dev/null -w '%{content_type}' --max-time 10 http://10.10.20.160:3000/api/auth/me || echo "")
  if [[ "$api_code" != "401" || "$api_ct" != *application/json* ]]; then
    compose "$release_file" exec -T frontend nginx -s reload >/dev/null 2>&1 || true
    sleep 2
    api_code=$(curl -q -s -o /dev/null -w '%{http_code}' --max-time 10 http://10.10.20.160:3000/api/auth/me || echo "000")
    api_ct=$(curl -q -s -o /dev/null -w '%{content_type}' --max-time 10 http://10.10.20.160:3000/api/auth/me || echo "")
    [[ "$api_code" == "401" && "$api_ct" == *application/json* ]] || return 1
  fi
}

atomic_replace_release_env() {
  local src=$1 dst="release.env"
  local tmp=".release.env.tmp.$$"
  cp "$src" "$tmp"
  chmod 0644 "$tmp"
  mv -f "$tmp" "$dst"
}

write_stage() {
  local stage_file=$1 code=$2 msg=$3
  [[ -n "$stage_file" ]] || return 0
  printf '%s|%s\n' "$code" "$msg" > "$stage_file"
}

# ── Modo estructurado: --check-json <out-json> <work-dir> ──
if [[ "$mode" == --check-json ]]; then
  REQUIRE_UPDATER_COMPOSE=1
  OUT_JSON=${2:?Falta ruta de salida JSON}
  CAND_DIR=${3:?Falta directorio de candidato}
  mkdir -p "$CAND_DIR"
  fetch_develop_artifacts "$CAND_DIR"
  cmp -s compose.deploy.yml "$CAND_DIR/compose.deploy.yml" ||
    fail "Cambió compose.deploy.yml. Revisalo por SSH antes de continuar."
  validate_release_file "$CAND_DIR/release.env" && validate_release_file release.env ||
    fail "Archivo de imágenes inválido."
  compose "$CAND_DIR/release.env" config --quiet

  state_code="UP_TO_DATE"
  has_changes=false
  status_msg=""

  if [[ -f .actualizar.pendiente ]]; then
    state_code="NEEDS_REVIEW"
    status_msg="Existe un marcador .actualizar.pendiente. Revisá el estado por SSH."
  else
    cur_b=$(grep '^BACKEND_IMAGE=' release.env | cut -d= -f2-)
    cur_f=$(grep '^FRONTEND_IMAGE=' release.env | cut -d= -f2-)
    if ! verify_service_image release.env backend "$cur_b" || ! verify_service_image release.env frontend "$cur_f"; then
      state_code="NEEDS_REVIEW"
      status_msg="Los contenedores activos no coinciden con release.env. Requiere revisión por SSH."
    elif ! cmp -s release.env "$CAND_DIR/release.env"; then
      state_code="UPDATE_AVAILABLE"
      has_changes=true
    fi
  fi

  compose_sha=$(sha256sum compose.deploy.yml | awk '{print $1}')

  node --input-type=module -e '
import fs from "node:fs";
const [outJson, relCur, relCand, metaPath, hasChangesStr, stateCode, statusMsg, composeSha] = process.argv.slice(1);
const parseEnv = (p) => Object.fromEntries(
  fs.readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1)];
  })
);
const shortD = (s) => {
  const i = String(s || "").indexOf("@sha256:");
  return i === -1 ? s : s.slice(i + 8, i + 20);
};
const cur = parseEnv(relCur);
const cand = parseEnv(relCand);
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
fs.writeFileSync(outJson, JSON.stringify({
  stateCode,
  message: statusMsg || null,
  hasChanges: hasChangesStr === "true",
  composeSha256: composeSha,
  installedVersion: {
    label: `actual (${shortD(cur.BACKEND_IMAGE)})`,
    backendImage: cur.BACKEND_IMAGE,
    frontendImage: cur.FRONTEND_IMAGE,
    backendDigestShort: shortD(cur.BACKEND_IMAGE),
    frontendDigestShort: shortD(cur.FRONTEND_IMAGE),
  },
  candidate: {
    backendImage: cand.BACKEND_IMAGE,
    frontendImage: cand.FRONTEND_IMAGE,
    commitSha: meta.commitSha,
    commitShort: meta.commitShort,
    pipelineId: meta.pipelineId,
    imagesJobId: meta.imagesJobId,
  },
}, null, 2));
' "$OUT_JSON" "release.env" "$CAND_DIR/release.env" "$CAND_DIR/meta.json" "$has_changes" "$state_code" "$status_msg" "$compose_sha"
  exit 0
fi

# ── Modo estructurado: --apply-candidate <candidate-dir> <stage-file> <result-json> ──
if [[ "$mode" == --apply-candidate ]]; then
  REQUIRE_UPDATER_COMPOSE=1
  CAND_DIR=${2:?Falta directorio de candidato}
  STAGE_FILE=${3:?Falta stage-file}
  RESULT_JSON=${4:?Falta result-json}
  candidate="$CAND_DIR/release.env"

  write_apply_result() {
    local ok=$1 needs_rev=$2 msg=$3 bkp=${4:-}
    node --input-type=module -e '
import fs from "node:fs";
const [out, okStr, revStr, msg, bkp, relPath] = process.argv.slice(1);
const parseEnv = (p) => Object.fromEntries(
  fs.readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1)];
  })
);
const shortD = (s) => {
  const i = String(s || "").indexOf("@sha256:");
  return i === -1 ? s : s.slice(i + 8, i + 20);
};
const cur = parseEnv(relPath);
fs.writeFileSync(out, JSON.stringify({
  ok: okStr === "true",
  needsReview: revStr === "true",
  message: msg,
  backupDir: bkp || null,
  installedVersion: {
    label: `actual (${shortD(cur.BACKEND_IMAGE)})`,
    backendImage: cur.BACKEND_IMAGE,
    frontendImage: cur.FRONTEND_IMAGE,
    backendDigestShort: shortD(cur.BACKEND_IMAGE),
    frontendDigestShort: shortD(cur.FRONTEND_IMAGE),
  },
}, null, 2));
' "$RESULT_JSON" "$ok" "$needs_rev" "$msg" "$bkp" "release.env"
  }

  if [[ -f .actualizar.pendiente ]]; then
    write_apply_result false true "Existe .actualizar.pendiente. Resolvé primero por SSH."
    exit 1
  fi
  if [[ ! -s "$candidate" ]] || [[ ! -s "$CAND_DIR/compose.deploy.yml" ]]; then
    write_apply_result false false "Los archivos del candidato expiraron o faltan."
    exit 1
  fi
  if ! cmp -s compose.deploy.yml "$CAND_DIR/compose.deploy.yml"; then
    write_apply_result false false "Cambió compose.deploy.yml. Revisalo por SSH antes de continuar."
    exit 1
  fi
  if ! validate_release_file "$candidate" || ! validate_release_file release.env; then
    write_apply_result false false "Archivo de imágenes inválido."
    exit 1
  fi
  fetch_develop_artifacts "$work"
  if ! cmp -s "$work/release.env" "$candidate" ||
     ! cmp -s "$work/compose.deploy.yml" compose.deploy.yml ||
     ! cmp -s "$work/meta.json" "$CAND_DIR/meta.json"; then
    write_apply_result false false "Cambió la versión disponible. Volvé a consultar." ""
    exit 1
  fi
  for component in backend frontend; do
    expected=$(grep "^${component^^}_IMAGE=" release.env | cut -d= -f2-)
    if ! verify_service_image release.env "$component" "$expected"; then
      write_apply_result false true "La versión activa requiere revisión por SSH." ""
      exit 1
    fi
  done
  compose "$candidate" config --quiet

  write_stage "$STAGE_FILE" "PULLING" "Descargando imágenes Docker verificadas..."
  if ! compose "$candidate" pull backend frontend; then
    write_apply_result false false "Error descargando imágenes desde el registry."
    exit 1
  fi

  write_stage "$STAGE_FILE" "BACKING_UP" "Respaldando base de datos, uploads y configuración..."
  stamp=$(date -u +%Y%m%d_%H%M%S)
  backup="backups/$stamp"
  mkdir -p backups
  mkdir -m 700 "$backup"
  cp .env release.env compose.deploy.yml compose.logging.yml compose.updater.yml "$backup/"
  if ! compose release.env exec -T postgres pg_dump -U presupuestos -d presupuestos -Fc > "$backup/database.dump" ||
     ! compose release.env exec -T postgres pg_restore --file=/dev/null < "$backup/database.dump" ||
     ! compose release.env cp backend:/app/uploads "$backup/uploads"; then
    write_apply_result false false "Falló el respaldo previo. Se abortó antes de recrear contenedores." "$backup"
    exit 1
  fi

  write_stage "$STAGE_FILE" "APPLYING" "Recreando contenedores backend y frontend..."
  echo "$stamp" > .actualizar.pendiente
  if ! compose "$candidate" up -d --wait --wait-timeout 180 backend frontend; then
    write_apply_result false true "Falló el inicio de los contenedores. Requiere revisión por SSH (respaldo $stamp)." "$backup"
    exit 1
  fi

  write_stage "$STAGE_FILE" "VERIFYING" "Verificando salud, imágenes activas y API..."
  cand_b=$(grep '^BACKEND_IMAGE=' "$candidate" | cut -d= -f2-)
  cand_f=$(grep '^FRONTEND_IMAGE=' "$candidate" | cut -d= -f2-)
  if ! verify_all_services_healthy "$candidate" ||
     ! verify_service_image "$candidate" backend "$cand_b" ||
     ! verify_service_image "$candidate" frontend "$cand_f" ||
     ! verify_http_and_api "$candidate"; then
    write_apply_result false true "La verificación post-despliegue falló. Requiere revisión por SSH (respaldo $stamp)." "$backup"
    exit 1
  fi

  atomic_replace_release_env "$candidate"
  rm -f .actualizar.pendiente
  write_apply_result true false "Actualización completada y verificada correctamente." "$backup"
  exit 0
fi

# ── Modos manuales por SSH (update / --check / --rollback) ──
candidate="$work/release.env"
if [[ $mode == --rollback ]]; then
  [[ ${2:-} =~ ^[0-9]{8}_[0-9]{6}$ ]] || fail "Indicá la fecha del respaldo."
  cp "backups/$2/release.env" "$candidate"
  cp "backups/$2/compose.deploy.yml" "$work/compose.deploy.yml"
  echo "Se recuperarán solo las imágenes. La base debe ser compatible."
else
  fetch_develop_artifacts "$work"
fi

cmp -s compose.deploy.yml "$work/compose.deploy.yml" ||
  fail "Cambió compose.deploy.yml. Revisalo antes de continuar."
validate_release_file "$candidate" && validate_release_file release.env || fail "Archivo de imágenes inválido."
compose "$candidate" config --quiet

if cmp -s release.env "$candidate" && [[ ! -f .actualizar.pendiente ]]; then
  cur_b=$(grep '^BACKEND_IMAGE=' release.env | cut -d= -f2-)
  cur_f=$(grep '^FRONTEND_IMAGE=' release.env | cut -d= -f2-)
  if verify_service_image release.env backend "$cur_b" && verify_service_image release.env frontend "$cur_f"; then
    echo "Las referencias coinciden con release.env y los contenedores activos."
    compose release.env ps
    exit 0
  fi
fi

echo "Imágenes propuestas:"
compose "$candidate" config --images
[[ $mode != --check ]] || exit 0

compose "$candidate" pull backend frontend
stamp=$(date -u +%Y%m%d_%H%M%S)
backup="backups/$stamp"
mkdir -p backups
mkdir -m 700 "$backup"
cp .env release.env compose.deploy.yml compose.logging.yml "$backup/"
[[ -f compose.updater.yml ]] && cp compose.updater.yml "$backup/"
compose release.env exec -T postgres pg_dump -U presupuestos -d presupuestos -Fc > "$backup/database.dump"
compose release.env exec -T postgres pg_restore --file=/dev/null < "$backup/database.dump"
compose release.env cp backend:/app/uploads "$backup/uploads"
echo "Respaldo: $backup"
echo "$stamp" > .actualizar.pendiente

cand_b=$(grep '^BACKEND_IMAGE=' "$candidate" | cut -d= -f2-)
cand_f=$(grep '^FRONTEND_IMAGE=' "$candidate" | cut -d= -f2-)
if ! compose "$candidate" up -d --wait --wait-timeout 180 backend frontend ||
   ! verify_all_services_healthy "$candidate" ||
   ! verify_service_image "$candidate" backend "$cand_b" ||
   ! verify_service_image "$candidate" frontend "$cand_f" ||
   ! verify_http_and_api "$candidate"; then
  echo "Falló la actualización. Revisá los logs y la compatibilidad de la base." >&2
  echo "Para recuperar las imágenes anteriores: ./actualizar.sh --rollback $stamp" >&2
  exit 1
fi

atomic_replace_release_env "$candidate"
rm -f .actualizar.pendiente
compose release.env ps
echo "Actualización completada."
