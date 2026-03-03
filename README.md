# TP Auto Reviewer

Automated technical test evaluation system that reviews candidate GitHub repositories using Claude AI.

## How It Works

1. **Candidate submits repo** — adds the bot account as a collaborator
2. **Cron job (every 5 min)** — polls GitHub API for pending invitations
3. **Auto-accepts invitation** — triggers the review pipeline
4. **Clones the repo** — reads all source files into a text context
5. **AI Review** — sends code + prompt to Claude Sonnet for evaluation
6. **Saves & Notifies** — stores evaluation in PostgreSQL, sends email + optional Slack notification

## Tech Stack

- **Runtime:** Node.js + TypeScript
- **Framework:** Koa.js
- **GitHub API:** `@octokit/rest`
- **AI:** Anthropic Claude (`@anthropic-ai/sdk`)
- **Email:** Resend
- **Database:** PostgreSQL + Prisma
- **Scheduling:** `node-cron`

## Setup

### Prerequisites

- Node.js 20+
- PostgreSQL
- GitHub bot account with `repo` scope PAT
- Anthropic API key
- Resend API key

### Installation

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your API keys

# Start the local PostgreSQL instance (port 5440 to avoid conflicts)
docker compose up db -d

# Setup database schema
npx prisma db push
npx prisma generate

# Run in development
npm run dev
```

### Environment Variables

See `.env.example` for all required variables.

## API Endpoints

| Method | Path             | Description                  |
| ------ | ---------------- | ---------------------------- |
| GET    | `/health`        | Health check                 |
| GET    | `/reviews`       | List all reviews             |
| GET    | `/reviews/:id`   | Get review details           |
| POST   | `/trigger-poll`  | Manually trigger invitation poll |

## Testing the Flow

1. From your personal GitHub account, create a private repo
2. Add the bot account as a collaborator
3. Wait up to 5 minutes (or hit `POST /trigger-poll`)
4. Check the logs and `GET /reviews` for results

## Deployment

### Render (recommended for beta)

```bash
npm run build
# Push to GitHub, then deploy via Render Blueprint (render.yaml)
```

### Docker

```bash
npm run build
docker build -t tp-auto-reviewer .
docker run -p 3000:3000 --env-file .env tp-auto-reviewer
```

## Cost Estimate

| Service            | Free Tier          |
| ------------------ | ------------------ |
| Render Web Service | Free (750 hrs/mo)  |
| Render PostgreSQL  | Free (1 GB)        |
| Resend             | Free (3k emails/mo)|
| Anthropic Claude   | ~$0.15-0.50/review |
| GitHub API         | Free               |

~$2-15/month for 10-30 reviews.
