# Actualización web del entorno de Desarrollo (Ubuntu 24.04)

Guía reproducible para instalar, verificar, diagnosticar y desinstalar el actualizador web de **Desarrollo** (`develop`). Por defecto permanece desactivado (`WEB_UPDATER_ENABLED` ausente) hasta que el operador complete esta instalación por SSH.

## Requisitos previos

- **Ubuntu 24.04 LTS** con `systemd`, `polkitd`, `docker` + `docker compose` v2, `curl` y `unzip`.
- **Node.js 22 LTS** en el host (requerido por `agent.mjs` y `executor.sh`):
  ```sh
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  node -v
  ```
- Usuario operativo `iotek` con `/home/iotek/.config/presupuestos/gitlab.token` (`read_api`, permisos `600`).

## 1. Respaldo previo e instalación en Ubuntu (SSH)

1. Respaldar el script actual antes de reemplazarlo:

```sh
cd /opt/iotek/presupuestos
sudo cp -a actualizar.sh "actualizar.sh.bak.$(date -u +%Y%m%d_%H%M%S)"
```

2. Crear usuario sin privilegios y estructura separada por escritor único:

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin presupuestos-updater || true
sudo install -d -o root -g root -m 0755 /usr/local/lib/presupuestos-updater/lib
sudo install -d -o root -g root -m 0700 /etc/presupuestos-updater /etc/presupuestos-updater/docker
sudo install -d -o root -g presupuestos-updater -m 0750 /var/lib/presupuestos-updater
sudo install -d -o presupuestos-updater -g presupuestos-updater -m 0750 /var/lib/presupuestos-updater/agent
sudo install -d -o root -g presupuestos-updater -m 0750 /var/lib/presupuestos-updater/public
sudo install -d -o root -g root -m 0700 /var/lib/presupuestos-updater/exec
```

3. Instalar ejecutables bajo propiedad `root` (fuera del área escribible por el agente):

```sh
sudo install -o root -g root -m 0755 ops/updater/agent.mjs /usr/local/lib/presupuestos-updater/agent.mjs
sudo install -o root -g root -m 0644 ops/updater/lib/storeFs.mjs /usr/local/lib/presupuestos-updater/lib/storeFs.mjs
sudo install -o root -g root -m 0644 ops/updater/lib/updaterStore.mjs /usr/local/lib/presupuestos-updater/lib/updaterStore.mjs
sudo install -o root -g root -m 0750 ops/updater/executor.sh /usr/local/lib/presupuestos-updater/executor.sh
sudo install -o root -g root -m 0750 ops/updater/actualizar.sh /usr/local/lib/presupuestos-updater/actualizar.sh
sudo install -o root -g "$(id -gn iotek)" -m 0750 ops/updater/actualizar.sh /opt/iotek/presupuestos/actualizar.sh
```

4. Aprovisionar secretos solo para `root` (usando ruta explícita del usuario `iotek`, nunca `~/` bajo `sudo`):

```sh
sudo install -o root -g root -m 0600 /home/iotek/.config/presupuestos/gitlab.token /etc/presupuestos-updater/gitlab.token
sudo DOCKER_CONFIG=/etc/presupuestos-updater/docker docker login gitregistry.01lab.org:9001 -u <deploy-user>
```

5. Instalar `systemd`, Polkit y `compose.updater.yml`:

```sh
sudo install -o root -g root -m 0644 ops/updater/systemd/presupuestos-updater-agent.service /etc/systemd/system/
sudo install -o root -g root -m 0644 ops/updater/systemd/presupuestos-updater-exec.service /etc/systemd/system/
sudo install -o root -g root -m 0644 ops/updater/systemd/50-presupuestos-updater.rules /etc/polkit-1/rules.d/
sudo install -o root -g root -m 0644 ops/updater/compose.updater.yml /opt/iotek/presupuestos/compose.updater.yml

sudo systemctl daemon-reload
sudo systemctl enable --now presupuestos-updater-agent.service
```

6. Levantar el stack pasando el GID real de `presupuestos-updater` para acceso al socket `0660`:

```sh
cd /opt/iotek/presupuestos
gid=$(id -g presupuestos-updater) || exit 1
if grep -q '^UPDATER_SOCKET_GID=' .env; then
  sed -i "s/^UPDATER_SOCKET_GID=.*/UPDATER_SOCKET_GID=$gid/" .env
else
  printf '\nUPDATER_SOCKET_GID=%s\n' "$gid" >> .env
fi
sudo docker compose -p presupuestos --env-file .env --env-file release.env \
  -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml up -d --wait
```

Ejecutá `./actualizar.sh --check` como iotek. El ejecutor de systemd utiliza la copia y las credenciales independientes de root.

## 2. Verificación

```sh
sudo systemctl status presupuestos-updater-agent.service
ls -ld /run/presupuestos-updater /run/presupuestos-updater/updater.sock
sudo docker compose -p presupuestos --env-file .env --env-file release.env \
  -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml ps
```

En la web (`Configuración -> Actualizaciones`), iniciá sesión como `ADMIN` y presioná **Buscar actualizaciones**.

## 3. Diagnóstico y recuperación

- Estado público y trabajos: `/var/lib/presupuestos-updater/public/status.json` y `public/jobs/`.
- Logs:
  ```sh
  sudo journalctl -u presupuestos-updater-agent.service -u presupuestos-updater-exec.service -n 100
  ```
- Si la interfaz muestra **Requiere revisión** o existe `/opt/iotek/presupuestos/.actualizar.pendiente`:
  1. Leé el timestamp en `.actualizar.pendiente` (`<stamp>` en `backups/<stamp>/`).
  2. Revisá logs de Docker: `sudo docker compose -p presupuestos --env-file .env --env-file release.env -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml logs --tail=100 backend frontend`.
  3. Para volver a las imágenes anteriores (solo si el esquema de base es compatible):
     `cd /opt/iotek/presupuestos && ./actualizar.sh --rollback AAAAMMDD_HHMMSS` como iotek para respaldos propios.

Para un respaldo de root, verificá la compatibilidad del esquema y sustituí la fecha antes de ejecutar:

```sh
sudo PRESUPUESTOS_DEPLOY_DIR=/opt/iotek/presupuestos DOCKER_CONFIG=/etc/presupuestos-updater/docker \
  /usr/local/lib/presupuestos-updater/actualizar.sh --rollback AAAAMMDD_HHMMSS
```

## 4. Desactivación / Desinstalación

```sh
sudo systemctl disable --now presupuestos-updater-agent.service
sudo rm -f /etc/systemd/system/presupuestos-updater-agent.service /etc/systemd/system/presupuestos-updater-exec.service /etc/polkit-1/rules.d/50-presupuestos-updater.rules
sudo systemctl daemon-reload
cd /opt/iotek/presupuestos
sudo rm -f compose.updater.yml
sudo docker compose -p presupuestos --env-file .env --env-file release.env -f compose.deploy.yml -f compose.logging.yml up -d --wait
```
