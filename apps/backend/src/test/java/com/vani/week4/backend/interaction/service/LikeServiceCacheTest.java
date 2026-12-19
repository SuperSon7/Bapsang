package com.vani.week4.backend.interaction.service;

import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.post.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class LikeServiceCacheTest {
    private static final String POST_ID = "post-1";
    private static final String KEY = "post:like:" + POST_ID;
    private final LikeRepository likes = mock(LikeRepository.class);
    private final PostRepository posts = mock(PostRepository.class);
    private final Map<String, Long> cache = new HashMap<>();
    private final ValueOperations<String, Object> values = mock();
    private LikeService service;

    @BeforeEach
    void setUp() {
        RedisTemplate<String, Object> redis = mock();
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> cache.get(call.getArgument(0)));
        doAnswer(call -> {
            Number count = call.getArgument(1);
            cache.put(call.getArgument(0), count.longValue());
            return null;
        }).when(values).set(anyString(), any());
        service = new LikeService(likes, posts, redis);
    }

    @Test
    void hitReturnsTheCachedCountWithoutCountingLikes() {
        cache.put(KEY, 7L);
        when(likes.countByUserPostLikeIdPostId(POST_ID)).thenReturn(2);

        assertThat(service.getLikeCount(POST_ID)).isEqualTo(7);

        verify(likes, never()).countByUserPostLikeIdPostId(anyString());
        verify(values, never()).set(anyString(), any());
    }

    @Test
    void missRestoresFromLikeRowsAndTheNextReadHitsTheSameKey() {
        when(likes.countByUserPostLikeIdPostId(POST_ID)).thenReturn(2);

        assertThat(service.getLikeCount(POST_ID)).isEqualTo(2);
        assertThat(cache).containsEntry(KEY, 2L);
        assertThat(service.getLikeCount(POST_ID)).isEqualTo(2);

        verify(likes).countByUserPostLikeIdPostId(POST_ID);
        verify(values).set(KEY, 2);
    }
}
