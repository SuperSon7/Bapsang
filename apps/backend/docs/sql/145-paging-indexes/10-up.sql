-- Manual only. Run 00-check.sql and review README.md first. Each ALTER commits.
ALTER TABLE posts
    ADD INDEX idx58_posts (post_status, created_at, id),
    ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `comment`
    ADD INDEX idx58_roots (post_id, parent_id, created_at, id),
    ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `comment`
    ADD INDEX idx58_replies (comment_group, parent_id, created_at, id),
    ALGORITHM=INPLACE, LOCK=NONE;
