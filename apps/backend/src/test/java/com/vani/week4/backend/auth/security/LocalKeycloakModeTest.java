package com.vani.week4.backend.auth.security;

import com.vani.week4.backend.auth.identity.LocalIdentityLinks;
import com.vani.week4.backend.user.repository.UserRepository;
import com.vani.week4.backend.global.CurrentUserArgumentResolver;
import com.vani.week4.backend.user.UserController;
import com.vani.week4.backend.user.dto.UserResponse;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup;

class LocalKeycloakModeTest {
    @Test
    void validatorAndSelfResponseAreStrictlyLocalOptIn() {
        var context = new ApplicationContextRunner()
                .withUserConfiguration(LocalKeycloakConfiguration.class, LocalKeycloakSelfResponseAdvice.class)
                .withBean(LocalIdentityLinks.class, () -> mock(LocalIdentityLinks.class))
                .withBean(UserRepository.class, () -> mock(UserRepository.class));
        for (String profiles : new String[]{"", "local", "prod", "local,prod"}) {
            for (boolean enabled : new boolean[]{false, true}) {
                context.withPropertyValues("spring.profiles.active=" + profiles, "bapsang.auth.keycloak.enabled=" + enabled)
                        .run(ctx -> {
                            boolean expected = profiles.equals("local") && enabled;
                            assertThat(ctx.getBeansOfType(LocalKeycloakAuthenticator.class).size()).isEqualTo(expected ? 1 : 0);
                            assertThat(ctx.getBeansOfType(LocalKeycloakSelfResponseAdvice.class).size()).isEqualTo(expected ? 1 : 0);
                            var users = ctx.getBean(UserRepository.class);
                            when(users.findById("existing-ulid")).thenReturn(java.util.Optional.of(User.createUser("existing-ulid", "localA", null)));
                            var service = mock(UserService.class);
                            when(service.getUserInfo(any())).thenReturn(new UserResponse("localA", "a@example.invalid", null));
                            var mvc = standaloneSetup(new UserController(service))
                                    .setCustomArgumentResolvers(new CurrentUserArgumentResolver(users))
                                    .setControllerAdvice(ctx.getBeansOfType(LocalKeycloakSelfResponseAdvice.class).values().toArray()).build();
                            String id = expected ? "\"id\":\"existing-ulid\"," : "";
                            mvc.perform(get("/api/v1/users/me").requestAttr("authenticatedUserId", "existing-ulid"))
                                    .andExpect(content().json("{" + id + "\"nickname\":\"localA\",\"email\":\"a@example.invalid\",\"presignedProfileImageUrl\":null}", true));
                        });
            }
        }
    }
}
