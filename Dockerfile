# TradeBuddy panel: built with Vite, served by nginx, which also forwards /backend/* (API + WebSockets) to the
# backend container. Built by tradeBuddy_Backend/docker/compose.yml.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Relative URLs: the browser calls the same origin and nginx forwards /backend - works on localhost and on the domain.
ARG VITE_API_URL=/backend/api/v1
ARG VITE_WS_URL=/backend/ws/market-data
ARG VITE_RADAR_WS_URL=/backend/ws/radar
ARG VITE_ADMIN_WS_URL=
ARG VITE_ADMIN_CONTACT_EMAIL=
ARG VITE_LEGAL_CONTACT_EMAIL=
ARG VITE_LEGAL_ENTITY_NAME=
ENV VITE_API_URL=$VITE_API_URL VITE_WS_URL=$VITE_WS_URL VITE_RADAR_WS_URL=$VITE_RADAR_WS_URL \
    VITE_ADMIN_WS_URL=$VITE_ADMIN_WS_URL VITE_ADMIN_CONTACT_EMAIL=$VITE_ADMIN_CONTACT_EMAIL \
    VITE_LEGAL_CONTACT_EMAIL=$VITE_LEGAL_CONTACT_EMAIL VITE_LEGAL_ENTITY_NAME=$VITE_LEGAL_ENTITY_NAME
RUN npm run build

FROM nginx:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
