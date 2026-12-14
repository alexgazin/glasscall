FROM node:22-bookworm
WORKDIR /app
COPY package.json .
RUN npm i && npx playwright install --with-deps chromium
COPY e2e.mjs .
CMD ["node", "e2e.mjs"]
