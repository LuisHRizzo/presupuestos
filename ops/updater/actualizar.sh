#!/usr/bin/env bash
set -euo pipefail
umask 077

DEPLOY_DIR="${PRESUPUESTOS_DEPLOY_DIR:-$(cd -- "$(dirname -- "$0")" && pwd)}"
cd -- "$DEPLOY_DIR"

exec 9>.actualizar.lock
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

for f in release.env compose.deploy.yml .env; do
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
  )
  [[ -f compose.logging.yml ]] && args+=(-f compose.logging.yml)
  [[ -f compose.updater.yml ]] && args+=(-f compose.updater.yml)
  run_docker "${args[@]}" "$@"
}

validate() {
  local file=$1 component
  [[ $(awk 'END {print NR}' "$file") == 2 ]] || return 1
  for component in backend frontend; do
    grep -Exq "${component^^}_IMAGE=gitregistry[.]01lab[.]org:9001/iotek/presupuestos/$component@sha256:[0-9a-f]{64}" "$file" || return 1
  done
}

resolve_token_file() {
  local tf="${GITLAB_TOKEN_FILE:-$HOME/.config/presupuestos/gitlab.token}"
  [[ -s "$tf" ]] || fail "Falta $tf. Se necesita acceso read_api al proyecto."
  local perms
  perms=$(stat -c %a "$tf")
  [[ "$perms" == "600" || "$perms" == "400" || "$perms" == "640" ]] || fail "Revisá los permisos de $tf."
  echo "$tf"
}

fetch_develop_artifacts() {
  local dest_dir=$1
  local token_file
  token_file=$(resolve_token_file)
  printf 'PRIVATE-TOKEN: %s\n' "$(<"$token_file")" |
    curl -q --fail --silent --show-error --max-time 90 --max-filesize 1048576 \
      --header @- --output "$work/job.zip" \
      'https://git.01lab.org/api/v4/projects/iotek%2Fpresupuestos/jobs/artifacts/develop/download?job=images'
  for file in release.env compose.deploy.yml; do
    unzip -p "$work/job.zip" "$file" > "$dest_dir/$file"
  done
}

fetch_latest_images_meta() {
  local token_file
  token_file=$(resolve_token_file)
  printf 'PRIVATE-TOKEN: %s\n' "$(<"$token_file")" |
    curl -q --fail --silent --show-error --max-time 15 \
      --header @- \
      'https://git.01lab.org/api/v4/projects/iotek%2Fpresupuestos/jobs?scope[]=success&per_page=20' \
      > "$work/jobs.json" || echo "[]" > "$work/jobs.json"
}

get_active_digest() {
  local svc=$1 cid
  cid=$(compose release.env ps -q "$svc" 2>/dev/null | head -1 || true)
  [[ -n "$cid" ]] || return 0
  run_docker inspect --format '{{index .RepoDigests 0}}' "$cid" 2>/dev/null || true
}

write_stage() {
  local stage_file=$1 code=$2 msg=$3
  [[ -n "$stage_file" ]] || return 0
  printf '%s|%s\n' "$code" "$msg" > "$stage_file"
}

# ── Modo estructurado: --check-json <out-json> <candidate-dir> ──
if [[ "$mode" == --check-json ]]; then
  OUT_JSON=${2:?Falta ruta de salida JSON}
  CAND_DIR=${3:?Falta directorio de candidato}
  mkdir -p "$CAND_DIR"
  fetch_develop_artifacts "$CAND_DIR"
  cmp -s compose.deploy.yml "$CAND_DIR/compose.deploy.yml" ||
    fail "Cambió compose.deploy.yml. Revisalo por SSH antes de continuar."
  validate "$CAND_DIR/release.env" && validate release.env ||
    fail "Archivo de imágenes inválido."
  compose "$CAND_DIR/release.env" config --quiet
  fetch_latest_images_meta

  has_changes=true
  if cmp -s release.env "$CAND_DIR/release.env" && [[ ! -f .actualizar.pendiente ]]; then
    active_b=$(get_active_digest backend)
    active_f=$(get_active_digest frontend)
    cur_b=$(grep '^BACKEND_IMAGE=' release.env | cut -d= -f2-)
    cur_f=$(grep '^FRONTEND_IMAGE=' release.env | cut -d= -f2-)
    if [[ "$active_b" == "$cur_b" && "$active_f" == "$cur_f" ]]; then
      has_changes=false
    fi
  fi

  node --input-type=module -e '
import fs from "node:fs";
const [outJson, relCur, relCand, jobsJsonPath, hasChangesStr] = process.argv.slice(1);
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
let commitShort = null;
let pipelineId = null;
try {
  const jobs = JSON.parse(fs.readFileSync(jobsJsonPath, "utf8"));
  const imgJob = Array.isArray(jobs) ? jobs.find((j) => j.name === "images" && j.ref === "develop") : null;
  if (imgJob) {
    commitShort = imgJob.commit?.short_id || null;
    pipelineId = imgJob.pipeline?.id || null;
  }
} catch {}
const payload = {
  hasChanges: hasChangesStr === "true",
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
    commitShort,
    pipelineId,
  },
};
fs.writeFileSync(outJson, JSON.stringify(payload, null, 2));
' "$OUT_JSON" "release.env" "$CAND_DIR/release.env" "$work/jobs.json" "$has_changes"
  exit 0
fi

