package com.noonmoon;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class NoonMoonApplication {
    public static void main(String[] args) {
        SpringApplication.run(NoonMoonApplication.class, args);
    }
}
