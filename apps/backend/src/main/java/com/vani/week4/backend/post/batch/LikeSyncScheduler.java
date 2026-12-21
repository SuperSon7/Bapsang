package com.vani.week4.backend.post.batch;

import com.vani.week4.backend.interaction.service.LikeCountSynchronizer;
import com.vani.week4.backend.interaction.service.LikeCountDelivery;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class LikeSyncScheduler {
    private final LikeCountSynchronizer synchronizer;
    private final LikeCountDelivery delivery;

    public LikeSyncScheduler(LikeCountSynchronizer synchronizer, LikeCountDelivery delivery) {
        this.synchronizer = synchronizer;
        this.delivery = delivery;
    }

    @Scheduled(cron = "0 */5 * * * *")
    public void synLikeCount() {
        delivery.retryPending();
        synchronizer.syncAll(delivery::isPending);
    }
}
