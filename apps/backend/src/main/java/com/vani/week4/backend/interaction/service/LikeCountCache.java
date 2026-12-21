package com.vani.week4.backend.interaction.service;

import com.vani.week4.backend.interaction.repository.LikeRepository;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.RedisCallback;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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

    private static final Logger log = LoggerFactory.getLogger(LikeCountCache.class);

    // An empty result on Redis failure tells the feed to use its already selected post counts.
    Map<String, Integer> getLikeCounts(List<String> ids) {
        if (ids.isEmpty()) return Map.of();
        var result = new HashMap<String, Integer>();
        List<String> missing;
        try {
            missing = collectValues(ids, readPage(ids), result);
        } catch (DataAccessException failure) {
            return unavailable(failure);
        }
        if (missing.isEmpty()) return result;

        var counted = relationCounts(missing, likes.countByPostIds(missing));
        List<String> vanished;
        try {
            var writes = fillAbsent(missing, counted);
            var losers = new ArrayList<String>();
            for (int i = 0; i < missing.size(); i++) {
                String id = missing.get(i);
                if (Boolean.TRUE.equals(writes.get(i))) result.put(id, counted.get(id));
                else losers.add(id);
            }
            if (losers.isEmpty()) return result;
            vanished = collectValues(losers, readPage(losers), result);
        } catch (DataAccessException failure) {
            return unavailable(failure);
        }
        if (!vanished.isEmpty()) result.putAll(relationCounts(vanished, recountVanished(vanished)));
        return result;
    }

    private List<LikeRepository.PostCount> recountVanished(List<String> ids) {
        // A feed may have joined an outer RR transaction with an older snapshot.
        Integer isolation = TransactionSynchronizationManager.getCurrentTransactionIsolationLevel();
        if (Objects.equals(isolation, TransactionDefinition.ISOLATION_READ_COMMITTED)) {
            return likes.countByPostIds(ids);
        }
        return likes.countCommittedByPostIds(ids);
    }

    List<Object> readPage(List<String> ids) {
        return redis.opsForValue().multiGet(ids.stream().map(id -> KEY_PREFIX + id).toList());
    }

    private List<String> collectValues(List<String> ids, List<Object> values, Map<String, Integer> result) {
        var missing = new ArrayList<String>();
        for (int i = 0; i < ids.size(); i++) {
            Object value = values.get(i);
            if (value == null) missing.add(ids.get(i));
            else result.put(ids.get(i), Integer.parseInt(value.toString()));
        }
        return missing;
    }

    private Map<String, Integer> relationCounts(List<String> ids, List<LikeRepository.PostCount> groups) {
        var counts = new HashMap<String, Integer>();
        ids.forEach(id -> counts.put(id, 0));
        groups.forEach(row -> counts.put(row.getPostId(), Math.toIntExact(row.getTotal())));
        return counts;
    }

    private List<Object> fillAbsent(List<String> ids, Map<String, Integer> counts) {
        // Independent SETNX results in input order, using the same UTF-8 key and decimal value as RedisConfig.
        return redis.executePipelined((RedisCallback<Object>) connection -> {
            for (String id : ids) {
                connection.stringCommands().setNX((KEY_PREFIX + id).getBytes(StandardCharsets.UTF_8),
                        counts.get(id).toString().getBytes(StandardCharsets.UTF_8));
            }
            return null;
        });
    }

    private Map<String, Integer> unavailable(DataAccessException failure) {
        log.warn("피드 좋아요 캐시 조회 실패, 게시글 저장 집계 사용", failure);
        return Map.of();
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
