FROM node:20-slim

# Install git (needed to clone repos)
RUN apt-get update && apt-get install -y git && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY prisma ./prisma/
RUN npx prisma generate

COPY dist ./dist/
COPY src/prompts ./dist/prompts/

EXPOSE 3008
CMD ["node", "dist/index.js"]
