package com.vani.week4.backend.interaction.service;

import java.util.Arrays;
import java.util.Collections;
import java.util.Map;
import org.assertj.core.api.Assertions;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.RedisCallback;

import com.vani.week4.backend.interaction.repository.LikeRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class FeedLikeCountsTest {
    private final LikeRepository likes = mock();
    private final RedisTemplate<String, Object> redis = mock();
    private final ValueOperations<String, Object> values = mock();
    private final LikeCountCache counts = new LikeCountCache(likes, redis);

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void partialAndFullMissRunOneGroupQueryAndFillAbsentGroupsWithZero(boolean partial) {
        var ids = List.of("a", "b", "c");
        var keys = List.of("post:like:a", "post:like:b", "post:like:c");
        var missing = partial ? List.of("a", "c") : ids;
        var group = mock(LikeRepository.PostCount.class);
        when(group.getPostId()).thenReturn("c");
        when(group.getTotal()).thenReturn(2L);
        when(likes.countByPostIds(missing)).thenReturn(List.of(group));
        when(redis.opsForValue()).thenReturn(values);
        when(values.multiGet(keys)).thenReturn(Arrays.asList(null, partial ? "8" : null, null));
        when(redis.executePipelined(any(RedisCallback.class)))
                .thenReturn(Collections.nCopies(missing.size(), true));

        assertThat(counts.getLikeCounts(ids)).containsExactlyInAnyOrderEntriesOf(
                Map.of("a", 0, "b", partial ? 8 : 0, "c", 2));

        verify(likes).countByPostIds(missing);
        verifyNoMoreInteractions(likes);
        verify(values).multiGet(keys);
        verifyNoMoreInteractions(values);
    }

    @Test
    void redisFailureDuringFillLeavesFallbackToTheCaller() {
        when(redis.opsForValue()).thenReturn(values);
        when(values.multiGet(anyList())).thenReturn(Collections.singletonList(null));
        when(redis.executePipelined(any(RedisCallback.class)))
                .thenThrow(new RedisConnectionFailureException("offline"));

        assertThat(counts.getLikeCounts(List.of("a"))).isEmpty();
        verify(likes).countByPostIds(List.of("a"));
        verify(values).multiGet(List.of("post:like:a"));
        verifyNoMoreInteractions(values);
    }

    @Test
    void databaseFailureIsPropagated() {
        when(redis.opsForValue()).thenReturn(values);
        when(values.multiGet(anyList())).thenReturn(Collections.singletonList(null));
        var failure = new DataAccessResourceFailureException("database offline");
        when(likes.countByPostIds(anyList())).thenThrow(failure);

        Assertions.assertThatThrownBy(() -> counts.getLikeCounts(List.of("a"))).isSameAs(failure);
        verify(redis, never()).executePipelined(any(RedisCallback.class));
    }

    @Test
    void emptyPageNeedsNoLookup() {
        assertThat(counts.getLikeCounts(List.of())).isEmpty();
        verifyNoInteractions(redis, likes);
    }

    @ParameterizedTest
    @ValueSource(ints = {20, 100})
    void warmPageMapsOneMultiGetToTheRequestedIds(int size) {
        var ids = IntStream.range(0, size).mapToObj(i -> "post-" + (size - i)).toList();
        var keys = ids.stream().map(id -> "post:like:" + id).toList();
        var cached = IntStream.range(0, size).<Object>mapToObj(i -> Integer.toString(i + 2)).toList();
        when(redis.opsForValue()).thenReturn(values);
        when(values.multiGet(keys)).thenReturn(cached);

        var result = counts.getLikeCounts(ids);

        assertThat(result).hasSize(size);
        for (int i = 0; i < size; i++) assertThat(result).containsEntry(ids.get(i), i + 2);
        verify(values).multiGet(keys);
        verifyNoMoreInteractions(values);
        verifyNoInteractions(likes);
    }
}
