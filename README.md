# TicketHub – Lab Sheet 09

A full-stack ticket reservation system built using Spring Boot, Spring Security, JWT authentication, MongoDB, HTML, CSS, and JavaScript.

## Features

- Role-based authentication (ADMIN, ORGANIZER, CUSTOMER).
- Event creation, editing, and management.
- Ticket booking, updating, and cancellation.
- Seat availability management.
- Admin user management and statistics.
- Responsive web interface.
- External access using ngrok.
- Mobile access through a local Wi-Fi network.

## Technologies Used

- Java 21
- Spring Boot
- Spring Security
- JWT
- MongoDB
- HTML, CSS, JavaScript
- Maven
- ngrok

## Prerequisites

- Java 21
- MongoDB
- Maven
- ngrok (for external access)

## Run the Application

1. Start MongoDB.
2. Configure the MongoDB connection and JWT secret in the `.env` file.
3. Open a terminal in the project directory.
4. Run:

   ```powershell
   .\mvnw.cmd spring-boot:run
   ```

5. Open your browser:

   `http://localhost:8080`

## Default Accounts

| Role | Username | Password |
|---|---|---|
| ADMIN | admin | admin123 |
| ORGANIZER | organizer | organizer123 |

## External Access

Run the following command to expose the application using ngrok:

powershell
ngrok http 8080


Open the generated HTTPS forwarding URL to access TicketHub externally.


