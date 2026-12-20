package com.vani.week4.backend.interaction.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Component
@RequiredArgsConstructor
public class LikeCountDelivery {
    record Changed(String postId) {}

    private final LikeCountSynchronizer synchronizer;
    private final Set<String> pending = ConcurrentHashMap.newKeySet();

    @TransactionalEventListener(fallbackExecution = true)
    public void onCommitted(Changed change) {
        refresh(change.postId());
    }

    public void retryPending() {
        Set.copyOf(pending).forEach(this::refresh);
    }

    public boolean isPending(String postId) {
        return pending.contains(postId);
    }

    private void refresh(String postId) {
        // Remove before attempting so success cannot erase a newer failure.
        pending.remove(postId);
        try {
            synchronizer.refreshCommitted(postId);
        } catch (RuntimeException e) {
            pending.add(postId);
            log.warn("좋아요 집계 재동기화 대기: postId={}", postId, e);
        }
    }
}
