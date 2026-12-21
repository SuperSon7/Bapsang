package com.bapsang.backend.interaction.entity;

import com.bapsang.backend.post.entity.Post;
import com.bapsang.backend.user.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "user_post_like")
public class Like {
    @EmbeddedId
    private UserPostLikeId userPostLikeId;

    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @MapsId("postId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "post_id")
    private Post post;

    public Like(User user, Post post) {
        this.userPostLikeId = new UserPostLikeId(user.getId(), post.getId());
        this.user = user;
        this.post = post;
    }
}
