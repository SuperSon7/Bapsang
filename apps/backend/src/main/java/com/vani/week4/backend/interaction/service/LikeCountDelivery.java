package com.vani.week4.backend.interaction.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@RequiredArgsConstructor
public class LikeCountDelivery {
    record Changed(String postId) {}

    private final LikeCountSynchronizer synchronizer;

    @TransactionalEventListener(fallbackExecution = true)
    public void onCommitted(Changed change) {
        synchronizer.refreshCommitted(change.postId());
    }
}
