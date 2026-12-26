# The store has no dependencies, so there is nothing to install or to build.
FROM node:26-slim
WORKDIR /store
COPY *.ts ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=1s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/health', { headers: { Authorization: 'Bearer ' + process.env.STORE_SECRET } }).then((answer) => process.exit(answer.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.ts"]
