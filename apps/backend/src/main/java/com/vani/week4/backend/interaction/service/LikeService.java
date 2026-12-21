package com.vani.week4.backend.interaction.service;

import java.util.List;
import java.util.Map;

import com.vani.week4.backend.global.ErrorCode;
import com.vani.week4.backend.global.exception.PostNotFoundException;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.interaction.entity.UserPostLikeId;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.user.entity.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 좋아요 관련 로직을 처리하는 클래스
 * Redis를 사용하여 좋아요 수를 캐싱, 스케줄러로 DB와 동기화
 * @author vani
 * @since 10/15/25
 */
@Slf4j
@Service
public class LikeService {
    private final LikeRepository likeRepository;
    private final PostRepository postRepository;
    private final LikeCountCache counts;
    private final TransactionOperations transactions;
    private final ApplicationEventPublisher events;

    protected LikeService(
            LikeRepository likeRepository,
            PostRepository postRepository,
            LikeCountCache counts, TransactionOperations transactions, ApplicationEventPublisher events
        ) {
        this.likeRepository = likeRepository;
        this.postRepository = postRepository;
        this.counts = counts;
        this.transactions = transactions;
        this.events = events;
    }

    /**
     * 게시글의 좋아요를 토글
     * 이미 좋아요 했다면 취소, 좋아요하지 않았다면 좋아요합니다.
     * 수는 Redis에 캐싱, 스캐줄러를 통해 DB와 동기화
     * */
    public void toggleLike(User user, String postId){
        transactions.executeWithoutResult(status -> toggleMembership(user.getId(), postId, status.isNewTransaction()));
        // A caller may own an outer transaction; the listener waits for its commit in that case.
        events.publishEvent(new LikeCountDelivery.Changed(postId));
    }

    private void toggleMembership(String userId, String postId, boolean newTransaction) {
        // A post has a lockable row even when the first like does not exist yet.
        postRepository.lockForLikeUpdate(postId)
                .orElseThrow(() -> new PostNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));
        log.info("좋아요 처리중 {} ", userId);
        boolean alreadyLiked = hasMembership(userId, postId, newTransaction);

        if (alreadyLiked) {
            likeRepository.removeMembership(userId, postId);
        } else {
            likeRepository.addMembership(userId, postId);
        }
    }

    private record Touched(UserPostLikeId id) implements TransactionSynchronization {}

    private boolean hasMembership(String userId, String postId, boolean newTransaction) {
        var id = new UserPostLikeId(userId, postId);
        if (newTransaction || !TransactionSynchronizationManager.isSynchronizationActive()) {
            return likeRepository.existsById(id);
        }
        // A joined RR transaction may already have a snapshot from before the post lock.
        var touched = new Touched(id);
        if (TransactionSynchronizationManager.getSynchronizations().contains(touched)) {
            return likeRepository.existsById(id); // read our own uncommitted change
        }
        boolean exists = likeRepository.hasCommittedMembership(id);
        TransactionSynchronizationManager.registerSynchronization(touched);
        return exists;
    }

    @Transactional(readOnly = true)
    public Map<String, Integer> getLikeCounts(List<String> ids) {
        return counts.getLikeCounts(ids);
    }

    /**
     * Redis에서 좋아요수를 조회하고 없다면 DB에서 로드합니다.
     */
    @Transactional
    public Integer getLikeCount(String postId){

        return counts.getLikeCount(postId);
    }
}
