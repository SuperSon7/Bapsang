package com.vani.week4.backend.comment.repository;

import com.vani.week4.backend.comment.entity.Comment;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

/**
 * @author vani
 * @since 10/15/25
 */
public interface CommentRepository extends JpaRepository<Comment,String> {
    String ROOTS = """
            SELECT c FROM Comment c JOIN FETCH c.user
            WHERE c.post.id = :postId AND c.parentId IS NULL
            """;
    String ROOT_ORDER = " ORDER BY c.createdAt DESC, c.id DESC";

    default Slice<Comment> findTopLevelComments(
            String postId, LocalDateTime cursorCreatedAt, String cursorId, Pageable pageable) {
        return cursorCreatedAt == null
                ? findFirstRoots(postId, pageable)
                : findRootsAfter(postId, cursorCreatedAt, cursorId, pageable);
    }

    // 목록의 fetch graph에서 post를 제외해 본문까지 추가 조회하지 않는다.
    @EntityGraph(attributePaths = "user")
    @Query(ROOTS + ROOT_ORDER)
    Slice<Comment> findFirstRoots(@Param("postId") String postId, Pageable pageable);

    @EntityGraph(attributePaths = "user")
    @Query(ROOTS + """
            AND (c.createdAt < :cursorCreatedAt OR
                 (c.createdAt = :cursorCreatedAt AND c.id < :cursorId))
            """ + ROOT_ORDER)
    Slice<Comment> findRootsAfter(
            @Param("postId") String postId,
            @Param("cursorCreatedAt") LocalDateTime cursorCreatedAt,
            @Param("cursorId") String cursorId,
            Pageable pageable
    );

    // 현재 페이지의 루트 댓글들에 속한 대댓글을 한 번에 가져옴
    @EntityGraph(attributePaths = "user")
    @Query( "SELECT c FROM Comment c " +
            "JOIN FETCH c.user " +
            "WHERE c.commentGroup IN :commentGroups " +
            "AND c.parentId IS NOT NULL " +
            "ORDER BY c.commentGroup ASC, c.createdAt ASC")
    List<Comment> findRepliesByCommentGroupIn(@Param("commentGroups") List<String> commentGroups);
}
