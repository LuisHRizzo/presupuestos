# Actualización web del entorno de Desarrollo (Ubuntu)

Este documento describe la instalación, verificación, diagnóstico y desinstalación del agente de actualización web para **Desarrollo** (`develop`). Por defecto la función queda desactivada (`WEB_UPDATER_ENABLED` no definido) hasta habilitar `compose.updater.yml` y los servicios `systemd` en el host.

## Arquitectura

```
Navegador -> Express (/api/admin/updates/*) -> /run/presupuestos-updater/updater.sock (ro en backend)
  -> presupuestos-updater-agent.service (usuario sin privilegios)
  -> Polkit -> presupuestos-updater-exec.service (oneshot root)
  -> /usr/local/lib/presupuestos-updater/actualizar.sh
  -> docker compose -p presupuestos -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml
```

## 1. Instalación inicial en Ubuntu (SSH)

1. Crear usuario de servicio y directorios seguros:

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin presupuestos-updater || true
sudo install -d -o root -g root -m 0755 /usr/local/lib/presupuestos-updater/lib
sudo install -d -o root -g root -m 0700 /etc/presupuestos-updater /etc/presupuestos-updater/docker
sudo install -d -o presupuestos-updater -g presupuestos-updater -m 0750 /var/lib/presupuestos-updater
```

2. Copiar los archivos del agente y ejecutor (desde el repo actualizado):

```sh
sudo install -o root -g root -m 0755 ops/updater/agent.mjs /usr/local/lib/presupuestos-updater/agent.mjs
sudo install -o root -g root -m 0644 ops/updater/lib/updaterStore.mjs /usr/local/lib/presupuestos-updater/lib/updaterStore.mjs
sudo install -o root -g root -m 0750 ops/updater/executor.sh /usr/local/lib/presupuestos-updater/executor.sh
sudo install -o root -g root -m 0750 ops/updater/actualizar.sh /usr/local/lib/presupuestos-updater/actualizar.sh
sudo cp /usr/local/lib/presupuestos-updater/actualizar.sh /opt/iotek/presupuestos/actualizar.sh
sudo chmod 0750 /opt/iotek/presupuestos/actualizar.sh
```

3. Instalar credenciales de GitLab y Docker solo para `root`:

```sh
sudo cp ~/.config/presupuestos/gitlab.token /etc/presupuestos-updater/gitlab.token
sudo chmod 0600 /etc/presupuestos-updater/gitlab.token
sudo DOCKER_CONFIG=/etc/presupuestos-updater/docker docker login gitregistry.01lab.org:9001 -u <deploy-user>
```

4. Instalar unidades `systemd`, regla Polkit y `compose.updater.yml`:

```sh
sudo install -o root -g root -m 0644 ops/updater/systemd/presupuestos-updater-agent.service /etc/systemd/system/
sudo install -o root -g root -m 0644 ops/updater/systemd/presupuestos-updater-exec.service /etc/systemd/system/
sudo install -o root -g root -m 0644 ops/updater/systemd/50-presupuestos-updater.rules /etc/polkit-1/rules.d/
sudo install -o root -g root -m 0644 ops/updater/compose.updater.yml /opt/iotek/presupuestos/compose.updater.yml

sudo systemctl daemon-reload
sudo systemctl enable --now presupuestos-updater-agent.service
```

5. Levantar el stack con `compose.updater.yml` (manteniendo el proyecto `presupuestos` y los volúmenes):

```sh
cd /opt/iotek/presupuestos
sudo docker compose -p presupuestos --env-file .env --env-file release.env \
  -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml up -d --wait
```

## 2. Verificación

```sh
sudo systemctl status presupuestos-updater-agent.service
ls -l /run/presupuestos-updater/updater.sock
sudo docker compose -p presupuestos --env-file .env --env-file release.env \
  -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml ps
```

En la web (`Configuración -> Actualizaciones`), iniciá sesión como `ADMIN` y presioná **Buscar actualizaciones**.

## 3. Diagnóstico de operación interrumpida

- Estado persistido en `/var/lib/presupuestos-updater/state.json` y `/var/lib/presupuestos-updater/jobs/`.
- Logs del agente/ejecutor:

```sh
sudo journalctl -u presupuestos-updater-agent.service -u presupuestos-updater-exec.service -n 100
```

- Si existe `/opt/iotek/presupuestos/.actualizar.pendiente`, el número adentro indica la carpeta en `backups/<stamp>/`:
  - Revisá logs de Docker: `sudo docker compose -p presupuestos --env-file .env --env-file release.env -f compose.deploy.yml -f compose.logging.yml -f compose.updater.yml logs --tail=100 backend frontend`
  - Para volver a las imágenes anteriores (solo si el esquema de base es compatible):
    `cd /opt/iotek/presupuestos && sudo ./actualizar.sh --rollback <stamp>`

## 4. Desinstalación

```sh
sudo systemctl disable --now presupuestos-updater-agent.service
sudo rm -f /etc/systemd/system/presupuestos-updater-agent.service /etc/systemd/system/presupuestos-updater-exec.service /etc/polkit-1/rules.d/50-presupuestos-updater.rules
sudo systemctl daemon-reload
cd /opt/iotek/presupuestos
sudo rm -f compose.updater.yml
sudo docker compose -p presupuestos --env-file .env --env-file release.env -f compose.deploy.yml -f compose.logging.yml up -d --wait
```
