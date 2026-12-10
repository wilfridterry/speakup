# Deploying SpeakUp

SpeakUp runs on the same server as contactdedup and Pip (`95.179.132.187`), but separately from them:
its own folder `/root/speakup`, its own Docker project `speakup`, its own container `speakup-app` and its own data.
The only shared part is contactdedup's Caddy: it owns ports 80/443 and routes each request by host name.

URL: `https://speakup.queryguard.org`.

The root `docker-compose.yml` and `Caddyfile` are for a dedicated VPS. Do **not** run them on this server:
their Caddy would try to take ports 80/443 and break contactdedup and Pip. Here only the `deploy/` folder is used.

You run all commands yourself. `ssh root@...` means "log in to the server"; the commands after it run there.

## 0. Check memory

Whisper (speech recognition) needs about 300 MB with `base.en`.

```bash
ssh root@95.179.132.187
free -h
docker stats --no-stream
```

If less than 500 MB is free, set `SPEECH_ENABLED=false` in `.env` (everything except speech checking keeps working)
or add swap:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 1. Bot

In [@BotFather](https://t.me/BotFather) get the SpeakUp bot token (or create a new bot with `/newbot`).
Then `/mybots` → the bot → Bot Settings → Menu Button → `https://speakup.queryguard.org`.

## 2. DNS

Namecheap → Domain List → `queryguard.org` → Manage → Advanced DNS → Add New Record:

| Type | Host | Value | TTL |
|---|---|---|---|
| A Record | `speakup` | `95.179.132.187` | Automatic |

Check from your computer: `dig +short speakup.queryguard.org` should print the server IP (may take 5-30 minutes).

## 3. Code on the server

```bash
ssh root@95.179.132.187
ssh-keygen -t ed25519 -f ~/.ssh/speakup-repo -N "" -C speakup-repo
cat ~/.ssh/speakup-repo.pub
```

GitHub → `speakup` → Settings → Deploy keys → Add deploy key, paste the line, leave "Allow write access" unchecked.

```bash
GIT_SSH_COMMAND="ssh -i ~/.ssh/speakup-repo -o IdentitiesOnly=yes" \
  git clone git@github.com:wilfridterry/speakup.git /root/speakup
cd /root/speakup/deploy
cp .env.example .env
nano .env
```

Fill in `BOT_TOKEN` and `ANTHROPIC_API_KEY`. Leave `ALLOWED_USER_IDS` empty for now.

## 4. First start

```bash
cd /root/speakup/deploy
docker compose up -d --build     # the first build takes a few minutes
docker compose ps                # speakup-app should become healthy
docker compose ls                # three separate projects: deploy, pip, speakup
docker compose logs app --tail 30
```

Send `/start` to the bot: it replies with your Telegram ID. Put it into `ALLOWED_USER_IDS=` in `.env`, then:

```bash
docker compose up -d --force-recreate
```

## 5. Connect the domain to Caddy

The block is already added to `pipedrive-dedup/deploy/Caddyfile` (a copy is in `deploy/Caddyfile.speakup`).
Commit and push contactdedup; its deploy updates the file on the server. Then on the server:

```bash
grep -A6 speakup.queryguard.org /root/contact-dedup/deploy/Caddyfile
docker exec deploy-caddy-1 caddy validate --config /etc/caddy/Caddyfile
docker exec deploy-caddy-1 caddy reload --config /etc/caddy/Caddyfile
curl https://speakup.queryguard.org/healthz
```

If `reload` does not pick up the block, restart Caddy (a couple of seconds of downtime for contactdedup and Pip):
`cd /root/contact-dedup/deploy && docker compose restart caddy`.

## 6. Automatic deploy

Push to `main` → **CI** (tests and image build) → **Deploy** logs in to the server with a key that can only
run `/usr/local/bin/speakup-deploy`. The script checks out the commit, rebuilds the container, waits for the healthcheck
and rolls back if the new version does not come up.

1. On the server:

```bash
install -m 755 /root/speakup/deploy/deploy.sh /usr/local/bin/speakup-deploy
speakup-deploy           # should print "already at ..."
```

2. On your computer:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/speakup-github-deploy -N "" -C speakup-github-actions
cat ~/.ssh/speakup-github-deploy.pub
```

3. On the server (replace `ssh-ed25519 AAAA...` with your line):

```bash
echo 'restrict,command="/usr/local/bin/speakup-deploy" ssh-ed25519 AAAA... speakup-github-actions' >> ~/.ssh/authorized_keys
```

4. Check from your computer, it should print `already at ...`:
   `ssh -i ~/.ssh/speakup-github-deploy root@95.179.132.187`

5. GitHub → `speakup` → Settings → Environments → New environment `production` (`main` only). Secrets:
   - `DEPLOY_HOST`: `95.179.132.187`
   - `DEPLOY_SSH_KEY`: output of `cat ~/.ssh/speakup-github-deploy`
   - `DEPLOY_KNOWN_HOSTS`: output of `ssh-keygen -F 95.179.132.187 | grep -v '^#'`

   Variables: `SITE_URL` = `https://speakup.queryguard.org`.

6. `rm ~/.ssh/speakup-github-deploy`, then GitHub → Actions → Deploy → Run workflow.

To stop auto deploy, remove the `speakup-github-actions` line from `~/.ssh/authorized_keys` on the server.
Manual deploy: `speakup-deploy` (latest `main`) or `speakup-deploy <commit hash>`.

## Maintenance

```bash
cd /root/speakup/deploy
docker compose logs -f app
docker compose logs app | grep claude      # token usage
```

Database backup:

```bash
docker run --rm -v speakup_data:/data -v /root/speakup-backups:/out alpine \
  tar czf /out/speakup-$(date +%F).tgz -C /data anki.db anki.db-wal anki.db-shm
```

## Important

- Run exactly one instance: the bot uses polling and the database is SQLite.
- Keep `name: speakup` in `deploy/docker-compose.yml`, otherwise the project gets mixed up with contactdedup.
- No ports are published; only Caddy reaches the container through the `deploy_default` network.
