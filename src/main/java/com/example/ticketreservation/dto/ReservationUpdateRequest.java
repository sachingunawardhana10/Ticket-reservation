package com.example.ticketreservation.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ReservationUpdateRequest(

        @NotNull(message = "Seats are required")
        @Min(value = 1, message = "Minimum 1 seat is required")
        @Max(value = 10, message = "Maximum 10 seats are allowed")
        Integer seats

) {
}