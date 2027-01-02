FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build

ENV NODE_ENV=production
ENV NITRO_HOST=0.0.0.0

EXPOSE 8080

CMD ["npm", "start"]
