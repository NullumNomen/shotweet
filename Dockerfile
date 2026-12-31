ARG PLAYWRIGHT_VERSION=1.64.1
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble AS base
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade && apt-get clean && rm -rf /var/lib/apt/lists/*
WORKDIR /app
FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM base AS runner
RUN apt-get purge -y gstreamer1.0-plugins-bad libgstreamer-plugins-bad1.0-0 && apt-get clean
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN npm_dir="$(npm root -g)/npm"; test "${npm_dir##*/}" = npm && rm -rf "$npm_dir" && rm -f /usr/bin/npm /usr/bin/npx /usr/local/bin/npm /usr/local/bin/npx
COPY --from=builder --chown=pwuser:pwuser /app/.next/standalone ./
COPY --from=builder --chown=pwuser:pwuser /app/.next/static ./.next/static
RUN mkdir -p /app/tmp/posters && chown -R pwuser:pwuser /app/tmp && chown pwuser:pwuser /app
USER pwuser
EXPOSE 3000
CMD ["node", "server.js"]
