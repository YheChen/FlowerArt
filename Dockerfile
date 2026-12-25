# The image for running the app on your own computer. compose.yml puts it together with the rest.

FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The address becomes part of the pages, so it has to be known before the build.
ARG NEXT_PUBLIC_SITE_URL
RUN BUILD_STANDALONE=1 npm run build

FROM node:26-slim
WORKDIR /app
# Docker sets HOSTNAME to the id of the container, and the server would only listen there.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# The migration needs the driver by itself. In the server it is already built in.
COPY --from=build /app/node_modules/postgres ./node_modules/postgres
COPY --from=build /app/scripts/migrate.ts ./scripts/migrate.ts
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((answer) => process.exit(answer.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
