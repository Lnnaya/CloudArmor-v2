# Build the React SPA, then serve it via nginx which proxies /api -> api-gateway.
FROM node:20-alpine AS build
WORKDIR /app
RUN npm install -g pnpm
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --no-frozen-lockfile --silent
COPY . .
# The SPA calls a RELATIVE /api base; nginx forwards it to the gateway in-cluster.
ENV VITE_API_URL=/api
RUN pnpm run build
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx","-g","daemon off;"]
