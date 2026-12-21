package com.vani.week4.backend.interaction.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@Slf4j
@Component
@RequiredArgsConstructor
public class LikeCountDelivery {
    record Changed(String postId) {}

    private final LikeCountSynchronizer synchronizer;
    private final ConcurrentMap<String, Object> pending = new ConcurrentHashMap<>();

    @TransactionalEventListener(fallbackExecution = true)
    public void onCommitted(Changed change) {
        refresh(change.postId());
    }

    public void retryPending() {
        Set.copyOf(pending.keySet()).forEach(this::refresh);
    }

    public boolean isPending(String postId) {
        return pending.containsKey(postId);
    }

    private void refresh(String postId) {
        Object previousFailure = pending.get(postId);
        try {
            synchronizer.refreshCommitted(postId);
            // Keep the entry visible during repair; an older success cannot erase a newer failure.
            if (previousFailure != null) pending.remove(postId, previousFailure);
        } catch (RuntimeException e) {
            pending.put(postId, new Object());
            log.warn("좋아요 집계 재동기화 대기: postId={}", postId, e);
        }
    }
}
