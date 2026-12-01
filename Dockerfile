
# Stage 1: Build the Spring Boot application
FROM maven:3.9.9-eclipse-temurin-21 AS build

WORKDIR /workspace

# Copy Maven configuration first
COPY pom.xml .

# Download dependencies before copying source code
RUN mvn -B dependency:go-offline

# Copy application source code
COPY src ./src

# Build the executable Spring Boot JAR
RUN mvn -B -DskipTests package


# Stage 2: Run the application
FROM eclipse-temurin:21-jre-jammy AS runtime

WORKDIR /app

# Create a non-root user for better container security
RUN useradd --system --uid 10001 --create-home spring

# Copy the executable JAR from the build stage
COPY --from=build --chown=spring:spring \
    /workspace/target/ticket-reservation-0.0.1-SNAPSHOT.jar \
    /app/app.jar

USER spring

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
