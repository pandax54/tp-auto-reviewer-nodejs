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

### Core

| Method | Path            | Params | Body | Description                      |
| ------ | --------------- | ------ | ---- | -------------------------------- |
| GET    | `/health`       | None   | None | Health check                     |
| GET    | `/reviews`      | None   | None | List all reviews                 |
| GET    | `/reviews/:id`  | `id`   | None | Get review details               |
| POST   | `/trigger-poll` | None   | None | Manually trigger invitation poll |

### Review Operations

| Method | Path                             | Params | Body                            | Description                                                          |
| ------ | -------------------------------- | ------ | ------------------------------- | -------------------------------------------------------------------- |
| POST   | `/reviews/:id/retry`             | `id`   | optional `{ "department": "BE" }` | Retry a failed review                                                |
| POST   | `/reviews/:id/resend-email`      | `id`   | None                            | Resend email notification for a review                               |
| POST   | `/reviews/:id/generate-markdown` | `id`   | None                            | Generate local markdown file for a review                            |
| GET    | `/reviews/:id/download-markdown` | `id`   | None                            | Download evaluation markdown from S3                                 |
| GET    | `/reviews/:id/download-zip`      | `id`   | None                            | Download repository zip from S3 (returns local downloaded file path) |

### Prompt Templates

| Method | Path                                  | Params       | Body                                                            | Description                                       |
| ------ | ------------------------------------- | ------------ | --------------------------------------------------------------- | ------------------------------------------------- |
| GET    | `/prompt-templates`                   | None         | None                                                            | List all prompt templates                         |
| POST   | `/prompt-templates`                   | None         | multipart form-data: `department=BE` and `file=@/path/file.md` | Create prompt template                            |
| GET    | `/prompt-templates/:department`       | `department` | None                                                            | Get prompt template by department                 |
| PUT    | `/prompt-templates/:department`       | `department` | multipart form-data: `file=@/path/file.md`                     | Update existing prompt template by department     |
| PUT    | `/prompt-templates/:department/upsert` | `department` | multipart form-data: `file=@/path/file.md`                     | Upsert prompt template (create or update)         |
| POST   | `/prompt-templates/:department/upsert` | `department` | multipart form-data: `file=@/path/file.md`                     | Upsert prompt template (create or update)         |
| DELETE | `/prompt-templates/:department`       | `department` | None                                                            | Delete prompt template by department              |

### Departments

| Method | Path           | Params | Body                         | Description                    |
| ------ | -------------- | ------ | ---------------------------- | ------------------------------ |
| GET    | `/departments` | None   | None                         | List supported departments     |
| POST   | `/departments` | None   | `{ "department": "FE" }`     | Add department at runtime      |

### Multipart template upload example

```bash
curl -X POST 'http://localhost:3008/prompt-templates/BE/upsert' \
  --form file=@/absolute/path/to/tp-review.md
```

```bash
curl -X POST 'http://localhost:3008/prompt-templates' \
  --form department=BE \
  --form file=@/absolute/path/to/tp-review.md
```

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
