FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /srv/gateway
COPY gateway-node/package.json gateway-node/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY gateway-node/server.js ./
COPY frontend /srv/frontend
USER node
EXPOSE 3000
CMD ["node","server.js"]
