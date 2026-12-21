package com.bapsang.backend.support.fixture;

import com.bapsang.backend.comment.entity.Comment;
import com.bapsang.backend.post.entity.Post;
import com.bapsang.backend.user.entity.User;

public final class CommentFixture {
    private CommentFixture() {}

    public static Comment rootComment(Post post, User user) {
        return Comment.builder()
                .id("comment-1")
                .post(post)
                .user(user)
                .parentId(null)
                .depth(0)
                .commentGroup("comment-1")
                .content("댓글")
                .build();
    }
}
