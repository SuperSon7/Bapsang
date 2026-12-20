package com.vani.week4.backend.interaction.service;

import com.vani.week4.backend.interaction.entity.UserPostLikeId;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.support.fixture.UserFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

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
        service = new LikeService(likes, posts, new LikeCountCache(likes, redis),
                org.springframework.transaction.support.TransactionOperations.withoutTransaction());
    }

    @Test
    void hitReturnsTheCachedCountWithoutCountingLikes() {
        cache.put(KEY, 7L);
        when(likes.countByUserPostLikeIdPostId(POST_ID)).thenReturn(2);

        assertThat(service.getLikeCount(POST_ID)).isEqualTo(7);

        verify(values).get(KEY);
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
        verify(values, times(2)).get(KEY);
        verify(values).set(KEY, 2);
    }

    @Test
    void sequentialTogglesKeepMembershipAndCachedCountInStep() {
        var a = UserFixture.user("member-a", "가");
        var b = UserFixture.user("member-b", "나");
        var aLike = new UserPostLikeId(a.getId(), POST_ID);
        var bLike = new UserPostLikeId(b.getId(), POST_ID);
        Set<UserPostLikeId> rows = new HashSet<>();
        when(likes.existsById(any())).thenAnswer(call -> rows.contains(call.getArgument(0)));
        when(posts.lockForLikeUpdate(POST_ID)).thenReturn(Optional.of(POST_ID));
        when(likes.removeMembership(anyString(), anyString())).thenAnswer(call ->
                rows.remove(new UserPostLikeId(call.getArgument(0), call.getArgument(1))) ? 1 : 0);
        doAnswer(call -> rows.add(new UserPostLikeId(call.getArgument(0), call.getArgument(1))))
                .when(likes).addMembership(anyString(), anyString());
        when(values.increment(anyString())).thenAnswer(call -> cache.merge(call.getArgument(0), 1L, Long::sum));
        when(values.decrement(anyString())).thenAnswer(call -> cache.merge(call.getArgument(0), -1L, Long::sum));
        cache.put(KEY, 0L);

        service.toggleLike(a, POST_ID);
        assertThat(rows).containsExactly(aLike);
        assertThat(cache.get(KEY)).isEqualTo(1L);
        service.toggleLike(b, POST_ID);
        assertThat(rows).containsExactlyInAnyOrder(aLike, bLike);
        assertThat(cache.get(KEY)).isEqualTo(2L);
        service.toggleLike(a, POST_ID);
        assertThat(rows).containsExactly(bLike);
        assertThat(cache.get(KEY)).isEqualTo(1L);
        service.toggleLike(b, POST_ID);
        assertThat(rows).isEmpty();
        assertThat(cache.get(KEY)).isZero();
        verify(values, times(4)).get(KEY);
        verify(values, times(2)).increment(KEY);
        verify(values, times(2)).decrement(KEY);
        verify(likes, never()).countByUserPostLikeIdPostId(anyString());
    }

    @Test
    void coldToggleCountsOnceBeforeSavingAndIncrementsOnce() {
        var user = UserFixture.user();
        when(posts.lockForLikeUpdate(POST_ID)).thenReturn(Optional.of(POST_ID));
        when(likes.countByUserPostLikeIdPostId(POST_ID)).thenReturn(2);

        service.toggleLike(user, POST_ID);

        var calls = inOrder(values, likes);
        calls.verify(values).get(KEY);
        calls.verify(likes).countByUserPostLikeIdPostId(POST_ID);
        calls.verify(values).setIfAbsent(KEY, 2);
        calls.verify(likes).addMembership(user.getId(), POST_ID);
        calls.verify(values).increment(KEY);
        calls.verifyNoMoreInteractions();
    }
}
