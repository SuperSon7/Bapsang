package com.vani.week4.backend.post.repository;

import java.time.LocalDateTime;

public interface PostFeedRow {
    String getId();
    String getTitle();
    LocalDateTime getCreatedAt();
    Integer getLikeCount();
    Integer getCommentCount();
    Integer getViewCount();
    String getNickname();
    String getProfileImageKey();
}
