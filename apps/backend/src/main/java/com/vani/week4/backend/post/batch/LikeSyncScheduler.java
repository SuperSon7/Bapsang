package com.vani.week4.backend.post.batch;

import com.vani.week4.backend.interaction.service.LikeCountSynchronizer;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class LikeSyncScheduler {
    private final LikeCountSynchronizer synchronizer;

    public LikeSyncScheduler(LikeCountSynchronizer synchronizer) {
        this.synchronizer = synchronizer;
    }

    @Scheduled(cron = "0 */5 * * * *")
    public void synLikeCount() {
        synchronizer.syncAll();
    }
}
