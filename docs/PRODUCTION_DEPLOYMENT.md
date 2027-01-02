# Production Deployment Guide

## Current Status (2026-01-20)

- **Disk Usage**: 87% full (only 13% remaining)
- **Simulation Service**: Not running (needs fixes deployed)
- **Issues to Address**:
  1. Storage cleanup needed
  2. Log rotation not configured
  3. Simulation service configuration fixes

---

## Step 1: Storage Cleanup (URGENT)

### 1.1 Check Current Usage

```bash
cd ~/karmyq
./scripts/check-storage.sh
```

This will show:
- Overall disk usage
- Docker container log sizes
- PM2 log sizes
- Docker images and volumes

### 1.2 Clean Docker Logs (Immediate Relief)

```bash
./scripts/clean-docker-logs.sh
```

This will:
- Show current log sizes
- Truncate all Docker container logs
- Free up disk space immediately
- **Safe**: Containers keep running

Expected savings: 500MB-2GB depending on how long logs have accumulated.

### 1.3 Setup Permanent Log Rotation

```bash
./scripts/setup-log-rotation.sh
```

This will:
- Configure Docker to auto-rotate logs (10MB max, 3 files = 30MB per container)
- Restart Docker daemon
- Restart containers with new settings
- Prevent future disk exhaustion

### 1.4 Clean PM2 Logs

```bash
pm2 flush  # Clear all PM2 logs
pm2 install pm2-logrotate  # Install log rotation
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 3
pm2 set pm2-logrotate:compress true
```

### 1.5 Remove Old Docker Artifacts (Optional)

```bash
# Remove unused images older than 24h
docker image prune -a --filter 'until=24h'

# Remove unused volumes
docker volume prune -f

# Remove build cache
docker builder prune -a -f
```

---

## Step 2: Deploy Simulation Service Fixes

### 2.1 Pull Latest Code

```bash
cd ~/karmyq
git pull origin master
```

This includes:
- Fixed configuration loading (reads all PM2 env vars)
- BUSINESS_HOURS_ENABLED flag for 24/7 operation
- export-all-users.js script to use existing DB users

### 2.2 Rebuild Simulation Service

```bash
cd ~/karmyq/services/simulation-service
npm install
npm run build
```

### 2.3 Export Existing Users for Simulation

This makes simulation use ALL real users from the database (not just predefined ones):

```bash
# Load DATABASE_URL from .env.production and convert postgres:5432 to localhost:5432
cd ~/karmyq
export DATABASE_URL=$(grep DATABASE_URL .env.production | cut -d= -f2- | sed 's/@postgres:/@localhost:/')

# Export all users
cd ~/karmyq/services/simulation-service
node export-all-users.js --env production --password '115ECountLn'
```

This creates `.env.production.users` file with credentials for all active users.

**Note**: The password should match what existing users actually use. Default is `115ECountLn`.

### 2.4 Start Simulation Service

```bash
pm2 stop karmyq-simulation  # Stop if running
pm2 delete karmyq-simulation  # Remove old instance
pm2 start ecosystem.config.js --env production
pm2 save  # Save PM2 process list
```

### 2.5 Verify Simulation is Running

```bash
pm2 logs karmyq-simulation --lines 50
```

Expected output:
```
🚀 Starting synthetic user simulation...
Environment: production
Total simulated users: 20
Concurrent sessions: 2-5
✅ Loaded 50 user credentials from .env.production.users
[user@example.com] Starting session (active-helper)
[user@example.com] Performing action: browse
```

### 2.6 Monitor for Issues

```bash
pm2 monit  # Real-time monitoring
```

Check that:
- No rapid restarts (was 1065 before)
- CPU usage reasonable (10-30%)
- Memory stable (< 200MB)

---

## Step 3: Deploy Application Updates (If Needed)

Only if there are other application changes:

```bash
cd ~/karmyq
./scripts/deploy.sh
```

This automatically:
1. Pulls latest code
2. Loads `.env.production`
3. Builds all Docker images
4. Deploys via docker-compose
5. Verifies services

---

## Expected Results

