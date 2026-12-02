# Multi-stage frontend build: compile React/TypeScript assets in Node 22 and
# serve only the static bundle via lightweight Nginx 1.27 Alpine in runtime.
FROM node:22-alpine AS builder

WORKDIR /app

# WHY: Copy package manifests before source files so Docker reuses the cached
# `npm ci` layer whenever dependencies in package-lock.json have not changed.
COPY package.json package-lock.json ./
RUN npm ci

# Copy TypeScript/Vite config, HTML entry, and src/ (excluding .dockerignore paths).
COPY . .

# Run strict type-checking (`tsc --noEmit`) and production Vite bundling (`vite build`).
RUN npm run build

FROM nginx:1.27-alpine AS runtime

# WHY: Replace the default Nginx virtual host so SPA routes fall back to index.html
# and /api + /health requests proxy unbuffered to the FastAPI backend container.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# WHY: Copy only the compiled static dist/ artifacts from the builder stage so
# Node.js, devDependencies, and TypeScript sources never ship in the runtime image.
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

# WHY: Run Nginx in the foreground as PID 1 so Docker monitors process liveness
# and delivers SIGTERM/SIGQUIT cleanly on container shutdown.
CMD ["nginx", "-g", "daemon off;"]
