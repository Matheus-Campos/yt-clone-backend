FROM node:22-alpine AS build

WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN yarn build

FROM node:22-alpine AS app

WORKDIR /app
COPY --from=build /app/package.json /app/yarn.lock ./
COPY --from=build /app/dist ./dist
RUN yarn install --frozen-lockfile --production && yarn cache clean

EXPOSE 3000
CMD ["node", "dist/main"]

FROM app AS worker

RUN apk add --no-cache ffmpeg

CMD ["node", "dist/worker/main.js"]
