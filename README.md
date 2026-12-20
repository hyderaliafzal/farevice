# Farevice Travel Website

A polished, responsive launch website for a new bespoke travel business.

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

The website runs on `http://localhost:3000` and the inquiry dashboard on `http://localhost:3000/admin`.

Create a production build with `npm run build`, then launch it with `npm start`.

## Provision the VM

From a cloned copy of the repository on the VM:

```bash
sudo bash scripts/provision-vm.sh YOUR_SSH_DEPLOY_USER
```

The script does not replace or modify configuration for other sites. It creates `/var/www/farevice`, persistent data at `/var/lib/farevice`, a dedicated `farevice` system service on port `3107`, and an Nginx host for `farevice.com` and `www.farevice.com`.

Fill in `/var/www/farevice/.env` before starting the service. The GitHub Actions deployment workflow should deploy files to `/var/www/farevice`, run `npm ci && npm run build`, then restart `farevice`. After the host is deployed, run:

```bash
sudo certbot --nginx -d farevice.com -d www.farevice.com
```

## GitHub Actions deployment

The workflow in `.github/workflows/deploy.yml` builds on every push to `main` and deploys to the VM through SSH.

Create a GitHub `production` environment and add these secrets:

| Secret | Required | Purpose |
| --- | --- | --- |
| `VM_HOST` | Yes | VM public IP or hostname |
| `VM_USER` | Yes | SSH deployment user passed to the provisioning script |
| `VM_SSH_PORT` | No | SSH port; defaults to `22` |
| `VM_SSH_KEY` | Yes | Private key for the deployment user |
| `VM_SSH_KNOWN_HOSTS` | Yes | Output of `ssh-keyscan -p <port> <vm-host>` |
| `BREVO_API_KEY` | Yes | Brevo transactional email and contacts API key |
| `SESSION_SECRET` | Yes | Long random admin-session signing secret |
| `ADMIN_PASSWORD_HASH` | Yes | Output from `npm run hash-password` |
| `ADMIN_EMAIL` | No | Admin login; defaults to `admin@farevice.com` |
| `BREVO_NEWSLETTER_LIST_ID` | No | Brevo contact list ID |

The deploy user must have permission to restart `farevice` and reload Nginx without an interactive password. Rerun the provisioning script after repository updates to install that restricted sudoers policy.

## Required production environment

- `SESSION_SECRET`: a long random secret
- `ADMIN_EMAIL`: dashboard login email
- `ADMIN_PASSWORD_HASH`: generate with `npm run hash-password`
- `BREVO_API_KEY`: server-side Brevo API key
- `BREVO_SENDER_EMAIL`: a sender verified in Brevo, such as `support@farevice.com`
- `INQUIRY_NOTIFICATION_EMAIL`: the internal notification inbox
- `SUPPORT_EMAIL`: the address used as Reply-To on customer responses
- `APP_URL`: public site URL used in support notifications
- `BREVO_NEWSLETTER_LIST_ID`: optional Brevo contact list ID

Inquiries and subscriber emails are stored in `data/inquiries.json`. Mount `DATA_DIR` to persistent VM storage or configure a backup job. The data directory is excluded from Git.

When a traveler submits an inquiry, it is saved and forwarded to support@farevice.com through Brevo. Admin replies are sent from the verified Brevo sender, with support@farevice.com as Reply-To, and saved in the inquiry history.

## Before launch

1. Replace the working contact details, domain, and placeholder imagery with the business's approved details.
2. Add the production Brevo API key and verify the sender domain/address in Brevo.
3. Add valid Privacy and Terms pages.
4. Use real, licensed brand photography and confirm image rights.
5. Add an analytics tool, domain, SSL, and production hosting.
6. Before advertising trips, confirm the relevant travel licensing, insurance, supplier agreements, consumer-protection requirements, and local tax obligations.

The page is intentionally static so it can be deployed on any standard hosting provider.
