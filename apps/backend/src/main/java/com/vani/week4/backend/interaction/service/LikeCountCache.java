package com.vani.week4.backend.interaction.service;

import com.vani.week4.backend.interaction.repository.LikeRepository;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

import java.util.Set;

@Component
public class LikeCountCache {
    private static final String KEY_PREFIX = "post:like:";

    private final LikeRepository likes;
    private final RedisTemplate<String, Object> redis;

    public LikeCountCache(LikeRepository likes, @Qualifier("likesRedisTemplate") RedisTemplate<String, Object> redis) {
        this.likes = likes;
        this.redis = redis;
    }

    int getLikeCount(String postId) {
        String key = KEY_PREFIX + postId;
        Integer countInCache = readByKey(key);
        if (countInCache != null) {
            return countInCache;
        }
        int count = likes.countByUserPostLikeIdPostId(postId);
        redis.opsForValue().set(key, count);
        return count;
    }

    void prepareForToggle(String postId) {
        String key = KEY_PREFIX + postId;
        var counts = redis.opsForValue();
        if (counts.get(key) == null) {
            // 관계 변경 전의 수를 복구해야 이번 토글이 한 번만 반영된다.
            int countBeforeToggle = likes.countByUserPostLikeIdPostId(postId);
            counts.setIfAbsent(key, countBeforeToggle);
        }
    }

    void increment(String postId) {
        redis.opsForValue().increment(KEY_PREFIX + postId);
    }

    void decrement(String postId) {
        redis.opsForValue().decrement(KEY_PREFIX + postId);
    }

    Set<String> keys() {
        return redis.keys(KEY_PREFIX + "*");
    }

    String postIdFromKey(String key) {
        return key.substring(KEY_PREFIX.length());
    }

    Integer readByKey(String key) {
        Object value = redis.opsForValue().get(key);
        return value == null ? null : Integer.parseInt(value.toString());
    }
}
