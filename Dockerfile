FROM node:24-alpine
WORKDIR /app
COPY dist ./dist
COPY scripts ./scripts
ENV PORT=8080
ENV BASE_PATH=/carnatic/etudes
USER node
EXPOSE 8080
CMD ["node", "scripts/self-host-server.mjs"]
