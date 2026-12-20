package com.vani.week4.backend.interaction.service;

import com.vani.week4.backend.post.repository.PostRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;

import java.util.Set;
import java.util.TreeSet;
import java.util.function.Predicate;

@Slf4j
@Component
@RequiredArgsConstructor
public class LikeCountSynchronizer {
    private final LikeCountCache counts;
    private final PostRepository posts;

    @Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED)
    public void refreshCommitted(String postId) {
        if (posts.lockForLikeUpdate(postId).isPresent()) counts.replaceFromRelations(postId);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void syncAll(Predicate<String> awaitingRecovery) {
        log.info("좋아요 수 동기화 시작");
        Set<String> keys = counts.keys();
        if (keys == null || keys.isEmpty()) {
            log.info("동기화할 데이터가 없습니다.");
            return;
        }

        int syncCount = 0;
        for (String key : new TreeSet<>(keys)) {
            try {
                String postId = counts.postIdFromKey(key);
                if (posts.lockForLikeUpdate(postId).isEmpty() || awaitingRecovery.test(postId)) continue;
                Integer count = counts.readByKey(key);
                if (count == null) {
                    continue;
                }
                posts.findById(postId).ifPresent(post -> post.updateLikeCount(count));
                syncCount++;
            } catch (NumberFormatException e) {
                log.error("Redis 값을 숫자로 변환 실패 - key:{}", key, e);
            } catch (Exception e) {
                log.error("좋아요 수 동기화 실패 - key:{}, error: {}", key, e.getMessage());
            }
        }
        log.info("좋아요 수 동기화 완료 : 처리 수: {}", syncCount);
    }
}
