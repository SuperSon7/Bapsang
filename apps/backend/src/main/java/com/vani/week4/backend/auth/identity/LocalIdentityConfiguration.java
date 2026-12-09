package com.vani.week4.backend.auth.identity;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.DependsOn;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

@Configuration(proxyBeanMethods = false)
@Profile("local & !prod")
@ConditionalOnProperty(name = "bapsang.auth.keycloak.enabled", havingValue = "true")
public class LocalIdentityConfiguration {
    @Bean
    @DependsOn("entityManagerFactory")
    LocalIdentityLinks localIdentityLinks(JdbcTemplate jdbc) {
        new ResourceDatabasePopulator(new ClassPathResource("db/local/user-identity-links.sql"))
                .execute(jdbc.getDataSource());
        return new LocalIdentityLinks(jdbc);
    }

    @Bean
    ApplicationRunner localIdentitySeed(LocalIdentityLinks links, Environment environment) {
        return arguments -> {
            String prefix = "bapsang.auth.keycloak.seed.";
            String issuer = environment.getProperty(prefix + "issuer");
            String subject = environment.getProperty(prefix + "subject");
            String userId = environment.getProperty(prefix + "user-id");
            if (issuer != null || subject != null || userId != null) {
                links.link(issuer, subject, userId);
            }
        };
    }
}
