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
        if (Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, count))) return count;
        Integer winner = readByKey(key);
        // A vanished winner leaves the old transaction's count unsafe to publish or return.
        return winner != null ? winner : likes.countCommittedForReadMiss(postId);
    }

    void replaceFromRelations(String postId) {
        redis.opsForValue().set(KEY_PREFIX + postId, likes.countByUserPostLikeIdPostId(postId));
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
