package com.vani.week4.backend.interaction.repository;

import com.vani.week4.backend.interaction.entity.Like;
import com.vani.week4.backend.interaction.entity.UserPostLikeId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * @author vani
 * @since 10/15/25
 */
@Repository
public interface LikeRepository extends JpaRepository<Like, UserPostLikeId> {
    // 좋아요 존재 여부 확인
    boolean existsById(UserPostLikeId id);

    boolean existsByUserIdAndPostId(String userId, String postId);

    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    default boolean hasCommittedMembership(UserPostLikeId id) {
        return existsById(id);
    }

    int countByUserPostLikeIdPostId(String postId);

    interface PostCount {
        String getPostId();
        long getTotal();
    }

    @Query("""
            SELECT l.userPostLikeId.postId AS postId, COUNT(l) AS total
            FROM Like l WHERE l.userPostLikeId.postId IN :ids GROUP BY l.userPostLikeId.postId
            """)
    java.util.List<PostCount> countByPostIds(@Param("ids") java.util.List<String> ids);

    @Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED, readOnly = true)
    default java.util.List<PostCount> countCommittedByPostIds(java.util.List<String> ids) {
        return countByPostIds(ids);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED, readOnly = true)
    default int countCommittedForReadMiss(String postId) {
        return countByUserPostLikeIdPostId(postId);
    }

    @Modifying
    @Query(value = "DELETE FROM user_post_like WHERE user_id = :userId AND post_id = :postId", nativeQuery = true)
    int removeMembership(@Param("userId") String userId, @Param("postId") String postId);

    @Modifying
    @Query(value = "INSERT INTO user_post_like (user_id, post_id) VALUES (:userId, :postId)", nativeQuery = true)
    void addMembership(@Param("userId") String userId, @Param("postId") String postId);
}
