# Presupuestos on Ubuntu

Use develop for integration and open a merge request to main. Keep develop after merging.
The iotek-images runner uses the Docker socket. Restrict it to trusted projects and protected
refs. Both branches run tests and an isolated login check. Protected develop pushes
publish dev-prefixed tags. Protected main pushes publish release tags. Merge requests
only validate. Deployments are manual.

Enable the GitLab Container Registry for iotek/presupuestos and assign the shared
iotek-images runner. GitLab supplies CI_REGISTRY_USER and CI_REGISTRY_PASSWORD per job.
Images are published to CI_REGISTRY_IMAGE/backend and CI_REGISTRY_IMAGE/frontend.
Leave the predefined CI_REGISTRY variables unchanged.
Tags use the frontend package version, commit and pipeline ID. Keep the release artifacts.

## Initial deployment

For the development VM, download compose.deploy.yml and release.env from the same
successful develop pipeline (images job). Keep the pair together for rollback.
Place them in /opt/iotek/presupuestos. Create a project deploy token with read_registry
only. On the VM run `sudo docker login <registry-host[:port]> -u <deploy-user>` using
the registry host from release.env and enter the token at the prompt.
Create a private .env (chmod 600) with distinct POSTGRES_PASSWORD, JWT_SECRET and
ADMIN_PASSWORD values. Generate each separately with `openssl rand -hex 32`.
Use hexadecimal for the database password because it is embedded in the connection URI.
Optional integrations use LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, DOLIBARR_BASE_URL and
DOLIBARR_API_KEY. Leave them unset until configured.

```sh
cd /opt/iotek/presupuestos
sudo docker compose --env-file .env --env-file release.env -f compose.deploy.yml pull
sudo docker compose --env-file .env --env-file release.env -f compose.deploy.yml up -d --wait
```

Allow Caddy to reach 10.10.20.160:3000. Sign in at https://presupuestos.iotek.dydns.io
as admin@iotek.com.ar with ADMIN_PASSWORD. Seeding skips existing administrators.
Changing the environment does not reset the password.

## Updates and rollback

Back up PostgreSQL and uploads-data and save both release files before updating.
Startup runs Prisma db push without accepting data loss. Review schema changes before
deployment. For compatible schemas restore the previous release files and repeat the
commands. For incompatible schemas restore the matching backup first. Keep volumes intact.
