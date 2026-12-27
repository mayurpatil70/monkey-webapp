# Builds the React app and the Spring Boot server into one image. One address serves everything.
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_ADSENSE_CLIENT=""
ARG VITE_ADSENSE_SLOT_HOME=""
ARG VITE_ADSENSE_SLOT_GUIDE=""
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS server
WORKDIR /app
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=web /web/dist ./src/main/resources/static
RUN mvn -q -B package

FROM eclipse-temurin:21-jre
RUN useradd --system app
USER app
COPY --from=server /app/target/noonmoon.jar /noonmoon.jar
EXPOSE 8080
# Sized for a 512 MB server, the smallest that hosts usually offer.
ENTRYPOINT ["java", "-XX:+UseSerialGC", "-XX:MaxRAMPercentage=45", "-Xss512k", "-jar", "/noonmoon.jar"]
