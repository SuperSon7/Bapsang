package com.vani.week4.backend.auth.identity;

import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;

import javax.sql.DataSource;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.mock;

class LocalIdentityLinksTest {
    private static final String ISSUER = "http://localhost:18080/realms/bapsang-local";
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(LocalIdentityConfiguration.class, Database.class);

    @Test
    void exactIdentityIsUniqueAndCannotBeSilentlyReassigned() {
        enabled().run(ctx -> {
            var links = ctx.getBean(LocalIdentityLinks.class);
            links.link(ISSUER, "subject-A", "user-a");
            assertThat(links.findUserId(ISSUER, "subject-A")).contains("user-a");
            assertThat(links.findUserId(ISSUER, "subject-a")).isEmpty();
            assertThat(links.findUserId(ISSUER + "/", "subject-A")).isEmpty();
            assertThat(links.findUserId(ISSUER, "subject-A ")).isEmpty();
            assertThatThrownBy(() -> links.link(ISSUER, "subject-A", "user-b"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            links.link(ISSUER + "/other", "subject-A", "user-b");
            assertThat(links.findUserId(ISSUER + "/other", "subject-A")).contains("user-b");
            assertThatThrownBy(() -> links.link(ISSUER, "missing", "missing-user"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThat(ctx.getBean(JdbcTemplate.class).queryForObject("SELECT COUNT(*) FROM users", Long.class))
                    .isEqualTo(2);
        });
    }

    @Test
    void localAndFlagAreBothRequiredAndProductionAlwaysExcludesSchema() {
        for (String profile : new String[]{"", "prod", "local,prod", "test"}) {
            context.withPropertyValues("spring.profiles.active=" + profile, "bapsang.auth.keycloak.enabled=true")
                    .run(this::assertDisabled);
        }
        context.withPropertyValues("spring.profiles.active=local").run(this::assertDisabled);
        context.withPropertyValues("spring.profiles.active=local", "bapsang.auth.keycloak.enabled=false")
                .run(this::assertDisabled);
    }

    @Test
    void explicitSeedRequiresTheCompleteTuple() {
        enabled().withPropertyValues("bapsang.auth.keycloak.seed.issuer=" + ISSUER,
                        "bapsang.auth.keycloak.seed.subject=subject-A", "bapsang.auth.keycloak.seed.user-id=user-a")
                .run(ctx -> {
                    ctx.getBean("localIdentitySeed", org.springframework.boot.ApplicationRunner.class).run(null);
                    assertThat(ctx.getBean(LocalIdentityLinks.class).findUserId(ISSUER, "subject-A")).contains("user-a");
                });
        enabled().withPropertyValues("bapsang.auth.keycloak.seed.subject=subject-A").run(ctx ->
                assertThatThrownBy(() -> ctx.getBean("localIdentitySeed", org.springframework.boot.ApplicationRunner.class)
                        .run(null)).isInstanceOf(IllegalArgumentException.class));
    }

    private ApplicationContextRunner enabled() {
        return context.withPropertyValues("spring.profiles.active=local", "bapsang.auth.keycloak.enabled=true");
    }

    private void assertDisabled(org.springframework.boot.test.context.assertj.AssertableApplicationContext ctx) {
        assertThat(ctx).doesNotHaveBean(LocalIdentityLinks.class);
        assertThat(ctx.getBean(JdbcTemplate.class).queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'USER_IDENTITY_LINKS'", Long.class))
                .isZero();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class Database {
        @Bean(destroyMethod = "shutdown")
        EmbeddedDatabase dataSource() {
            return new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
        }

        @Bean
        JdbcTemplate jdbcTemplate(DataSource dataSource) {
            var jdbc = new JdbcTemplate(dataSource);
            jdbc.execute("CREATE TABLE users (id VARCHAR(26) PRIMARY KEY)");
            jdbc.update("INSERT INTO users VALUES ('user-a'), ('user-b')");
            return jdbc;
        }

        @Bean
        EntityManagerFactory entityManagerFactory() {
            return mock(EntityManagerFactory.class);
        }
    }
}
