# dcRep Discord bot — always-on process (Railway / Fly / any container host).
# The web app deploys separately to AWS (see sst.config.ts).
#
# Workspace packages ship TypeScript source (package "main" → src/*.ts), so the
# bot runs under tsx in production rather than precompiling every package.

FROM node:20-slim AS base
WORKDIR /app
ENV NODE_ENV=production

# Install dependencies for the whole workspace (bot needs the workspace pkgs).
COPY package.json package-lock.json turbo.json tsconfig.base.json ./
COPY apps/bot/package.json apps/bot/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/scoring/package.json packages/scoring/package.json
COPY packages/anti-gaming/package.json packages/anti-gaming/package.json
COPY packages/ai-judge/package.json packages/ai-judge/package.json
COPY packages/db/package.json packages/db/package.json
# `npm ci` (not `install`) so the image is built from the committed lockfile —
# `install` is free to resolve newer versions than were ever tested, which makes
# a production image irreproducible and a rebuild a silent upgrade.
RUN npm ci --omit=dev --workspaces --include-workspace-root

# Copy source.
COPY packages ./packages
COPY apps/bot ./apps/bot

# Run the bot (tsx executes the TS entrypoint directly).
CMD ["npm", "--workspace", "@dcrep/bot", "run", "start"]