### Storage
- **Before**: 87% used (13% free)
- **After cleanup**: 70-75% used (25-30% free)
- **After log rotation**: Stable at 70-75% (logs won't grow indefinitely)

### Simulation Service
- **Before**: 1065 restarts, hammering login endpoint
- **After**: Stable, 2-5 concurrent sessions, 5s delays
- **Users**: All existing DB users + simulation users (real activity)

### Monitoring

```bash
# Check disk usage
df -h /

# Check Docker logs size
du -sh /var/lib/docker/containers/*/\*-json.log

# Check PM2 status
pm2 list
pm2 logs karmyq-simulation

# Check container status
docker ps
docker stats
```

---

## Email

Only notification-service sends email (ADR-115). Any mail service that offers SMTP works. Until it is set up, no email is sent
and every page that would offer one says that it can't.

### Set it up

1. Choose a mail service and add your sending domain there. It gives you DNS records (SPF, DKIM and, if it offers one, DMARC).
   Add them where the domain is managed, and wait until the service shows the domain as verified. Without them, mail lands in spam.
2. Add these to `.env.demo` on the server. Never commit them. `deploy.sh` reads the file as a shell script, so keep the single
   quotes around any value that has a space, `<`, `>`, `$`, `&` or `#`.

   ```bash
   MAIL_ENABLED=true
   SMTP_HOST=smtp.example.com
   SMTP_PORT=587
   SMTP_USER='your-smtp-user'
   SMTP_PASSWORD='your-smtp-password'
   MAIL_FROM='Karmyq <hello@example.com>'
   MAIL_DAILY_LIMIT=200
   FRONTEND_URL=https://karmyq.com
   ```

   The connection is always encrypted: from the first byte on port 465, and by a required upgrade on any other port. Set
   `MAIL_DAILY_LIMIT` at or below what your plan allows in 24 hours. The last fifth of it is kept for password resets. When it is used
   up, pages say that email can't be sent right now, and no email about an offer is queued.
3. Deploy, or start that one service again with the new settings:

   ```bash
   set -a; source .env.demo; set +a
   docker compose -f infrastructure/docker/docker-compose.yml -f infrastructure/docker/docker-compose.prod.yml up -d notification-service
   ```

### Check it

```bash
curl -s http://localhost:3005/health        # "mail":"ok" means that email can be sent right now
curl -s http://localhost:3001/auth/capabilities   # which account emails can be sent: also false when the day's limit is used up
```

| `mail` | What it means |
|---|---|
| `off` | `MAIL_ENABLED` isn't `true` |
| `incomplete` | A setting is missing or malformed. The service's log names it, never its value |
| `failing` | The settings are complete, but the mail service refuses them or can't be reached. It tries again by itself, after a minute at first and after an hour at most |
| `ok` | The mail service let us in, and the connection is open |

Then open your own account page and press **Send me the link**.

To see what became of recent emails, without addresses:

```sql
SELECT kind, state, last_error, count(*), max(created_at)
FROM notifications.email_outbox GROUP BY 1, 2, 3 ORDER BY 5 DESC;
SELECT ready, reason, checked_at FROM notifications.mail_state;
```

| `last_error` | What it means |
|---|---|
| `sign_in_refused` | The user or password is wrong, or the service has closed the account |
| `service_refused`, `message_refused` | The service refused us or the text: often an unverified domain in `MAIL_FROM`, its own limit, or words in a member's title that it takes for spam |
| `connection_lost`, `took_too_long` | The network, or the service, didn't answer |
| `address_refused`, `address_deferred` | That one address didn't accept it, for good or for now |
| `address_forbidden` | A policy forbids that address. Three people in a row, and email counts as not working |
| `too_old` | It waited too long to be worth sending: 30 minutes for an account email, a day for the others |
| `no_longer_true`, `account_gone` | The offer, the request or the account changed before it was sent |
| `already_confirmed`, `not_confirmed`, `switched_off` | The member's address or choice makes the email pointless or unwanted |
| `never_written_to` | A demo or test address, which never gets an email |

### Turn it off

Set `MAIL_ENABLED=false` and start the service again, as in step 3. Pages stop offering email at once. Members who have no address confirmed can use Karmyq as before.

What was waiting stays in the table. If you turn email on again, it is sent unless it is too old by then: 30 minutes for an account
email, a day for one about an offer. To make sure that none of it is ever sent, run this while email is off:

```sql
UPDATE notifications.email_outbox SET state = 'dropped', last_error = 'stopped_by_hand' WHERE state IN ('queued', 'sending');
```

---

## Troubleshooting

### Disk Still Full After Cleanup

1. Check PostgreSQL logs:
   ```bash
   docker logs karmyq-postgres | wc -l
   docker exec karmyq-postgres du -sh /var/lib/postgresql/data
   ```

2. Check for large files:
   ```bash
   sudo find / -xdev -type f -size +100M -exec du -h {} \; 2>/dev/null
   ```

### Simulation Service Keeps Restarting

1. Check logs:
   ```bash
   pm2 logs karmyq-simulation --err --lines 100
   ```

2. Check if users file exists:
   ```bash
   ls -lh ~/karmyq/services/simulation-service/.env.production.users
   ```

3. Test login manually:
   ```bash
   curl -X POST https://karmyq.com/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"user@example.com","password":"demo123!Demo"}'
   ```

### Docker Won't Restart After Log Rotation

1. Check Docker daemon status:
   ```bash
   sudo journalctl -u docker -n 50
   ```

2. Validate daemon.json:
   ```bash
   sudo cat /etc/docker/daemon.json | jq .
   ```

3. If invalid JSON, restore backup:
   ```bash
   sudo cp /etc/docker/daemon.json.backup /etc/docker/daemon.json
   sudo systemctl restart docker
   ```

---

## Maintenance Schedule

### Daily (Automated)
- Docker logs auto-rotate (10MB max per container)
- PM2 logs auto-rotate (10MB max, 3 files)

### Weekly
- Check disk usage: `./scripts/check-storage.sh`
- Review simulation logs: `pm2 logs karmyq-simulation`

### Monthly
- Clean old Docker images: `docker image prune -a`
- Clean old volumes: `docker volume prune -f`
- Review PM2 logs: `pm2 flush`

---

## Emergency Contacts

If deployment fails:
1. Rollback code: `git checkout HEAD~1 && ./scripts/deploy.sh`
2. Stop simulation: `pm2 stop karmyq-simulation`
3. Check logs: `docker compose logs -f` and `pm2 logs`

---

## Related Documentation

- [CLAUDE.md](../CLAUDE.md) - Project overview and deployment
- [ARCHITECTURE.md](ARCHITECTURE.md) - System architecture
- [ADR-006](adr/006-synthetic-user-simulation.md) - Simulation design
