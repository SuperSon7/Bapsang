package com.vani.week4.backend.interaction;

import com.vani.week4.backend.global.CurrentUserArgumentResolver;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class LikeControllerTest {
    @Test
    void postTogglesOnceAndReturnsNoContent() throws Exception {
        var user = UserFixture.user();
        var users = mock(UserRepository.class);
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        var likes = mock(LikeService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new LikeController(likes))
                .setCustomArgumentResolvers(new CurrentUserArgumentResolver(users))
                .build();

        mvc.perform(post("/api/v1/posts/{postId}/likes", "post-1")
                        .requestAttr("authenticatedUserId", user.getId()))
                .andExpect(status().isNoContent())
                .andExpect(content().bytes(new byte[0]));

        verify(likes).toggleLike(user, "post-1");
    }
}