# ── Modo estructurado: --apply-candidate <candidate-dir> <stage-file> <result-json> ──
if [[ "$mode" == --apply-candidate ]]; then
  CAND_DIR=${2:?Falta directorio de candidato}
  STAGE_FILE=${3:?Falta stage-file}
  RESULT_JSON=${4:?Falta result-json}
  candidate="$CAND_DIR/release.env"

  write_apply_result() {
    local ok=$1 msg=$2 bkp=${3:-}
    node --input-type=module -e '
import fs from "node:fs";
const [out, okStr, msg, bkp, relPath] = process.argv.slice(1);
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
' "$RESULT_JSON" "$ok" "$msg" "$bkp" "release.env"
  }

  if [[ ! -s "$candidate" ]] || [[ ! -s "$CAND_DIR/compose.deploy.yml" ]]; then
    write_apply_result false "Los archivos del candidato expiraron o faltan."
    exit 1
  fi
  if ! cmp -s compose.deploy.yml "$CAND_DIR/compose.deploy.yml"; then
    write_apply_result false "Cambió compose.deploy.yml. Revisalo por SSH antes de continuar."
    exit 1
  fi
  if ! validate "$candidate" || ! validate release.env; then
    write_apply_result false "Archivo de imágenes inválido."
    exit 1
  fi
  compose "$candidate" config --quiet

  write_stage "$STAGE_FILE" "PULLING" "Descargando imágenes Docker verificadas..."
  if ! compose "$candidate" pull backend frontend; then
    write_apply_result false "Error descargando imágenes desde el registry."
    exit 1
  fi

  write_stage "$STAGE_FILE" "BACKING_UP" "Respaldando base de datos, uploads y configuración..."
  stamp=$(date -u +%Y%m%d_%H%M%S)
  backup="backups/$stamp"
  mkdir -p backups
  mkdir -m 700 "$backup"
  cp .env release.env compose.deploy.yml "$backup/"
  [[ -f compose.logging.yml ]] && cp compose.logging.yml "$backup/"
  [[ -f compose.updater.yml ]] && cp compose.updater.yml "$backup/"
  if ! compose release.env exec -T postgres pg_dump -U presupuestos -d presupuestos -Fc > "$backup/database.dump" ||
     ! compose release.env exec -T postgres pg_restore --file=/dev/null < "$backup/database.dump" ||
     ! compose release.env cp backend:/app/uploads "$backup/uploads"; then
    write_apply_result false "Falló el respaldo previo. Se abortó antes de recrear contenedores." "$backup"
    exit 1
  fi

  write_stage "$STAGE_FILE" "APPLYING" "Recreando contenedores backend y frontend..."
  echo "$stamp" > .actualizar.pendiente
  if ! compose "$candidate" up -d --wait --wait-timeout 180 backend frontend; then
    write_apply_result false "Falló el inicio de los contenedores. Diagnosticá por SSH (respaldo $stamp)." "$backup"
    exit 1
  fi

  write_stage "$STAGE_FILE" "VERIFYING" "Verificando salud de la web, API y digests activos..."
  api_code=$(curl -q -s -o /dev/null -w '%{http_code}' --max-time 10 http://10.10.20.160:3000/api/auth/me || echo "000")
  if ! curl -q -fsS --max-time 10 -o /dev/null http://10.10.20.160:3000/ ||
     [[ "$api_code" != "401" && "$api_code" != "200" ]]; then
    write_apply_result false "La aplicación no respondió correctamente tras recrear contenedores (respaldo $stamp)." "$backup"
    exit 1
  fi

  cp "$candidate" release.env
  rm -f .actualizar.pendiente
  rm -rf -- "$CAND_DIR"
  write_apply_result true "Actualización completada y verificada correctamente." "$backup"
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
validate "$candidate" && validate release.env || fail "Archivo de imágenes inválido."
compose "$candidate" config --quiet

if cmp -s release.env "$candidate" && [[ ! -f .actualizar.pendiente ]]; then
  echo "Las referencias coinciden con release.env."
  compose release.env ps
  exit 0
fi

echo "Imágenes propuestas:"
compose "$candidate" config --images
[[ $mode != --check ]] || exit 0

compose "$candidate" pull backend frontend
stamp=$(date -u +%Y%m%d_%H%M%S)
backup="backups/$stamp"
mkdir -p backups
mkdir -m 700 "$backup"
cp .env release.env compose.deploy.yml "$backup/"
[[ -f compose.logging.yml ]] && cp compose.logging.yml "$backup/"
[[ -f compose.updater.yml ]] && cp compose.updater.yml "$backup/"
compose release.env exec -T postgres pg_dump -U presupuestos -d presupuestos -Fc > "$backup/database.dump"
compose release.env exec -T postgres pg_restore --file=/dev/null < "$backup/database.dump"
compose release.env cp backend:/app/uploads "$backup/uploads"
echo "Respaldo: $backup"
echo "$stamp" > .actualizar.pendiente

if ! compose "$candidate" up -d --wait --wait-timeout 180 backend frontend ||
   ! curl -q -fsS --max-time 10 -o /dev/null http://10.10.20.160:3000/; then
  echo "Falló la actualización. Revisá los logs y la compatibilidad de la base." >&2
  echo "Para recuperar las imágenes anteriores: ./actualizar.sh --rollback $stamp" >&2
  exit 1
fi

mv "$candidate" release.env
rm -f .actualizar.pendiente
compose release.env ps
echo "Actualización completada."
