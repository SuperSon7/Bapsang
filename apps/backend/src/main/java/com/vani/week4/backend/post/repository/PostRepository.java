package com.vani.week4.backend.post.repository;

import com.vani.week4.backend.post.entity.Post;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * @author vani
 * @since 10/14/25
 */
public interface PostRepository extends JpaRepository<Post, String> {

    @Query(value = "SELECT id FROM posts WHERE id = :postId FOR UPDATE", nativeQuery = true)
    Optional<String> lockForLikeUpdate(@Param("postId") String postId);

    String ACTIVE_FEED = """
            SELECT p.id AS id, p.title AS title, p.createdAt AS createdAt,
                   p.likeCount AS likeCount, p.commentCount AS commentCount, p.viewCount AS viewCount,
                   u.nickname AS nickname, u.profileImageKey AS profileImageKey
            FROM Post p LEFT JOIN p.user u
            WHERE p.postStatus = com.vani.week4.backend.post.entity.PostStatus.ACTIVE
            """;
    String FEED_ORDER = " ORDER BY p.createdAt DESC, p.id DESC";

    default Slice<PostFeedRow> findByCursor(String cursorId, LocalDateTime cursorCreatedAt, Pageable pageable) {
        return cursorCreatedAt == null
                ? findFirstPage(pageable)
                : findAfterCursor(cursorId, cursorCreatedAt, pageable);
    }

    @Query(ACTIVE_FEED + FEED_ORDER)
    Slice<PostFeedRow> findFirstPage(Pageable pageable);

    @Query(ACTIVE_FEED + """
            AND (p.createdAt < :cursorCreatedAt OR
                 (p.createdAt = :cursorCreatedAt AND p.id < :cursorId))
            """ + FEED_ORDER)
    Slice<PostFeedRow> findAfterCursor(
            @Param("cursorId") String cursorId,
            @Param("cursorCreatedAt") LocalDateTime cursorCreatedAt,
            Pageable pageable
    );

    // 게시글의 정보를 위한 쿼리(author, content포함)
    @EntityGraph(attributePaths = {"postContent", "user"})
    @Query("SELECT p FROM Post p " +
            "LEFT JOIN FETCH p.postContent " +
            "LEFT JOIN FETCH p.user " +
            "WHERE p.id = :postId")
    Optional<Post> findByIdWithContent(@Param("postId") String postId);

}
