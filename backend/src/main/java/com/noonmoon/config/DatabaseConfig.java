package com.noonmoon.config;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class DatabaseConfig {

    @Bean
    public HikariDataSource dataSource(AppSettings settings) {
        NeonUrl url = NeonUrl.parse(settings.databaseUrl);
        HikariDataSource ds = new HikariDataSource();
        ds.setJdbcUrl(url.jdbcUrl());
        ds.setUsername(url.user());
        ds.setPassword(url.password());
        ds.setMaximumPoolSize(8);
        // Lets Neon go to sleep when nobody is using the site.
        ds.setMinimumIdle(0);
        ds.setIdleTimeout(120_000);
        ds.setMaxLifetime(600_000);
        ds.setConnectionTimeout(20_000);
        return ds;
    }
}
