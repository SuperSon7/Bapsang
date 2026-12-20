package com.vani.week4.backend.post.batch;

import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.interaction.service.LikeCountCache;
import com.vani.week4.backend.interaction.service.LikeCountSynchronizer;
import com.vani.week4.backend.interaction.service.LikeCountDelivery;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class LikeSyncSchedulerTest {
    private final RedisTemplate<String, Object> redis = mock();
    private final PostRepository posts = mock(PostRepository.class);
    private final LikeCountCache counts = new LikeCountCache(mock(LikeRepository.class), redis);
    private final LikeCountSynchronizer sync = new LikeCountSynchronizer(counts, posts,
            mock(org.springframework.transaction.PlatformTransactionManager.class));
    private final LikeSyncScheduler scheduler = new LikeSyncScheduler(sync, new LikeCountDelivery(sync));

    @Test
    void noKeysSkipsDatabaseWork() {
        when(redis.keys("post:like:*")).thenReturn(Set.of());

        scheduler.synLikeCount();

        verifyNoInteractions(posts);
    }

    @Test
    void missingValuesMalformedCountsAndMissingPostsDoNotBlockLaterKeys() {
        var post = PostFixture.post("ok", UserFixture.user());
        var keys = new LinkedHashSet<>(List.of(
                "post:like:expired", "post:like:broken", "post:like:orphan", "post:like:ok"));
        when(redis.keys("post:like:*")).thenReturn(keys);
        ValueOperations<String, Object> values = mock();
        when(redis.opsForValue()).thenReturn(values);
        when(values.get("post:like:expired")).thenReturn(null);
        when(values.get("post:like:broken")).thenReturn("not-a-number");
        when(values.get("post:like:orphan")).thenReturn("2");
        when(values.get("post:like:ok")).thenReturn("7");
        when(posts.findById("orphan")).thenReturn(Optional.empty());
        when(posts.lockForLikeUpdate(anyString())).thenAnswer(call -> Optional.of(call.getArgument(0, String.class)));
        when(posts.findById("ok")).thenReturn(Optional.of(post));

        scheduler.synLikeCount();

        verify(posts, never()).findById("expired");
        verify(posts, never()).findById("broken");
        verify(posts).findById("orphan");
        assertThat(post.getLikeCount()).isEqualTo(7);
    }
}
