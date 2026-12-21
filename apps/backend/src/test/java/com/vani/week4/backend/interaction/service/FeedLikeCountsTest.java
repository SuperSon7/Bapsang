package com.vani.week4.backend.interaction.service;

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
